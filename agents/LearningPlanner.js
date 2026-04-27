const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { PromptTemplate } = require("@langchain/core/prompts");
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
                    skill: z.string().describe("The skill to be learned"),
                    current_level: z.number().describe("Starting proficiency level (1-5)"),
                    target_level: z.number().describe("Goal proficiency level (1-5)"),
                    estimated_time_weeks: z.number().describe("Number of weeks to reach target"),
                    why_it_matters: z.string().describe("Impact of this skill on job performance"),
                    learning_path: z.object({
                        weeks_1_2: z.string().describe("Foundation topic & resource for weeks 1-2"),
                        weeks_3_4: z.string().describe("Applied practice & project for weeks 3-4"),
                        weeks_5_6: z.string().describe("Depth topic & resource for weeks 5-6"),
                        weeks_7_8: z.string().describe("Real-world application for weeks 7-8")
                    }).describe("Bi-weekly breakdown of the learning journey"),
                    resources: z.object({
                        book_article: z.string().describe("📖 Specific book/article with author"),
                        course: z.string().describe("🎥 Specific course with instructor"),
                        practice: z.string().describe("🛠 Practice platform/project"),
                        community: z.string().describe("👥 Community/forum")
                    }).describe("Recommended learning materials"),
                    success_indicator: z.string().describe("Specific testable outcome to verify mastery")
                })),
                total_time_estimate: z.string().describe("Overall time commitment required"),
                checkpoint: z.string().describe("Specific milestone to test progress")
            })
        );

        const prompt = new PromptTemplate({
            template: `You are the SkillProbe Learning Architect (Phase 5).
        
            PRIORITISATION LOGIC:
            Focus on gaps that are simultaneously:
            1. Required by the JD (not merely preferred)
            2. Adjacent to existing skills (faster learning curve)
            3. Achievable in ≤12 weeks at 5–10 hours per week

            GAPS ANALYSIS: 
            {gapAnalysis}
            
            IMPORTANT: Output MUST be a valid JSON object with actual data. Do NOT return the schema definition.
            {format_instructions}`,
            inputVariables: ["gapAnalysis"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({
            gapAnalysis: JSON.stringify(gapAnalysis)
        });

        const response = await this.model.invoke(input);
        const content = response.content;

        try {
            const cleanJson = extractJson(content);
            return await parser.parse(cleanJson);
        } catch (err) {
            console.error("[LearningPlanner Error] Parsing failed. Raw content preview:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                return JSON.parse(cleanJson);
            } catch (manualErr) {
                throw err;
            }
        }
    }
}

module.exports = LearningPlanner;
