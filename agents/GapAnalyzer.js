const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { StructuredOutputParser } = require("@langchain/core/output_parsers");
const { PromptTemplate } = require("@langchain/core/prompts");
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
                strong_match: z.array(z.string()).describe("Skills where candidate meets or exceeds threshold"),
                manageable_gap: z.array(z.string()).describe("Skills 1 level below threshold, closeable in <=8 weeks"),
                significant_gap: z.array(z.string()).describe("Skills 2+ levels below threshold, substantial work required"),
                strengths: z.array(z.string()).describe("Specific evidence-based demonstration of high proficiency"),
                hidden_gaps: z.array(z.string()).describe("Implicit weaknesses found during conversation not in resume"),
                adjacent_opportunities: z.array(z.string()).describe("Skills candidate is 60-80% towards mastering based on current knowledge")
            })
        );

        const prompt = new PromptTemplate({
            template: `You are the SkillProbe Gap Analyzer (Phase 4).
        
            THRESHOLDS:
            - Required skill → candidate needs ≥ 3 (Practitioner)
            - Preferred skill → candidate needs ≥ 2 (Novice)

            CATEGORIES:
            🟢 Strong match (at or above threshold)
            🟡 Manageable gap (1 level below)
            🔴 Significant gap (2+ levels below)

            MAPPED SKILLS: 
            {mappedSkills}

            INTERVIEW SCORES: 
            {skillScores}
            
            IMPORTANT: Output MUST be a valid JSON object with actual data. Do NOT return the schema definition.
            {format_instructions}`,
            inputVariables: ["mappedSkills", "skillScores"],
            partialVariables: { format_instructions: parser.getFormatInstructions() },
        });

        const input = await prompt.format({
            mappedSkills: JSON.stringify(mappedSkills),
            skillScores: JSON.stringify(skillScores)
        });

        const response = await this.model.invoke(input);
        const content = response.content;

        try {
            const cleanJson = extractJson(content);
            return await parser.parse(cleanJson);
        } catch (err) {
            console.error("[GapAnalyzer Error] Parsing failed. Raw content preview:", content.substring(0, 500));
            try {
                const cleanJson = extractJson(content);
                return JSON.parse(cleanJson);
            } catch (manualErr) {
                throw err;
            }
        }
    }
}

module.exports = GapAnalyzer;


