require("dotenv").config();
const { ChatOpenAI } = require("@langchain/openai");

async function test() {
    console.log("Testing Groq with key:", process.env.XAI_API_KEY ? "Present" : "Missing");
    try {
        const model = new ChatOpenAI({
            modelName: process.env.LLM_MODEL || "llama-3.1-8b-instant",
            apiKey: process.env.XAI_API_KEY,
            configuration: {
                baseURL: "https://api.groq.com/openai/v1",
            },
            temperature: 0,
        });
        const res = await model.invoke("Hello");
        console.log("Response:", res.content);
    } catch (err) {
        console.error("Test Failed:", err);
    }
}

test();
