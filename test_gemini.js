require("dotenv").config();
const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");

async function test() {
    console.log("Testing Gemini (Robust Mode) with key:", process.env.GOOGLE_API_KEY ? "Present" : "Missing");
    try {
        const model = new ChatGoogleGenerativeAI({
            model: "gemini-1.5-flash",
            apiKey: process.env.GOOGLE_API_KEY,
            apiVersion: "v1"
        });
        const res = await model.invoke("Hello");
        console.log("Response:", res.content);
    } catch (err) {
        console.error("Test Failed:", err);
    }
}

test();
