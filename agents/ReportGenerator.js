const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { PromptTemplate } = require("@langchain/core/prompts");
const { z } = require("zod");
const { extractJson } = require("../utils/jsonHelper");

class ReportGenerator {
    constructor() {
        this.model = new ChatOpenAI({
            modelName: process.env.LLM_MODEL || "llama-3.1-8b-instant",
            apiKey: process.env.XAI_API_KEY || process.env.GROQ_API_KEY,
            configuration: {
                baseURL: "https://api.groq.com/openai/v1",
            },
            temperature: 0.3,
        });
    }

    async run(state) {
        const parser = StructuredOutputParser.fromZodSchema(
            z.object({
                skill_assessment: z.array(z.object({
                    skill: z.string().describe("Name of the skill"),
                    priority: z.string().describe("Required or Preferred"),
                    claimed_level: z.number().describe("Claimed level (1-5)"),
                    assessed_level: z.number().describe("Assessed level (1-5)"),
                    gap: z.number().describe("Difference (Assessed - Claimed)"),
                    status: z.string().describe("Status (e.g. Strong Match, Gap, Critical Gap)"),
                    evidence: z.string().describe("Specific evidence from transcript")
                })),
                strengths: z.array(z.string()).describe("Key technical strengths demonstrated"),
                gaps: z.array(z.string()).describe("Critical technical gaps identified"),
                adjacent_opportunities: z.array(z.string()).describe("Skills that are close to being mastered"),
                learning_path: z.array(z.object({
                    skill: z.string().describe("Skill to improve"),
                    current_level: z.number().describe("Current level (1-5)"),
                    target_level: z.number().describe("Target level (1-5)"),
                    time_estimate: z.string().describe("Estimated weeks/hours"),
                    milestones: z.array(z.object({
                        weeks: z.string().describe("Week range"),
                        topic: z.string().describe("Milestone topic"),
                        resource: z.string().describe("Recommended resource")
                    }))
                })),
                communication: z.object({
                    overall: z.number().describe("Communication score 1-10"),
                    weakness_pattern: z.string().describe("Any patterns in communication weaknesses")
                }),
                executive_summary: z.string().describe("High-level summary of candidate readiness")
            })
        );

        const prompt = new PromptTemplate({
            template: `You are SkillProbe — the expert AI Auditor. Generate a final report structure with ACTUAL data from the assessment.
            
            TRANSCRIPT: {transcript}
            JD: {jd}
            Gaps Analysis: {gaps}
            Learning Plan: {plan}
            Interview Scores: {scores}

            RULES:
            - Create the 'skill_assessment' array by correlating scores and gaps.
            - Summarise strengths and gaps based on the full technical pipeline.
            - Map the 'learning_path' milestones clearly from the provided plan.
            - Ensure all levels are numbers (1-5).
            - Return ONLY the JSON object populated with real information.

            CRITICAL: Do NOT return the schema structure. Return ONLY a JSON object with values filled in.
            
            Example format (DO NOT USE THESE VALUES, USE DATA ABOVE):
            {{
                "skill_assessment": [{{ "skill": "React", "priority": "Required", "claimed_level": 4, "assessed_level": 2, "gap": -2, "status": "Gap", "evidence": "Failed to explain useEffect dependencies" }}],
                "strengths": ["Solid Node.js basics"],
                "gaps": ["Weakness in React hooks"],
                "adjacent_opportunities": ["Redux - candidate knows context API"],
                "learning_path": [{{ "skill": "React", "current_level": 2, "target_level": 4, "time_estimate": "4 weeks", "milestones": [{{ "weeks": "1-2", "topic": "Advanced Hooks", "resource": "React Docs" }}] }}],
                "communication": {{ "overall": 7, "weakness_pattern": "Too brief in answers" }},
                "executive_summary": "Candidate shows strong potential but needs React polish."
            }}

            {format_instructions}`,
            inputVariables: ["transcript", "jd", "gaps", "plan", "scores"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({
            transcript: state.transcript,
            jd: state.jd,
            gaps: typeof state.gaps === 'string' ? state.gaps : JSON.stringify(state.gaps),
            plan: typeof state.plan === 'string' ? state.plan : JSON.stringify(state.plan),
            scores: typeof state.scores === 'string' ? state.scores : JSON.stringify(state.scores)
        });

        const response = await this.model.invoke(input);
        const content = response.content;
        
        try {
            const cleanJson = extractJson(content);
            const data = await parser.parse(cleanJson);
            
            if (data.$schema || data.properties) {
                throw new Error("LLM returned schema instead of data");
            }

            return {
                data,
                markdown: this.generateMarkdown(data)
            };
        } catch (err) {
            console.error("[ReportGenerator Error] Parsing failed. Content preview:", content.substring(0, 500));
            
            const fallbackData = {
                skill_assessment: [],
                strengths: ["Report generation encountered a formatting issue"],
                gaps: ["AI output needs manual review"],
                adjacent_opportunities: [],
                learning_path: [],
                communication: { overall: 0, weakness_pattern: "N/A" },
                executive_summary: "An error occurred while synthesizing the final report data. The raw transcript and scores are still available in the system."
            };
            
            try {
                const cleanJson = extractJson(content);
                const data = JSON.parse(cleanJson);
                if (!data.$schema && !data.properties) {
                    return { data, markdown: this.generateMarkdown(data) };
                }
            } catch (e) {}

            return {
                data: fallbackData,
                markdown: "Error: Could not generate detailed report structure. Please check the raw logs."
            };
        }
    }

    generateMarkdown(data) {
        if (!data) return "";
        try {
            return `
# SkillProbe Audit Report: ${data.executive_summary ? 'Executive Summary' : 'Technical Assessment'}

## 🎯 Executive Summary
${data.executive_summary || "No summary provided."}

## 📊 Technical Scorecard
| Skill | Priority | Claimed | Assessed | Gap | Status |
|-------|----------|---------|----------|-----|--------|
${data.skill_assessment?.map(s => `| ${s.skill} | ${s.priority} | ${s.claimed_level} | ${s.assessed_level} | ${s.gap} | ${s.status} |`).join("\n") || "No skill data available."}

## 🟢 Key Strengths
${data.strengths?.map(s => `- ${s}`).join("\n") || "No strengths identified."}

## 🔴 Critical Gaps
${data.gaps?.map(g => `- ${g}`).join("\n") || "No significant gaps identified."}

## 🚀 Learning Roadmap
${data.learning_path?.map(lp => `
### ${lp.skill} (Level ${lp.current_level} → ${lp.target_level})
**Time Estimate:** ${lp.time_estimate}
${lp.milestones?.map(m => `- **Weeks ${m.weeks}:** ${m.topic} (${m.resource})`).join("\n")}
`).join("\n") || "No learning plan generated."}

## 🗣 Communication & Soft Skills
**Score:** ${data.communication?.overall || 0}/10
**Pattern:** ${data.communication?.weakness_pattern || "N/A"}
            `;
        } catch (e) {
            return data.executive_summary || "Error generating full markdown.";
        }
    }
}

module.exports = ReportGenerator;
