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
                candidate_email: z.string().optional(),
                jd_analysis: z.object({
                    required_skills: z.array(z.string()),
                    preferred_skills: z.array(z.string()),
                    experience_level: z.string()
                }),
                resume_analysis: z.object({
                    claimed_skills: z.array(z.object({
                        skill: z.string(),
                        years_exp: z.number(),
                        context: z.string()
                    })),
                    thin_evidence_skills: z.array(z.string()),
                    domain_background: z.string()
                }),
                assessment_queue: z.object({
                    priority_1: z.array(z.string()).describe("Direct matches for required skills"),
                    priority_2: z.array(z.string()).describe("Secondary or implied skills"),
                    priority_3: z.array(z.string()).describe("Adjacent skills to explore")
                }),
                resume_quality_score: z.number().min(0).max(100),
                match_explanation: z.string()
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
            
            IMPORTANT: Output MUST be a valid JSON object following this schema. Do NOT return the schema itself, return the populated data.
            {format_instructions}`,
            inputVariables: ["jd", "resume"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = prompt.template
            .split("{jd}").join(jd)
            .split("{resume}").join(resume)
            .split("{format_instructions}").join(parser.getFormatInstructions());
        
        const response = await this.model.invoke(input);

        let content = response.content;

        try {
            const cleanJson = extractJson(content);
            return await parser.parse(cleanJson);
        } catch (err) {
            console.error("[SkillMapper Error] Parsing failed:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                return JSON.parse(cleanJson);
            } catch (manualErr) {
                throw err;
            }
        }
    }
}

module.exports = SkillMapper;

