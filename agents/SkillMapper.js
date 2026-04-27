const { ChatOpenAI } = require("@langchain/openai");
const { PromptTemplate } = require("@langchain/core/prompts");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { z } = require("zod");
const { extractJson } = require("../utils/jsonHelper");

class SkillMapper {
    constructor() {
        this.model = new ChatOpenAI({
            modelName: process.env.LLM_MODEL || "llama-3.1-8b-instant",
            apiKey: process.env.XAI_API_KEY || process.env.GROQ_API_KEY,
            configuration: {
                baseURL: "https://api.groq.com/openai/v1",
            },
            temperature: 0,
        });
    }

    async run(jd, resume) {
        console.log("[SkillMapper] Extracting skills...");
        
        const parser = StructuredOutputParser.fromZodSchema(
            z.object({
                candidate_name: z.string().describe("Full name of the candidate"),
                email: z.string().optional().describe("Candidate's contact email address"),
                jd_analysis: z.object({
                    required_skills: z.array(z.string()).describe("List of mandatory skills mentioned in JD"),
                    preferred_skills: z.array(z.string()).describe("List of nice-to-have skills in JD"),
                    experience_level: z.string().describe("Required experience level (e.g. Junior, Senior)")
                }),
                resume_analysis: z.object({
                    claimed_skills: z.array(z.object({
                        skill: z.string().describe("Skill name"),
                        years_exp: z.number().describe("Years of experience with this skill"),
                        context: z.string().describe("Where or how this skill was used")
                    })).describe("Skills explicitly mentioned in the resume"),
                    thin_evidence_skills: z.array(z.string()).describe("Skills mentioned without enough supporting context"),
                    domain_background: z.string().describe("The candidate's primary industry or domain")
                }),
                assessment_queue: z.object({
                    priority_1: z.array(z.string()).describe("Direct matches for required skills to verify first"),
                    priority_2: z.array(z.string()).describe("Secondary or implied skills to check next"),
                    priority_3: z.array(z.string()).describe("Adjacent skills or interests to explore if time permits")
                }).describe("The planned order of skill assessment"),
                resume_quality_score: z.number().min(0).max(100).describe("Overall match quality score from 0 to 100"),
                match_explanation: z.string().describe("Brief justification for the match quality score")
            })
        );

        const prompt = new PromptTemplate({
            template: `You are the SkillProbe Mapper. Your mission is Phase 1: Intake & Mapping.
            
            Analyze the Job Description (JD) and the Candidate Resume.
            Identify direct skill matches, gaps, and areas requiring verification.
            
            JOB DESCRIPTION:
            {jd}
            
            CANDIDATE RESUME:
            {resume}
            
            IMPORTANT: Return ONLY the populated JSON object with ACTUAL data. Do NOT return the schema definition.
            
            Example format:
            {{
                "candidate_name": "Zara",
                "email": "zara@example.com",
                "jd_analysis": {{ "required_skills": ["React"], "preferred_skills": [], "experience_level": "Senior" }},
                "resume_analysis": {{ "claimed_skills": [{{ "skill": "React", "years_exp": 5, "context": "Built SPAs" }}], "thin_evidence_skills": [], "domain_background": "Tech" }},
                "assessment_queue": {{ "priority_1": ["React"], "priority_2": [], "priority_3": [] }},
                "resume_quality_score": 85,
                "match_explanation": "Strong candidate with React background."
            }}

            {format_instructions}`,
            inputVariables: ["jd", "resume"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({ jd, resume });
        const response = await this.model.invoke(input);
        const content = response.content;

        try {
            const cleanJson = extractJson(content);
            const data = await parser.parse(cleanJson);
            if (data.$schema || data.properties) {
                throw new Error("LLM returned schema instead of data");
            }
            return data;
        } catch (err) {
            console.error("[SkillMapper Error] Parsing failed. Content preview:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                const parsed = JSON.parse(cleanJson);
                
                if (parsed.$schema || parsed.properties) {
                    throw new Error("Schema detected");
                }

                return {
                    candidate_name: parsed.candidate_name || "Candidate",
                    email: parsed.email || "N/A",
                    jd_analysis: parsed.jd_analysis || { required_skills: [], preferred_skills: [], experience_level: "N/A" },
                    resume_analysis: parsed.resume_analysis || { claimed_skills: [], thin_evidence_skills: [], domain_background: "N/A" },
                    assessment_queue: parsed.assessment_queue || { priority_1: [], priority_2: [], priority_3: [] },
                    resume_quality_score: parsed.resume_quality_score || 0,
                    match_explanation: parsed.match_explanation || "Processed via fallback logic."
                };
            } catch (manualErr) {
                // Return a minimum valid structure to prevent crashes
                return {
                    candidate_name: "Candidate",
                    email: "N/A",
                    jd_analysis: { required_skills: [], preferred_skills: [], experience_level: "N/A" },
                    resume_analysis: { claimed_skills: [], thin_evidence_skills: [], domain_background: "N/A" },
                    assessment_queue: { priority_1: [], priority_2: [], priority_3: [] },
                    resume_quality_score: 0,
                    match_explanation: "Critical parsing failure. Please retry."
                };
            }
        }
    }
}

module.exports = SkillMapper;
