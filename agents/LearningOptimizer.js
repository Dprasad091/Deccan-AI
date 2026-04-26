const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { z } = require("zod");

class LearningOptimizer {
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

    async run(learningPlan, gapAnalysis) {
        const parser = StructuredOutputParser.fromZodSchema(
            z.object({
                prioritized_roadmap: z.array(z.string()),
                quick_wins: z.array(z.string()),
                keystone_skills: z.array(z.string()),
                learning_velocity_score: z.number(),
                career_feasibility: z.object({
                    status: z.string(),
                    reasoning: z.string()
                }),
                alternative_roles: z.array(z.string())
            })
        );

        const prompt = `Optimize learning strategy using Groq.
        PLAN: {learningPlan}
        GAPS: {gapAnalysis}
        {format_instructions}`;

        const response = await this.model.invoke(
            prompt
                .replace("{learningPlan}", JSON.stringify(learningPlan))
                .replace("{gapAnalysis}", JSON.stringify(gapAnalysis))
                .replace("{format_instructions}", parser.getFormatInstructions())
        );
        return await parser.parse(response.content);
    }
}

module.exports = LearningOptimizer;

