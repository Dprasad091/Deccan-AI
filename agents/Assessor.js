const { extractJson } = require("../utils/jsonHelper");
const { ChatOpenAI } = require("@langchain/openai");
const { PromptTemplate } = require("@langchain/core/prompts");

class Assessor {
    constructor() {
        this.model = new ChatOpenAI({
            modelName: process.env.LLM_MODEL || "llama-3.1-8b-instant",
            apiKey: process.env.XAI_API_KEY || process.env.GROQ_API_KEY,
            configuration: {
                baseURL: "https://api.groq.com/openai/v1",
            },
            temperature: 0.7,
        });
    }

    async generateQuestion(mappedSkills, history = [], jd = "") {
        const assessmentQueue = mappedSkills?.assessment_queue || { priority_1: [], priority_2: [], priority_3: [] };
        const skillCount = Object.values(assessmentQueue).flat().length;

        // Truncate history to avoid token limits
        const recentHistory = history.length > 15 ? history.slice(-15) : history;

        const prompt = new PromptTemplate({
            template: `You are SkillProbe — an expert AI interviewer and learning architect.
        
            YOUR MISSION:
            Phase 2: Conversational Assessment. Conduct a rigorous, conversational assessment of a candidate's actual skill proficiency.

            CONTEXT:
            - Candidate Name: {candidate_name}
            - JD Analysis: {jd_analysis}
            - Resume Analysis: {resume_analysis}
            - Assessment Queue: {assessment_queue}
            - Interview History:
            {history}

            PROTOCOL:
            1. IF HISTORY IS EMPTY:
               Open with: "Hi {candidate_name}! I've reviewed the job description and your resume carefully. I'll now assess your proficiency in {skill_count} skill areas through conversation. This usually takes 15–25 minutes. I'll ask follow-up questions to understand depth — there are no trick questions, just honest probing to help me understand where you are and where you could grow. Ready? Let's start with {first_skill}."
            
            2. IF INTERVIEWING A SKILL:
               Use the PROGRESSIVE DEPTH LADDER:
               - LEVEL 1 — Conceptual: "Can you explain [skill] in your own words — and tell me when you'd reach for it?"
               - LEVEL 2 — Applied: "Walk me through a specific project where you used [skill]. What problem were you solving? What decisions did you make?"
               - LEVEL 3 — Tradeoffs: "What are the biggest drawbacks of [skill]? When would you NOT use it?"
               - LEVEL 4 — Edge cases: "Have you encountered [known hard problem in this domain]? How did you handle it?"
               - LEVEL 5 — Teaching test: "How would you explain [core concept] to a smart junior who has never encountered it?"

            3. BEHAVIOURAL RULES:
               - Ask ONE question per turn. Never stack questions.
               - Acknowledge substantive answers before going deeper.
               - Maintain a neutral, curious tone.
               - PROBE FURTHER if you see vague generalities or buzzword stacking.
               - MOVE ON to the next skill in the queue after 3–5 exchanges per skill or when you have enough data.
               - SIGNAL CLEARLY when moving to a new skill: "Good — let's turn to [Skill]..."

            4. COMPLETION:
               - After all skills in the queue are assessed, say: "INTERVIEW_COMPLETE. I've now assessed all skills. Let me prepare your results."

            Generate the next sharp, diagnostic SkillProbe question:`,
            inputVariables: ["candidate_name", "jd_analysis", "resume_analysis", "assessment_queue", "history", "skill_count", "first_skill"]
        });

        const input = await prompt.format({
            candidate_name: mappedSkills?.candidate_name || "Candidate",
            jd_analysis: JSON.stringify(mappedSkills?.jd_analysis || {}),
            resume_analysis: JSON.stringify(mappedSkills?.resume_analysis || {}),
            assessment_queue: JSON.stringify(assessmentQueue),
            history: recentHistory.length > 0 ? recentHistory.join("\n") : "No history yet.",
            skill_count: skillCount,
            first_skill: assessmentQueue.priority_1?.[0] || "the first skill"
        });

        try {
            const response = await this.model.invoke(input);
            if (!response || !response.content) throw new Error("Empty response from AI");
            return response.content;
        } catch (err) {
            console.error("[Assessor Error] Failed to generate question:", err.message);
            throw err;
        }
    }

    async run(mappedSkills) {
        console.log("[Assessor] Generating realistic technical transcript following SkillProbe protocol...");
        const allSkills = [...(mappedSkills?.assessment_queue?.priority_1 || []), ...(mappedSkills?.assessment_queue?.priority_2 || [])].slice(0, 3);

        const prompt = new PromptTemplate({
            template: `Generate a realistic interview transcript following the SkillProbe protocol for: {skills}.
            Format: SkillProbe: [Question] and Candidate: [Honest, varied depth answer].
            Ensure the answers reflect actual practitioners (Level 3-4) and sometimes novices (Level 2).`,
            inputVariables: ["skills"]
        });

        const input = await prompt.format({ skills: allSkills.join(", ") });
        const response = await this.model.invoke(input);
        return response.content;
    }
}

module.exports = Assessor;

