const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { z } = require("zod");

class LearningPlanner {
    constructor() {
        this.model = new ChatOpenAI({
            modelName: process.env.LLM_MODEL || "llama-3.1-8b-instant",
            apiKey: process.env.XAI_API_KEY || process.env.GROQ_API_KEY,
            configuration: {
                baseURL: "https://api.groq.com/openai/v1",
            },
            temperature: 0.5,
        });
    }

    async run(gapAnalysis) {
        const parser = StructuredOutputParser.fromZodSchema(
            z.object({
                plans: z.array(z.object({
                    skill: z.string(),
                    current_level: z.number(),
                    target_level: z.number(),
                    estimated_time_weeks: z.number(),
                    why_it_matters: z.string(),
                    learning_path: z.object({
                        weeks_1_2: z.string().describe("Foundation topic & resource"),
                        weeks_3_4: z.string().describe("Applied practice & project"),
                        weeks_5_6: z.string().describe("Depth topic & resource"),
                        weeks_7_8: z.string().describe("Real-world application")
                    }),
                    resources: z.object({
                        book_article: z.string().describe("📖 Specific book/article with author"),
                        course: z.string().describe("🎥 Specific course with instructor"),
                        practice: z.string().describe("🛠 Practice platform/project"),
                        community: z.string().describe("👥 Community/forum")
                    }),
                    success_indicator: z.string().describe("Specific testable outcome")
                })),
                total_time_estimate: z.string().describe("N weeks at X hours/week"),
                checkpoint: z.string().describe("Week N - test yourself by...")
            })
        );

        const prompt = `You are the SkillProbe Learning Architect (Phase 5).
        
        PRIORITISATION LOGIC:
        Focus on gaps that are simultaneously:
        1. Required by the JD (not merely preferred)
        2. Adjacent to existing skills (faster learning curve)
        3. Achievable in ≤12 weeks at 5–10 hours per week

        GAPS: {gapAnalysis}
        
        {format_instructions}`;

        const response = await this.model.invoke(
            prompt.replace("{gapAnalysis}", JSON.stringify(gapAnalysis)).replace("{format_instructions}", parser.getFormatInstructions())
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

module.exports = LearningPlanner;


