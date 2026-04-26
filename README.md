# SkillTruth Agent: AI-Powered Technical Assessment

SkillTruth is a premium, multi-agent AI system designed to automate technical interviews, proficiency scoring, and personalized learning roadmaps. It leverages high-performance LLMs via Groq to provide instant, deep-dive candidate audits.

[**View Sample Report**](SAMPLE_REPORT.md)

![System Architecture](C:\Users\prasa\.gemini\antigravity\brain\1de03a63-43c4-4175-b07b-a78d228a8ae6\skilltruth_architecture_1777209295644.png)

## 🚀 How to Launch

### 1. Prerequisites
- Node.js (v18+)
- A Groq API Key (or xAI Key)

### 2. Environment Setup
Create a `.env` file in the root directory:
```env
XAI_API_KEY=your_groq_api_key_here
LLM_PROVIDER=groq
LLM_MODEL=llama-3.1-8b-instant
```

### 3. Start the Backend Server
```bash
# Install dependencies
npm install

# Start the server (Port 5000)
node server.js
```

### 4. Start the Frontend Client
```bash
cd client

# Install dependencies
npm install

# Launch the dev server (Port 5173)
npm run dev
```

---

## 🛠 System Architecture

The system is built on a multi-agent orchestration layer that handles different phases of the recruitment lifecycle:

```mermaid
graph TD
    A[JD & Resume] --> B[SkillMapper Agent]
    B --> C[Assessor Agent]
    C --> D[Interactive Interview Room]
    D --> E[Scorer Agent]
    E --> F[GapAnalyzer Agent]
    F --> G[LearningPlanner Agent]
    G --> H[Final Hiring Report]
```

---

## 🔄 The SkillTruth Flow

1.  **Intake & Mapping (Phase 1)**: The `SkillMapper` extracts required skills from the JD and claimed skills from the Resume, identifying "thin evidence" areas.
2.  **Conversational Assessment (Phase 2)**: The `Assessor` conducts a live, adaptive technical interview using a progressive depth ladder (Conceptual -> Applied -> Tradeoffs).
3.  **Proficiency Scoring (Phase 3)**: The `Scorer` audits the transcript and assigns a 1-5 proficiency level to each skill based on evidence.
4.  **Gap Analysis (Phase 4)**: The `GapAnalyzer` compares assessed levels against JD thresholds to identify manageable vs. significant gaps.
5.  **Upskilling Roadmap (Phase 5)**: The `LearningPlanner` generates a 12-week hyper-personalized roadmap with specific resources (books, courses, projects).
6.  **Final Report**: A comprehensive executive summary and technical scorecard are generated for the hiring team.

---

## 💎 Features
- **Cinematic UI**: Premium dark-mode dashboard with live skill scoring.
- **Ultra-Fast Inference**: Optimized to use `llama-3.1-8b-instant` for low-latency interactions.
- **Voice Enabled**: Optional text-to-speech for a more natural interview experience.
- **Bulk Audit**: Quickly screen multiple resumes against a single JD.
