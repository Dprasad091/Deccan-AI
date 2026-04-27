require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const pdf = require("pdf-parse");
const mammoth = require("mammoth");
const nodemailer = require("nodemailer");
const SkillTruthController = require("./controller");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const upload = multer({ storage: multer.memoryStorage() });

const sessions = {};

async function extractText(file) {
    if (!file || !file.buffer) return "";
    try {
        if (file.mimetype === "application/pdf" || file.originalname.endsWith(".pdf")) {
            const data = await pdf(file.buffer);
            return data.text || "";
        } else if (
            file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
            file.originalname.endsWith(".docx")
        ) {
            const data = await mammoth.extractRawText({ buffer: file.buffer });
            return data.value || "";
        } else {
            return file.buffer.toString("utf-8");
        }
    } catch (err) {
        console.error(`[Server] Extraction error for ${file.originalname}:`, err);
        return "";
    }
}

// Bulk Shortlisting Endpoint
app.post("/api/shortlist", upload.array("resumes"), async (req, res) => {
    try {
        const { jd } = req.body;
        const files = req.files;

        if (!jd || !files || files.length === 0) {
            return res.status(400).json({ error: "JD and resumes required." });
        }

        const FastShortlister = require("./agents/FastShortlister");
        const fastShortlister = new FastShortlister();

        console.log(`[Server] Fast Shortlisting ${files.length} resumes...`);

        const results = await Promise.all(files.map(async (file) => {
            try {
                const resumeText = await extractText(file);
                const mapped = await fastShortlister.run(jd, resumeText);
                return {
                    id: Math.random().toString(36).substr(2, 9),
                    name: mapped.candidate_name || file.originalname,
                    score: mapped.resume_quality_score || 0,
                    explanation: mapped.match_explanation || "Audit complete.",
                    email: mapped.email || "N/A"
                };
            } catch (err) {
                console.error(`[Server] Fast Audit Fail ${file.originalname}:`, err.message);
                return {
                    id: Math.random().toString(36).substr(2, 9),
                    name: file.originalname,
                    score: 0,
                    explanation: "Fast audit failed.",
                    email: "N/A"
                };
            }
        }));

        res.json({ results });
    } catch (err) {
        console.error("Fast Shortlist Error:", err);
        res.status(500).json({ error: err.message });
    }
});


// Email Notification Endpoint
app.post("/api/notify", async (req, res) => {
    const { candidates } = req.body;

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.warn("[MockHire] EMAIL_USER or EMAIL_PASS missing. Falling back to log-only mode.");
        console.log(`[MockHire] Would send emails to: ${candidates.map(c => c.email).join(", ")}`);
        return res.json({ success: true, message: "Demo Mode: Email logged to console (Configure EMAIL_USER/PASS for real sending)." });
    }

    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    });

    try {
        const sendPromises = candidates.map(candidate => {
            const mailOptions = {
                from: `"MockHire Recruitment" <${process.env.EMAIL_USER}>`,
                to: candidate.email,
                subject: "Congratulations! You've been shortlisted",
                html: `
                    <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                        <h2 style="color: #4f46e5;">Hello ${candidate.name},</h2>
                        <p>We are excited to inform you that you have been shortlisted for the position based on our AI assessment.</p>
                        <p><strong>AI Match Score:</strong> ${candidate.score}%</p>
                        <p><strong>Justification:</strong> ${candidate.explanation}</p>
                        <br/>
                        <p>Our team will reach out to you shortly for the next steps.</p>
                        <hr/>
                        <p style="font-size: 0.8rem; color: #999;">Sent via MockHire AI Recruitment Portal</p>
                    </div>
                `
            };
            return transporter.sendMail(mailOptions);
        });

        await Promise.all(sendPromises);
        res.json({ success: true, message: `Successfully sent real emails to ${candidates.length} candidates.` });
    } catch (err) {
        console.error("Email Error:", err);
        res.status(500).json({ error: "Failed to send real emails. Check your SMTP credentials." });
    }
});

// Pre-process endpoint to extract skills before starting the interview
app.post("/api/pre-process", upload.fields([
    { name: 'jdFile', maxCount: 1 },
    { name: 'resumeFile', maxCount: 1 }
]), async (req, res) => {
    try {
        let jd = req.body.jd || "";
        let resume = req.body.resumeText || "";

        console.log(`[Server] Pre-processing request. JD length: ${jd.length}, Files:`, Object.keys(req.files || {}));

        if (req.files['jdFile']) {
            console.log(`[Server] Extracting JD from file: ${req.files['jdFile'][0].originalname}`);
            jd = await extractText(req.files['jdFile'][0]);
        }

        if (req.files['resumeFile']) {
            console.log(`[Server] Extracting Resume from file: ${req.files['resumeFile'][0].originalname}`);
            resume = await extractText(req.files['resumeFile'][0]);
        }

        if (!jd || jd.trim().length < 10) {
            console.error("[Server] Pre-process Fail: JD too short or missing.");
            return res.status(400).json({ error: "Job Description is missing or too short." });
        }
        if (!resume || resume.trim().length < 10) {
            console.error("[Server] Pre-process Fail: Resume too short or missing.");
            return res.status(400).json({ error: "Candidate Resume is missing or too short." });
        }

        console.log(`[Server] Sending to SkillMapper. JD chars: ${jd.length}, Resume chars: ${resume.length}`);

        const controller = new SkillTruthController();
        const mappedSkills = await controller.agents.mapper.run(jd, resume);

        console.log(`[Server] Mapping complete.`);
        const reqSkillsCount = mappedSkills?.jd_analysis?.required_skills?.length || 0;
        console.log(`[Server] Extracted ${reqSkillsCount} req skills.`);

        // Extract basic candidate info if possible
        const candidateName = mappedSkills?.candidate_name || "Candidate";

        res.json({ mappedSkills, jd, resume, candidateName });
    } catch (err) {
        console.error("[Server] Pre-process Error:", err);
        res.status(500).json({ error: "AI Processing Error: " + err.message });
    }
});

// Existing Interview Endpoints (retained for assessment)
app.post("/api/init", async (req, res) => {
    try {
        const { jd, resume, mappedSkills } = req.body;

        if (!jd || !resume || !mappedSkills) {
            console.error("[Server] Init Fail: Missing required data in body.", Object.keys(req.body));
            return res.status(400).json({ error: "Missing required session data (JD, Resume, or Skills)." });
        }

        console.log(`[Server] Initializing session for candidate: ${mappedSkills.candidate_name || 'Candidate'}`);

        const controller = new SkillTruthController();
        controller.state.jd = jd;
        controller.state.resume = resume;
        controller.state.mappedSkills = mappedSkills;
        
        const firstQuestion = await controller.agents.assessor.generateQuestion(mappedSkills, [], jd);

        const sessionId = Date.now().toString();
        sessions[sessionId] = { 
            controller, 
            history: [firstQuestion],
            startTime: new Date()
        };
        
        console.log(`[Server] Session ${sessionId} initialized.`);
        res.json({ sessionId, question: firstQuestion });
    } catch (err) {
        console.error("[Server] Init Error:", err);
        res.status(500).json({ error: "Failed to initialize interview: " + err.message });
    }
});

app.post("/api/chat", async (req, res) => {
    const { sessionId, answer } = req.body;
    const session = sessions[sessionId];
    if (!session) return res.status(404).json({ error: "Session not found" });

    try {
        session.history.push(`Candidate: ${answer}`);
        const nextQuestion = await session.controller.agents.assessor.generateQuestion(
            session.controller.state.mappedSkills,
            session.history,
            session.controller.state.jd
        );

        if (nextQuestion.toUpperCase().includes("INTERVIEW_COMPLETE")) {
            console.log(`[Server] Interview ${sessionId} completed. Generating report...`);
            session.controller.state.transcript = session.history.join("\n\n");

            // Execute the full post-interview pipeline
            console.log("[Server] Phase 1: Scoring...");
            session.controller.state.scores = await session.controller.agents.scorer.run(session.controller.state.transcript);
            
            console.log("[Server] Phase 2: Gap Analysis...");
            session.controller.state.gaps = await session.controller.agents.gapAnalyzer.run(session.controller.state.mappedSkills, session.controller.state.scores);
            
            console.log("[Server] Phase 3: Learning Planner...");
            session.controller.state.plan = await session.controller.agents.planner.run(session.controller.state.gaps);
            
            console.log("[Server] Phase 4: Strategy Optimizer...");
            session.controller.state.optimizedStrategy = await session.controller.agents.optimizer.run(session.controller.state.plan, session.controller.state.gaps);

            console.log("[Server] Phase 5: Report Generation...");
            const report = await session.controller.agents.reportGenerator.run(session.controller.state);
            
            console.log(`[Server] Report for ${sessionId} ready.`);
            return res.json({ complete: true, report });
        }
        session.history.push(nextQuestion);
        res.json({ question: nextQuestion });
    } catch (err) {
        console.error("Chat Error:", err);
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/end", async (req, res) => {
    const { sessionId } = req.body;
    console.log(`[Server] Ending session: ${sessionId}`);
    const session = sessions[sessionId];
    if (!session) {
        console.error(`[Server] Session not found: ${sessionId}`);
        return res.status(404).json({ error: "Session not found" });
    }

    try {
        session.controller.state.transcript = session.history.join("\n\n");
        console.log(`[Server] Transcript prepared. Length: ${session.controller.state.transcript.length} chars.`);

        console.log("[Server] Phase 1: Scoring...");
        session.controller.state.scores = await session.controller.agents.scorer.run(session.controller.state.transcript);

        console.log("[Server] Phase 2: Gap Analysis...");
        session.controller.state.gaps = await session.controller.agents.gapAnalyzer.run(session.controller.state.mappedSkills, session.controller.state.scores);

        console.log("[Server] Phase 3: Learning Planner...");
        session.controller.state.plan = await session.controller.agents.planner.run(session.controller.state.gaps);

        console.log("[Server] Phase 4: Strategy Optimizer...");
        session.controller.state.optimizedStrategy = await session.controller.agents.optimizer.run(session.controller.state.plan, session.controller.state.gaps);

        console.log("[Server] Phase 5: Report Generation...");
        const report = await session.controller.agents.reportGenerator.run(session.controller.state);

        console.log(`[Server] Session ${sessionId} completed successfully.`);
        res.json({ report });
    } catch (err) {
        console.error(`[Server] End Error for session ${sessionId}:`, err);
        res.status(500).json({ error: err.message });
    }
});

const path = require("path");

// Serve static files from the React app
app.use(express.static(path.join(__dirname, "client/dist")));

// The "catchall" handler
app.get("*", (req, res) => {
    if (!req.path.startsWith("/api")) {
        res.sendFile(path.join(__dirname, "client/dist/index.html"));
    }
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error("[Server Internal Error]:", err);
    res.status(500).json({ 
        error: "Internal Server Error", 
        message: err.message,
        stack: err.stack
    });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, "0.0.0.0", () => {
    console.log(`\n🚀 SkillProbe Server running on port ${PORT}`);
    console.log(`📍 API Base: /api`);
    console.log(`🤖 LLM Model: ${process.env.LLM_MODEL || "llama-3.1-8b-instant"}\n`);
});
