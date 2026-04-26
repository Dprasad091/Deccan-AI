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
                    skill: z.string(),
                    priority: z.string().describe("Required or Preferred"),
                    claimed: z.number(),
                    assessed: z.number(),
                    gap: z.number(),
                    status: z.string(),
                    evidence: z.string()
                })),
                strengths: z.array(z.string()),
                gaps: z.array(z.string()),
                adjacent_opportunities: z.array(z.string()),
                learning_path: z.array(z.object({
                    skill: z.string(),
                    current_level: z.number(),
                    target_level: z.number(),
                    time_estimate: z.string(),
                    milestones: z.array(z.object({
                        weeks: z.string(),
                        topic: z.string(),
                        resource: z.string()
                    }))
                })),
                communication: z.object({
                    overall: z.number(),
                    weakness_pattern: z.string()
                }),
                executive_summary: z.string()
            })
        );

        const prompt = new PromptTemplate({
            template: `You are SkillProbe — the expert AI Auditor. Generate a final report structure.
            
            TRANSCRIPT: {transcript}
            JD: {jd}
            Gaps Analysis: {gaps}
            Learning Plan: {plan}
            Interview Scores: {scores}

            RULES:
            - Create the 'skill_assessment' array.
            - Summarise strengths and gaps.
            - Map the 'learning_path' milestones clearly.
            - target_level MUST be a number.
            - Return ONLY the JSON object.

            {format_instructions}`,
            inputVariables: ["transcript", "jd", "gaps", "plan", "scores"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({
            transcript: state.transcript,
            jd: state.jd,
            gaps: JSON.stringify(state.gaps),
            plan: JSON.stringify(state.plan),
            scores: JSON.stringify(state.scores)
        });
        const response = await this.model.invoke(input);
        
        let content = response.content;
        
        try {
            const cleanJson = extractJson(content);
            const data = await parser.parse(cleanJson);
            return {
                data,
                markdown: this.generateMarkdown(data)
            };
        } catch (err) {
            console.error("[ReportGenerator Error] JSON Parse failed:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                const data = JSON.parse(cleanJson);
                return { 
                    data, 
                    markdown: data.executive_summary || this.generateMarkdown(data) || content 
                };
            } catch (e2) {
                console.error("[ReportGenerator Critical] Manual parse failed:", e2.message);
                throw new Error("Failed to parse SkillProbe report structure.");
            }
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
${data.skill_assessment?.map(s => `| ${s.skill} | ${s.priority} | ${s.claimed} | ${s.assessed} | ${s.gap} | ${s.status} |`).join("\n") || "No skill data available."}

## 🟢 Key Strengths
${data.strengths?.map(s => `- ${s}`).join("\n") || "No strengths identified."}

## 🔴 Critical Gaps
${data.gaps?.map(g => `- ${g}`).join("\n") || "No significant gaps identified."}

## 🚀 12-Week Learning Roadmap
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

