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

            STRICT RULE: RETURN ONLY THE JSON OBJECT. NO MARKDOWN. 
            
            {format_instructions}`,
            inputVariables: ["jd", "resume"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({ jd, resume });
        const response = await this.model.invoke(input);

        let content = response.content;
        if (content.includes("```json")) {
            content = content.split("```json")[1].split("```")[0];
        } else if (content.includes("```")) {
            content = content.split("```")[1].split("```")[0];
        }

        try {
            // Robust JSON extraction
            try {
                // 1. Find the largest JSON block (array or object)
                const jsonMatch = content.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
                if (jsonMatch) content = jsonMatch[0];

                // 2. Clean markdown blocks
                content = content.replace(/```json/g, "").replace(/```/g, "");

                // 3. Heuristic: If it looks like multiple objects but missing outer brackets
                if (content.trim().startsWith("{") && content.trim().endsWith("}") && content.includes("},")) {
                    // Check if it should be an array based on the parser schema description or just wrap it and see
                    // LangChain parsers usually have a flag, but we will just try to wrap if it fails
                }

                const cleanJson = extractJson(content); return await parser.parse(cleanJson);
            } catch (err) {
                try {
                    // Second attempt: Manual JSON.parse + wrapping fallback
                    let cleanContent = content.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
                    let finalJson = cleanContent ? cleanContent[0] : content.trim();

                    try {
                        return JSON.parse(finalJson);
                    } catch (e) {
                        // Try wrapping in array if it looks like a list of objects
                        return JSON.parse(`[${finalJson}]`);
                    }
                } catch (manualErr) {
                    console.error("[Agent Error] Parsing failed. Raw content preview:", content.substring(0, 500));
                    throw err;
                }
            }
        } catch (e) {
            console.error("[FastShortlister] Parse failed, attempting fallback...");
            // Simple regex fallback if parser fails
            const nameMatch = content.match(/"candidate_name":\s*"([^"]+)"/);
            const scoreMatch = content.match(/"resume_quality_score":\s*(\d+)/);
            return {
                candidate_name: nameMatch ? nameMatch[1] : "Unknown",
                email: "N/A",
                resume_quality_score: scoreMatch ? parseInt(scoreMatch[1]) : 50,
                match_explanation: "Processed via fallback logic."
            };
        }
    }
}

module.exports = FastShortlister;




