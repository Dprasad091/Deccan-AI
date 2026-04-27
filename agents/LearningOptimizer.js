const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { PromptTemplate } = require("@langchain/core/prompts");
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
                prioritized_roadmap: z.array(z.string()).describe("Sequential order of skills to learn for maximum impact"),
                quick_wins: z.array(z.string()).describe("Skills that can be mastered quickly for immediate value"),
                keystone_skills: z.array(z.string()).describe("Core skills that unlock other learning opportunities"),
                learning_velocity_score: z.number().describe("Estimated speed of learning (0-100)"),
                career_feasibility: z.object({
                    status: z.string().describe("Overall assessment (e.g. High, Medium, Low)"),
                    reasoning: z.string().describe("Justification for the feasibility assessment")
                }),
                alternative_roles: z.array(z.string()).describe("Other roles the candidate might be suited for based on their current gaps")
            })
        );

        const prompt = new PromptTemplate({
            template: `Optimize learning strategy using Groq.
            
            LEARNING PLAN: 
            {learningPlan}
            
            GAPS ANALYSIS: 
            {gapAnalysis}
            
            IMPORTANT: Output MUST be a valid JSON object with actual data. Do NOT return the schema definition.
            {format_instructions}`,
            inputVariables: ["learningPlan", "gapAnalysis"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({
            learningPlan: JSON.stringify(learningPlan),
            gapAnalysis: JSON.stringify(gapAnalysis)
        });

        const response = await this.model.invoke(input);
        const content = response.content;
        
        try {
            const cleanJson = extractJson(content);
            return await parser.parse(cleanJson);
        } catch (err) {
            console.error("[LearningOptimizer Error] Parsing failed. Raw content preview:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                return JSON.parse(cleanJson);
            } catch (manualErr) {
                throw err;
            }
        }
    }
}

module.exports = LearningOptimizer;
