const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { z } = require("zod");
const { extractJson } = require("../utils/jsonHelper");

class Scorer {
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

    async run(transcript) {
        const parser = StructuredOutputParser.fromZodSchema(
            z.array(z.object({
                skill: z.string(),
                score: z.number().describe("1-5 scale based on SkillProbe criteria"),
                claimed_level: z.number().describe("1-5 based on years and claims in resume"),
                gap: z.number().describe("Assessed - Claimed"),
                evidence_notes: z.string().describe("Specific evidence from transcript")
            }))
        );

        const prompt = `You are the SkillProbe Scorer. Your mission is Phase 3: Proficiency Scoring.
        
        Score each skill on a 1–5 scale based ONLY on evidence gathered in the transcript:

        1 — UNAWARE: Cannot define the skill accurately.
        2 — NOVICE: Understands concepts, tutorials only.
        3 — PRACTITIONER: Real project experience.
        4 — PROFICIENT: Tradeoffs, edge cases, alternatives.
        5 — EXPERT: Deep mastery, original thinking.

        TRANSCRIPT: {transcript}
        
        {format_instructions}`;

        const response = await this.model.invoke(
            prompt.split("{transcript}").join(transcript).split("{format_instructions}").join(parser.getFormatInstructions())
        );

        let content = response.content;

        try {
            const cleanJson = extractJson(content);
            try {
                return await parser.parse(cleanJson);
            } catch (e) {
                // Handle wrapped objects (e.g., { "scores": [...] })
                try {
                    const parsed = JSON.parse(cleanJson);
                    const arrayData = Array.isArray(parsed) ? parsed : (Object.values(parsed).find(Array.isArray) || []);
                    if (arrayData.length > 0) return arrayData;
                } catch (jsonErr) {
                    // Ignore and try fallback
                }
                
                // Fallback: If it looks like a list of objects but missing brackets
                if (cleanJson.startsWith("{") && !cleanJson.startsWith("[")) {
                    try { return JSON.parse(`[${cleanJson}]`); } catch (e2) { throw e; }
                }
                throw e;
            }
        } catch (err) {
            console.error("[Scorer Error] Parsing failed:", content.substring(0, 500));
            throw err;
        }
    }
}

module.exports = Scorer;

