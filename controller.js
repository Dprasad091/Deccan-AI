const SkillMapper = require("./agents/SkillMapper");
const Assessor = require("./agents/Assessor");
const Scorer = require("./agents/Scorer");
const GapAnalyzer = require("./agents/GapAnalyzer");
const LearningPlanner = require("./agents/LearningPlanner");
const LearningOptimizer = require("./agents/LearningOptimizer");
const ReportGenerator = require("./agents/ReportGenerator");

class SkillTruthController {
    constructor() {
        this.agents = {
            mapper: new SkillMapper(),
            assessor: new Assessor(),
            scorer: new Scorer(),
            gapAnalyzer: new GapAnalyzer(),
            planner: new LearningPlanner(),
            optimizer: new LearningOptimizer(),
            reportGenerator: new ReportGenerator()
        };
        this.state = {
            jd: "",
            resume: "",
            mappedSkills: null,
            transcript: "",
            scores: null,
            gaps: null,
            plan: null,
            optimizedStrategy: null,
            finalReportMarkdown: ""
        };
    }

    async execute(jd, resume) {
        try {
            console.log("\n=== SKILLPROBE PIPELINE STARTED ===\n");
            this.state.jd = jd;
            this.state.resume = resume;

            this.state.mappedSkills = await this.agents.mapper.run(jd, resume);
            this.state.transcript = await this.agents.assessor.run(this.state.mappedSkills);
            this.state.scores = await this.agents.scorer.run(this.state.transcript);
            this.state.gaps = await this.agents.gapAnalyzer.run(this.state.mappedSkills, this.state.scores);
            this.state.plan = await this.agents.planner.run(this.state.gaps);
            this.state.optimizedStrategy = await this.agents.optimizer.run(this.state.plan, this.state.gaps);
            
            // Final synthesis
            const reportResult = await this.agents.reportGenerator.run(this.state);
            this.state.finalReportMarkdown = reportResult.markdown;
            this.state.reportData = reportResult.data;

            console.log("\n=== SKILLPROBE AUDIT COMPLETE ===\n");
            return this.generateFinalReport();
        } catch (error) {
            console.error("Pipeline Execution Failed:", error);
            throw error;
        }
    }

    generateFinalReport() {
        return {
            transcript: this.state.transcript,
            skillAssessment: this.state.reportData?.skill_assessment || this.state.scores,
            gapAnalysis: this.state.gaps,
            learningPlan: this.state.plan,
            optimizedStrategy: this.state.optimizedStrategy,
            reportMarkdown: this.state.finalReportMarkdown,
            keyInsights: {
                hiringReadiness: this.state.optimizedStrategy?.career_feasibility?.status || "Analyzing",
                riskAreas: this.state.gaps?.significant_gap || [],
                learningVelocity: this.state.optimizedStrategy?.learning_velocity_score || 0,
                recommendedRoles: this.state.optimizedStrategy?.alternative_roles || []
            }
        };
    }
}

module.exports = SkillTruthController;
