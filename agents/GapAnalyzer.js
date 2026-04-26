const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { z } = require("zod");

class GapAnalyzer {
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

    async run(mappedSkills, skillScores) {
        const parser = StructuredOutputParser.fromZodSchema(
            z.object({
                strong_match: z.array(z.string()).describe("At or above threshold"),
                manageable_gap: z.array(z.string()).describe("1 level below, closeable in <=8 weeks"),
                significant_gap: z.array(z.string()).describe("2+ levels below, substantial work required"),
                strengths: z.array(z.string()).describe("Evidence-based demonstration"),
                hidden_gaps: z.array(z.string()).describe("Implicit weaknesses found"),
                adjacent_opportunities: z.array(z.string()).describe("Skills 60-80% towards")
            })
        );

        const prompt = `You are the SkillProbe Gap Analyzer (Phase 4).
        
        THRESHOLDS:
        - Required skill → candidate needs ≥ 3
        - Preferred skill → candidate needs ≥ 2

        CATEGORIES:
        🟢 Strong match (at or above threshold)
        🟡 Manageable gap (1 level below)
        🔴 Significant gap (2+ levels below)

        SKILLS: {mappedSkills}
        SCORES: {skillScores}
        
        {format_instructions}`;

        const response = await this.model.invoke(
            prompt
                .split("{mappedSkills}").join(JSON.stringify(mappedSkills))
                .split("{skillScores}").join(JSON.stringify(skillScores))
                .split("{format_instructions}").join(parser.getFormatInstructions())
        );

        let content = response.content;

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
    }
}

module.exports = GapAnalyzer;


