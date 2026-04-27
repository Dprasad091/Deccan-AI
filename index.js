require("dotenv").config();
const SkillTruthController = require("./controller");
const fs = require("fs");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ask = (query) => new Promise((resolve) => rl.question(query, resolve));

async function main() {
    console.log("Initializing SkillTruth Agent (Powered by Grok)...");
    
    if (!process.env.XAI_API_KEY) {
        console.error("Error: XAI_API_KEY is missing in .env");
        process.exit(1);
    }

    const controller = new SkillTruthController();

    const jd = `Senior Full Stack Developer. Reqs: React, TypeScript, Node.js, System Design.`;
    const resume = `Candidate with 3 years React (basic) and Node.js experience.`;

    try {
        // 1. Map Skills
        controller.state.jd = jd;
        controller.state.resume = resume;
        controller.state.mappedSkills = await controller.agents.mapper.run(jd, resume);

        // 2. Interactive Interview
        console.log("\n--- STARTING INTERACTIVE TECHNICAL ASSESSMENT (GROK) ---\n");
        let history = [];
        let interviewComplete = false;

        while (!interviewComplete) {
            const question = await controller.agents.assessor.generateQuestion(controller.state.mappedSkills, history);
            
            if (question.toUpperCase().includes("INTERVIEW_COMPLETE")) {
                interviewComplete = true;
                break;
            }

            console.log(`\n${question}`);
            const answer = await ask("\nYour Answer: ");
            history.push(`${question}\nCandidate: ${answer}`);
        }
        
        rl.close();
        controller.state.transcript = history.join("\n\n");

        // 3. Continue Pipeline
        console.log("\n--- PROCESSING ASSESSMENT DATA ---\n");
        controller.state.scores = await controller.agents.scorer.run(controller.state.transcript);
        controller.state.gaps = await controller.agents.gapAnalyzer.run(controller.state.mappedSkills, controller.state.scores);
        controller.state.plan = await controller.agents.planner.run(controller.state.gaps);
        controller.state.optimizedStrategy = await controller.agents.optimizer.run(controller.state.plan, controller.state.gaps);
        
        const reportResult = await controller.agents.reportGenerator.run(controller.state);
        controller.state.finalReportMarkdown = reportResult.markdown;
        controller.state.reportData = reportResult.data;

        // 4. Save Results
        fs.writeFileSync("HIRING_REPORT.md", controller.state.finalReportMarkdown);
        fs.writeFileSync("skilltruth_data.json", JSON.stringify(controller.generateFinalReport(), null, 2));
        
        console.log("\n✅ Assessment Complete!");
        console.log("📄 Report saved to HIRING_REPORT.md");
    } catch (err) {
        console.error("Critical System Error:", err.message);
    }
}

main();
