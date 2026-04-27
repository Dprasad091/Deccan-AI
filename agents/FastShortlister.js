const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { PromptTemplate } = require("@langchain/core/prompts");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { z } = require("zod");

/**
 * FastShortlister
 * Optimized for speed (Phase 0).
 * Uses a smaller model and minimal schema to quickly audit batches of resumes.
 */
class FastShortlister {
    constructor() {
        this.model = new ChatOpenAI({
            modelName: process.env.LLM_MODEL || "llama-3.1-8b-instant", // High-speed model
            apiKey: process.env.GROQ_API_KEY || process.env.XAI_API_KEY,
            configuration: {
                baseURL: "https://api.groq.com/openai/v1",
            },
            temperature: 0,
        });
    }

    async run(jd, resume) {
        console.log("[FastShortlister] Performing high-speed audit...");

        const parser = StructuredOutputParser.fromZodSchema(
            z.object({
                candidate_name: z.string().describe("Candidate's full name"),
                email: z.string().describe("Candidate email"),
                resume_quality_score: z.number().min(0).max(100).describe("0-100 score based on JD match"),
                match_explanation: z.string().describe("1-sentence reason for this score")
            })
        );

        const prompt = new PromptTemplate({
            template: `You are a high-speed recruitment audit agent.
            
            JD: {jd}
            RESUME: {resume}
            
            TASK:
            1. Extract candidate name and email.
            2. Compare the resume against the JD.
            3. Provide a match score from 0-100.
            4. Provide a very brief (1 sentence) explanation.

            STRICT RULE: RETURN ONLY THE JSON OBJECT.
            
            {format_instructions}`,
            inputVariables: ["jd", "resume"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({ jd, resume });
        const response = await this.model.invoke(input);
        const content = response.content;

        try {
            const cleanJson = extractJson(content);
            return await parser.parse(cleanJson);
        } catch (err) {
            console.error("[FastShortlister Error] Parsing failed. Raw content preview:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                const parsed = JSON.parse(cleanJson);
                return {
                    candidate_name: parsed.candidate_name || "Unknown",
                    email: parsed.email || "N/A",
                    resume_quality_score: parsed.resume_quality_score || 0,
                    match_explanation: parsed.match_explanation || "Processed via fallback."
                };
            } catch (manualErr) {
                // Final regex fallback
                const nameMatch = content.match(/"candidate_name":\s*"([^"]+)"/);
                const scoreMatch = content.match(/"resume_quality_score":\s*(\d+)/);
                const emailMatch = content.match(/"email":\s*"([^"]+)"/);
                return {
                    candidate_name: nameMatch ? nameMatch[1] : "Unknown",
                    email: emailMatch ? emailMatch[1] : "N/A",
                    resume_quality_score: scoreMatch ? parseInt(scoreMatch[1]) : 50,
                    match_explanation: "Processed via regex fallback."
                };
            }
        }
    }
}

module.exports = FastShortlister;
