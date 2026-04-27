import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './App.css';
import {
  LayoutDashboard,
  PlayCircle,
  BarChart3,
  Users,
  Clock,
  CheckCircle2,
  Upload,
  Search,
  ChevronRight,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Download,
  ClipboardCheck,
  Zap,
  ArrowRight,
  XCircle,
  FileText,
  Layers
} from 'lucide-react';

const API_BASE = window.location.origin.includes("localhost") 
  ? "http://localhost:5000/api" 
  : window.location.origin + "/api";

function App() {
  const [view, setView] = useState('dashboard');
  const [loading, setLoading] = useState(true);

  // App State
  const [jd, setJd] = useState('');
  const [jdFile, setJdFile] = useState(null);
  const [resumeFiles, setResumeFiles] = useState([]);
  const [candidateName, setCandidateName] = useState('Zara');
  const [candidateRole, setCandidateRole] = useState('Senior Full-Stack Engineer');
  const [recentCandidates, setRecentCandidates] = useState([
    { id: '1', name: 'Arjun Kumar', role: 'Senior Full-Stack Engineer', status: 'Passed', score: 92 },
    { id: '2', name: 'Priya Sharma', role: 'Product Designer', status: 'Passed', score: 88 }
  ]);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [report, setReport] = useState(null);
  const [assessmentStatus, setAssessmentStatus] = useState('idle');
  const [assessmentStep, setAssessmentStep] = useState(1);
  const [timer, setTimer] = useState(300);
  const [isSaraTalking, setIsSaraTalking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [resultTab, setResultTab] = useState('skills');

  // New UI Features
  const [currentSkill, setCurrentSkill] = useState(null);
  const [liveScores, setLiveScores] = useState([]);
  const [depthLevel, setDepthLevel] = useState(0);
  const [flags, setFlags] = useState([]);
  const [extractedSkills, setExtractedSkills] = useState(null);
  const [rawMappedSkills, setRawMappedSkills] = useState(null);
  const [jdText, setJdText] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [isProcessingDocs, setIsProcessingDocs] = useState(false);

  // Bulk Results
  const [bulkResults, setBulkResults] = useState([]);
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  const chatEndRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let interval = null;
    if (view === 'interview' && assessmentStatus === 'interviewing' && timer > 0) {
      interval = setInterval(() => setTimer(prev => prev - 1), 1000);
    } else if (timer === 0 && assessmentStatus === 'interviewing') {
      handleEndInterview();
    }
    return () => clearInterval(interval);
  }, [view, assessmentStatus, timer]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (window.webkitSpeechRecognition || window.SpeechRecognition) {
      const SpeechRecognition = window.webkitSpeechRecognition || window.SpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.onresult = (e) => setInput(Array.from(e.results).map(r => r[0].transcript).join(''));
      recognitionRef.current.onend = () => setIsListening(false);
    }
  }, []);

  const toggleListening = () => {
    if (isListening) recognitionRef.current.stop();
    else { recognitionRef.current.start(); setIsListening(true); }
  };

  const speak = (text) => {
    if (!voiceEnabled) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find(v => v.name.includes('Female') || v.gender === 'female') || voices[0];
    utterance.onstart = () => setIsSaraTalking(true);
    utterance.onend = () => setIsSaraTalking(false);
    window.speechSynthesis.speak(utterance);
  };

  const formatTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  const loadSampleData = () => {
    const sampleJd = "Senior Full Stack Developer. Requirements: React, TypeScript, Node.js, PostgreSQL, System Design.";
    setJd(sampleJd);
    setJdText(sampleJd);
    setResumeText("Candidate with experience in React, Node.js and PostgreSQL.");
    setCandidateName("Arjun Kumar");
    setCandidateRole("Senior Full-Stack Engineer");
    const skills = [
      { skill: 'React.js', priority: 'required' },
      { skill: 'Node.js', priority: 'required' },
      { skill: 'PostgreSQL', priority: 'preferred' },
      { skill: 'TypeScript', priority: 'preferred' }
    ];
    setExtractedSkills(skills);
    setRawMappedSkills({
      candidate_name: "Arjun Kumar",
      jd_analysis: {
        required_skills: ["React.js", "Node.js"],
        preferred_skills: ["PostgreSQL", "TypeScript"],
        experience_level: "Senior"
      },
      resume_analysis: {
        claimed_skills: [
          { skill: "React.js", years_exp: 5, context: "Built several SPAs" },
          { skill: "Node.js", years_exp: 4, context: "Backend APIs" }
        ],
        thin_evidence_skills: [],
        domain_background: "Full Stack"
      },
      assessment_queue: {
        priority_1: ["React.js", "Node.js"],
        priority_2: ["PostgreSQL", "TypeScript"],
        priority_3: []
      }
    });
    setAssessmentStep(2);
  };

  const handlePreProcess = async () => {
    if (!jd && !jdFile) return alert("Please provide a Job Description.");
    if (resumeFiles.length === 0) return alert("Please upload a Candidate Resume.");

    setIsProcessingDocs(true);
    const formData = new FormData();

    // Send JD either as text or file
    if (jdFile) formData.append("jdFile", jdFile);
    else formData.append("jd", jd);

    formData.append("resumeFile", resumeFiles[0]);

    try {
      const res = await axios.post(`${API_BASE}/pre-process`, formData);
      const mapped = res.data.mappedSkills;

      // Transform mappedSkills into the array format the UI expects
      const skillsArray = [
        ...mapped.jd_analysis.required_skills.map(s => ({ skill: s, priority: 'required' })),
        ...mapped.jd_analysis.preferred_skills.map(s => ({ skill: s, priority: 'preferred' }))
      ];

      setExtractedSkills(skillsArray);
      setRawMappedSkills(mapped);
      setJdText(res.data.jd);
      setResumeText(res.data.resume);

      if (res.data.candidateName !== "Candidate") setCandidateName(res.data.candidateName);
      setAssessmentStep(2);
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.error || "Error processing documents. Please ensure they are valid PDF/DOCX or text files.");
    } finally {
      setIsProcessingDocs(false);
    }
  };

  const handleStartInterview = async () => {
    if (!rawMappedSkills) return alert("Please process skills first.");
    
    setView('interview');
    setAssessmentStatus('interviewing');
    
    try {
      const res = await axios.post(`${API_BASE}/init`, {
        jd: jdText,
        resume: resumeText,
        mappedSkills: rawMappedSkills
      });
      setSessionId(res.data.sessionId);
      setMessages([{ role: 'agent', content: res.data.question }]);
      setAssessmentStatus('interviewing');
      setTimer(300);
      speak(res.data.question);
    } catch (err) {
      console.error("Start Interview Error:", err);
      setAssessmentStatus('idle');
      setView('assessment');
      alert('Error starting interview: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleBulkShortlist = async () => {
    if (!jd || resumeFiles.length === 0) return alert("Please provide JD and Resumes.");
    setIsBulkLoading(true);
    setBulkResults([]);
    const formData = new FormData();
    formData.append("jd", jd);
    resumeFiles.forEach(f => formData.append("resumes", f));
    try {
      const res = await axios.post(`${API_BASE}/shortlist`, formData);
      const results = res.data.results;
      setBulkResults(results);
      const newCands = results.map(r => ({ id: r.id, name: r.name, role: r.score >= 80 ? 'Qualified' : 'Rejected', status: r.score >= 80 ? 'Passed' : 'Rejected', score: r.score }));
      setRecentCandidates(prev => [...newCands, ...prev]);
    } catch (err) { alert("Shortlist failed."); } finally { setIsBulkLoading(false); }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || assessmentStatus !== 'interviewing') return;
    const userMsg = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);
    if (isListening) recognitionRef.current.stop();
    try {
      const res = await axios.post(`${API_BASE}/chat`, { sessionId, answer: input });
      if (res.data.complete) {
        setReport(res.data.report);
        completeSession(res.data.report, "Interviewed");
      } else {
        setMessages(prev => [...prev, { role: 'agent', content: res.data.question }]);
        speak(res.data.question);
      }
    } catch (err) { console.error(err); } finally { setIsTyping(false); }
  };

  const handleEndInterview = async () => {
    if (!sessionId) return setView('assessment');
    setAssessmentStatus('analyzing');
    try {
      const res = await axios.post(`${API_BASE}/end`, { sessionId });
      if (res.data.report) {
        setReport(res.data.report);
        completeSession(res.data.report, "Interviewed");
      } else {
        throw new Error("Report generation failed");
      }
    } catch (err) {
      console.error(err);
      alert("Error generating report. Please try again or check the server logs.");
      setAssessmentStatus('interviewing');
    }
  };

  const completeSession = (finalReport, type) => {
    setAssessmentStatus('complete');
    setView('results');
    const newCand = {
      id: Date.now().toString(),
      name: candidateName,
      role: jd.substring(0, 30) + "...",
      status: type,
      score: Math.round(finalReport.data?.communication?.overall * 10) || 75
    };
    setRecentCandidates(prev => [newCand, ...prev]);
  };

  if (loading) return (
    <div id="loading-overlay">
      <div className="loader-logo">Skill<span>Probe</span></div>
      <div className="loader-bar"><div className="loader-fill"></div></div>
    </div>
  );

  return (
    <div className="app-container">
      {/* SIDEBAR */}
      <nav className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-dot"><Zap size={14} fill="white" /></div>
          SkillProbe
        </div>
        <div className="nav-section">Workspace</div>
        <button className={`nav-item ${view === 'dashboard' ? 'active' : ''}`} onClick={() => setView('dashboard')}>
          <LayoutDashboard className="nav-icon" size={16} /> Dashboard
        </button>
        <button className={`nav-item ${view === 'assessment' ? 'active' : ''}`} onClick={() => { setView('assessment'); setAssessmentStatus('idle'); }}>
          <PlayCircle className="nav-icon" size={16} /> New Session
        </button>
        <button className={`nav-item ${view === 'interview' ? 'active' : ''}`} onClick={() => setView('interview')}>
          <ChevronRight className="nav-icon" size={16} /> Interview Room {assessmentStatus === 'interviewing' && <span className="nav-badge">●</span>}
        </button>
        <button className={`nav-item ${view === 'shortlist-bulk' ? 'active' : ''}`} onClick={() => setView('shortlist-bulk')}>
          <Users className="nav-icon" size={16} /> Bulk Audit
        </button>
        <div className="nav-section">Reports</div>
        <button className={`nav-item ${view === 'results' ? 'active' : ''}`} onClick={() => setView('results')}>
          <BarChart3 className="nav-icon" size={16} /> Results & Plans
        </button>
        <div className="sidebar-bottom">
          <button
            className="btn btn-ghost btn-sm"
            style={{ width: '100%', marginBottom: '12px', justifyContent: 'center' }}
            onClick={() => setVoiceEnabled(!voiceEnabled)}
          >
            {voiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            {voiceEnabled ? 'Voice Enabled' : 'Voice Muted'}
          </button>
          <div className="user-card">
            <div className="avatar">HT</div>
            <div>
              <div className="user-name">Hiring Team</div>
              <div className="user-role">Recruiter Admin</div>
            </div>
          </div>
        </div>
      </nav>

      {/* MAIN */}
      <div className="main">
        <header className="topbar">
          <div>
            <div className="topbar-title">
              {view === 'dashboard' ? 'Dashboard' :
                view === 'assessment' ? 'New Assessment Session' :
                  view === 'interview' ? 'Live Interview' : 'Assessment Results'}
            </div>
            <div className="topbar-sub">
              {view === 'dashboard' ? 'Overview · April 2026' :
                view === 'assessment' ? `Step ${assessmentStep} of 3 — ${assessmentStep === 1 ? 'Upload Documents' : assessmentStep === 2 ? 'Candidate Details' : 'Review & Launch'}` :
                  view === 'interview' ? `${candidateName} · ${candidateRole}` :
                    `${candidateName} · Completed Apr 26, 2026`}
            </div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
            {sessionId && view !== 'interview' && (
              <button className="btn btn-primary btn-sm" onClick={() => setView('interview')}>● Resume Interview</button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => { setView('assessment'); setAssessmentStatus('idle'); setAssessmentStep(1); }}>+ New Session</button>
          </div>
        </header>

        <div className="content">
          {view === 'dashboard' && (
            <div className="view active">
              <div className="page-header">
                <h1 className="page-title">Hiring Console</h1>
                <p className="page-sub">SkillProbe AI is active. {recentCandidates.length} sessions in history.</p>
              </div>
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-label">Total Candidates</div>
                  <div className="stat-value">{recentCandidates.length}</div>
                  <div className="stat-delta delta-up">↑ 12% vs last month</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Qualified (≥80%)</div>
                  <div className="stat-value">{recentCandidates.filter(c => c.score >= 80).length}</div>
                  <div className="stat-delta delta-up">↑ 5% avg score</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Interviewed</div>
                  <div className="stat-value">{recentCandidates.filter(c => c.status === 'Interviewed').length}</div>
                  <div className="stat-delta delta-up">● 2 active now</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">AI Accuracy</div>
                  <div className="stat-value">94%</div>
                  <div className="stat-delta">Verified by human audit</div>
                </div>
              </div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header">
                    <div className="card-title">Candidate Pipeline</div>
                    <button className="btn btn-ghost btn-sm">View All</button>
                  </div>
                  <div className="card-body">
                    {recentCandidates.map(c => (
                      <div key={c.id} className="candidate-row" onClick={() => { setReport(null); setView('results'); }}>
                        <div className="cand-avatar" style={{ background: c.status === 'Rejected' ? 'var(--bg2)' : 'var(--accent2)' }}>
                          {c.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="cand-name">{c.name}</div>
                          <div className="cand-role">{c.role}</div>
                        </div>
                        <span className={`cand-status ${c.score >= 80 ? 'status-done' : 'status-pending'}`}>{c.score}%</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card">
                  <div className="card-header">
                    <div className="card-title">Quick Actions</div>
                  </div>
                  <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setView('assessment')}>
                      <PlayCircle size={16} /> Start New Interview
                    </button>
                    <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setView('shortlist-bulk')}>
                      <Users size={16} /> Bulk Resume Audit
                    </button>
                    <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}>
                      <FileText size={16} /> Manage Job Descriptions
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {view === 'shortlist-bulk' && (
            <div className="view active">
              <div className="page-header"><h1 className="page-title">Bulk Shortlist</h1><p className="page-sub">Analyze batch resumes against the JD.</p></div>
              <div className="two-col" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="card" style={{ height: 'fit-content' }}>
                  <div className="card-header"><div className="card-title">Input Requirements</div></div>
                  <div className="card-body">
                    <div className="form-group"><label className="form-label">Job Description</label><textarea className="form-textarea" value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste JD..." /></div>
                    <div className="form-group"><label className="form-label">Upload Resumes</label><div className="upload-zone" onClick={() => document.getElementById('bf').click()}><Upload size={24} /><div className="upload-title">{resumeFiles.length > 0 ? `${resumeFiles.length} files selected` : "Select Files"}</div><input id="bf" type="file" multiple hidden onChange={(e) => setResumeFiles(Array.from(e.target.files))} /></div></div>
                    <button className="btn btn-primary" style={{ width: '100%', marginTop: '16px' }} onClick={handleBulkShortlist} disabled={isBulkLoading}>{isBulkLoading ? "Auditing..." : "Launch Bulk Audit"}</button>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header"><div className="card-title">Audit Results</div></div>
                  <div className="card-body">
                    {bulkResults.length > 0 ? (
                      <div>
                        <div className="success-box">Found {bulkResults.filter(r => r.score >= 80).length} qualified candidates (≥80%).</div>
                        {bulkResults.map((r, i) => (
                          <div key={i} className="candidate-row" style={{ flexDirection: 'column', alignItems: 'flex-start', padding: '16px 0' }}>
                            <div style={{ display: 'flex', width: '100%', alignItems: 'center', gap: '12px' }}>
                              <div className="cand-avatar" style={{ background: r.score >= 80 ? 'var(--green-bg)' : 'var(--red-bg)', color: r.score >= 80 ? 'var(--green)' : 'var(--red)' }}>
                                {r.score >= 80 ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                              </div>
                              <div>
                                <div className="cand-name">{r.name}</div>
                                <div className="cand-role">{r.score >= 80 ? 'Qualified' : 'Rejected'}</div>
                              </div>
                              <span className={`cand-status ${r.score >= 80 ? 'status-done' : 'status-pending'}`} style={{ background: r.score < 80 ? 'var(--red-bg)' : '', color: r.score < 80 ? 'var(--red)' : '' }}>{r.score}%</span>
                            </div>
                            <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--text3)', paddingLeft: '48px', fontStyle: 'italic' }}>
                              <strong>AI Reason:</strong> {r.explanation}
                            </div>
                          </div>
                        ))}

                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text3)' }}>{isBulkLoading ? "Processing candidates..." : "Results will appear here after audit."}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {view === 'assessment' && (
            <div className="view active">
              <div className="step-indicator">
                <div className={`step-item ${assessmentStep === 1 ? 'active' : assessmentStep > 1 ? 'done' : ''}`}>
                  <div className="step-num">{assessmentStep > 1 ? '✓' : '1'}</div> Upload Documents
                </div>
                <div className="step-line"></div>
                <div className={`step-item ${assessmentStep === 2 ? 'active' : assessmentStep > 2 ? 'done' : ''}`}>
                  <div className="step-num">{assessmentStep > 2 ? '✓' : '2'}</div> Candidate Details
                </div>
                <div className="step-line"></div>
                <div className={`step-item ${assessmentStep === 3 ? 'active' : ''}`}>
                  <div className="step-num">3</div> Review & Launch
                </div>
                <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={loadSampleData}>⚡ Load sample data</button>
              </div>

              {assessmentStep === 1 && (
                <div className="two-col" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div className="card">
                    <div className="card-header"><div className="card-title">Job Description</div></div>
                    <div className="card-body">
                      <div className="upload-zone" onClick={() => document.getElementById('jd-input').click()} style={{ marginBottom: '16px' }}>
                        <Upload size={32} color="var(--text3)" style={{ marginBottom: '12px' }} />
                        <div className="upload-title">{jd ? "JD Content Loaded" : "Drop Job Description here"}</div>
                        <div className="upload-sub">Or paste below — PDF, DOCX, or plain text</div>
                        <input id="jd-input" type="file" hidden onChange={(e) => {
                          const file = e.target.files[0];
                          if (!file) return;
                          setJdFile(file);
                          if (file.type === "text/plain") {
                            const reader = new FileReader();
                            reader.onload = (ev) => setJd(ev.target.result);
                            reader.readAsText(file);
                          } else {
                            setJd(""); // Clear text if it's a binary file
                          }
                        }} />
                      </div>
                      <textarea
                        className="form-textarea"
                        placeholder="Paste the full job description here..."
                        value={jd}
                        onChange={(e) => {
                          setJd(e.target.value);
                          if (e.target.value.trim()) setJdFile(null); // Clear file if typing manually
                        }}
                        style={{ height: '200px' }}
                      />
                    </div>
                  </div>
                  <div className="card">
                    <div className="card-header"><div className="card-title">Candidate Resume</div></div>
                    <div className="card-body">
                      <div className="upload-zone" onClick={() => document.getElementById('res-input').click()} style={{ marginBottom: '16px' }}>
                        <Users size={32} color="var(--text3)" style={{ marginBottom: '12px' }} />
                        <div className="upload-title">{resumeFiles[0] ? resumeFiles[0].name : "Drop Candidate Resume here"}</div>
                        <div className="upload-sub">{jdFile ? `JD: ${jdFile.name} selected` : 'Select PDF, DOCX, or plain text'}</div>
                        <input id="res-input" type="file" hidden onChange={(e) => setResumeFiles([e.target.files[0]])} />
                      </div>
                      <p style={{ fontSize: '12px', color: 'var(--text3)', textAlign: 'center', marginBottom: '20px' }}>
                        {jdFile ? "Both documents ready for analysis." : "Manual upload required for AI skill mapping."}
                      </p>
                      <button
                        className="btn btn-primary"
                        style={{ width: '100%', marginTop: '20px' }}
                        onClick={handlePreProcess}
                        disabled={(!jd && !jdFile) || resumeFiles.length === 0 || isProcessingDocs}
                      >
                        {isProcessingDocs ? "Processing Documents..." : "Next Step: Candidate Details"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {assessmentStep === 2 && (
                <div className="card" style={{ maxWidth: '600px', margin: '0 auto' }}>
                  <div className="card-header"><div className="card-title">Confirm Candidate Details</div></div>
                  <div className="card-body">
                    <div className="form-group">
                      <label className="form-label">Full Name</label>
                      <input className="form-input" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Target Role</label>
                      <input className="form-input" value={candidateRole} onChange={(e) => setCandidateRole(e.target.value)} />
                    </div>
                    <div className="extracted-card">
                      <div className="extracted-label">Extracted Skills from Documents</div>
                      <div className="extracted-skills">
                        {extractedSkills && extractedSkills.length > 0 ? extractedSkills.map((s, i) => (
                          <span key={i} className={`etag ${s.priority === 'required' ? 'etag-required' : 'etag-preferred'}`}>
                            {s.skill}
                          </span>
                        )) : (
                          <span style={{ color: 'var(--text3)', fontSize: '12px' }}>No skills extracted. Check JD/Resume.</span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                      <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setAssessmentStep(1)}>Back</button>
                      <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => setAssessmentStep(3)}>Next: Review & Launch</button>
                    </div>
                  </div>
                </div>
              )}

              {assessmentStep === 3 && (
                <div className="card" style={{ maxWidth: '600px', margin: '0 auto', textAlign: 'center' }}>
                  <div className="card-body" style={{ padding: '40px' }}>
                    <div className="logo-dot" style={{ width: '60px', height: '60px', margin: '0 auto 24px', fontSize: '24px' }}>⚡</div>
                    <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '28px', marginBottom: '8px' }}>Ready to Launch?</h2>
                    <p style={{ color: 'var(--text2)', marginBottom: '32px' }}>Sara will now analyze the JD and Resume to prepare a custom interview plan for {candidateName}.</p>
                    <div style={{ background: 'var(--bg2)', borderRadius: 'var(--r)', padding: '20px', textAlign: 'left', marginBottom: '32px' }}>
                      <div style={{ marginBottom: '12px' }}><strong>Candidate:</strong> {candidateName}</div>
                      <div style={{ marginBottom: '12px' }}><strong>Role:</strong> {candidateRole}</div>
                      <div><strong>Focus Areas:</strong> Technical Depth, Problem Solving, Communication</div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setAssessmentStep(2)}>Back</button>
                      <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleStartInterview}>Launch Interview Session</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {view === 'interview' && (
            <div className="view active">
              {assessmentStatus === 'extracting' ? (
                <div style={{ textAlign: 'center', padding: '100px' }}>
                  <div className="typing-indicator" style={{ justifyContent: 'center' }}>
                    <div className="typing-dot"></div>
                    <div className="typing-dot"></div>
                    <div className="typing-dot"></div>
                  </div>
                  <p style={{ marginTop: '20px', color: 'var(--text2)' }}>Sara is preparing the session...</p>
                </div>
              ) : assessmentStatus === 'analyzing' ? (
                <div style={{ textAlign: 'center', padding: '100px' }}>
                  <div className="typing-indicator" style={{ justifyContent: 'center' }}>
                    <div className="typing-dot"></div>
                    <div className="typing-dot"></div>
                    <div className="typing-dot"></div>
                  </div>
                  <Zap size={48} className="status-live" style={{ marginBottom: '20px' }} />
                  <p style={{ marginTop: '20px', color: 'var(--text2)' }}>Sara is analyzing your performance and generating a deep-dive report...</p>
                  <p style={{ fontSize: '12px', color: 'var(--text3)', marginTop: '8px' }}>This usually takes 15-30 seconds.</p>
                </div>
              ) : (
                <div className="interview-layout">
                  <div className="chat-panel">
                    <div className="chat-header">
                      <div className="chat-avatar">S</div>
                      <div>
                        <div className="chat-name">Sara</div>
                        <div className="chat-status-text">● Live Session</div>
                      </div>
                      <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div className="cand-status status-live" style={{ background: 'transparent' }}>{formatTime(timer)}</div>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={handleEndInterview}
                          disabled={assessmentStatus === 'analyzing'}
                        >
                          {assessmentStatus === 'analyzing' ? 'Ending...' : 'End Session'}
                        </button>
                      </div>
                    </div>

                    <div className="skill-progress-bar">
                      <div className="sp-label">
                        <span>Interview Progress</span>
                        <span>{Math.min(Math.round((messages.length / 10) * 100), 100)}%</span>
                      </div>
                      <div className="sp-track">
                        <div className="sp-fill" style={{ width: `${Math.min((messages.length / 10) * 100), 100}%` }}></div>
                      </div>
                    </div>

                    <div className="chat-messages">
                      {messages.map((m, i) => (
                        <div key={i} className={`message ${m.role === 'agent' ? 'agent' : 'user'}`}>
                          <div className={m.role === 'agent' ? 'msg-avatar' : 'msg-user-av'}>
                            {m.role === 'agent' ? 'S' : 'AK'}
                          </div>
                          <div>
                            {m.role === 'agent' && (
                              <span className="msg-tag">
                                {i === 0 ? 'Introduction' :
                                  i === 2 ? 'React — Level 3' :
                                    i === 4 ? 'PostgreSQL — Level 4' : 'Deep Probe'}
                              </span>
                            )}
                            <div className={`msg-bubble ${m.role === 'agent' ? 'agent' : 'user'}`}>
                              {m.content}
                            </div>
                          </div>
                        </div>
                      ))}
                      {isTyping && (
                        <div className="message agent">
                          <div className="msg-avatar">S</div>
                          <div className="typing-indicator">
                            <div className="typing-dot"></div>
                            <div className="typing-dot"></div>
                            <div className="typing-dot"></div>
                          </div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>
                    <div className="chat-input-area">
                      <button className="btn btn-ghost" style={{ padding: '8px', borderRadius: '50%' }} onClick={toggleListening}>
                        {isListening ? <Mic size={20} /> : <MicOff size={20} />}
                      </button>
                      <input
                        className="chat-input"
                        placeholder="Type your answer here..."
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                      />
                      <button className="send-btn" onClick={handleSendMessage}>
                        <ArrowRight size={20} color="white" />
                      </button>
                    </div>
                  </div>

                  <div className="side-panel">
                    <div className="info-card">
                      <div className="info-card-header">Current Skill Focus</div>
                      <div className="info-card-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                          <span style={{ fontWeight: 600 }}>PostgreSQL</span>
                          <span className="etag etag-required" style={{ fontSize: '10px' }}>Required</span>
                        </div>
                        <div className="depth-indicator">
                          <div className="depth-bar done"></div>
                          <div className="depth-bar done"></div>
                          <div className="depth-bar active"></div>
                          <div className="depth-bar"></div>
                          <div className="depth-bar"></div>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text3)' }}>Level 3 — Tradeoffs & edge cases</p>
                      </div>
                    </div>

                    <div className="info-card">
                      <div className="info-card-header">Live Skill Scores</div>
                      <div className="info-card-body">
                        <div className="score-preview">
                          <div className="score-dot" style={{ background: 'var(--green)' }}></div>
                          <span className="score-skill">React</span>
                          <span className="score-val" style={{ background: 'var(--green-bg)', color: 'var(--green)' }}>4/5</span>
                        </div>
                        <div className="score-preview">
                          <div className="score-dot" style={{ background: 'var(--green)' }}></div>
                          <span className="score-skill">Node.js</span>
                          <span className="score-val" style={{ background: 'var(--green-bg)', color: 'var(--green)' }}>3/5</span>
                        </div>
                        <div className="score-preview">
                          <div className="score-dot" style={{ background: 'var(--purple)' }}></div>
                          <span className="score-skill">PostgreSQL</span>
                          <span className="score-val" style={{ background: 'var(--purple-bg)', color: 'var(--purple)' }}>···</span>
                        </div>
                      </div>
                    </div>

                    <div className="info-card">
                      <div className="info-card-header">Suggested Probes</div>
                      <div className="info-card-body">
                        <div className="quick-probe">
                          <button className="probe-btn" onClick={() => setInput("When would you choose a partial index over a full one?")}>When use partial index?</button>
                          <button className="probe-btn" onClick={() => setInput("How did you handle migrations in production without downtime?")}>Zero-downtime migrations</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {view === 'results' && (
            <div className="view active">
              {!report ? (
                <div style={{ textAlign: 'center', padding: '100px' }}>
                  <BarChart3 size={48} color="var(--text3)" />
                  <p style={{ marginTop: '20px' }}>Generating Detailed Report...</p>
                </div>
              ) : (
                <div className="results-view">
                  <div className="results-hero">
                    <div className="results-score-ring" style={{ background: `conic-gradient(var(--green) 0% ${Math.round(report.data?.communication?.overall * 10) || 75}%, var(--surface2) ${Math.round(report.data?.communication?.overall * 10) || 75}% 100%)` }}>
                      <div className="ring-val">{Math.round(report.data?.communication?.overall * 10) || 75}%</div>
                    </div>
                    <div className="results-meta">
                      <h2>
                        {report.data?.communication?.overall >= 9 ? 'Elite Mastermind Candidate' : 
                         report.data?.communication?.overall >= 8 ? 'Exceptional Candidate' : 
                         report.data?.communication?.overall >= 7 ? 'Qualified Candidate' : 
                         report.data?.communication?.overall >= 5 ? 'Partial Match — Promising Candidate' : 
                         'Development Required'}
                      </h2>
                      <p>{report.data?.executive_summary}</p>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                        <span className="etag etag-required" style={{ background: 'var(--green-bg)', color: 'var(--green)' }}>
                          {report.data?.skill_assessment?.filter(s => s.assessed >= 3).length} Skills Met
                        </span>
                        <span className="etag etag-required" style={{ background: 'var(--red-bg)', color: 'var(--red)' }}>
                          {report.data?.skill_assessment?.filter(s => s.assessed < 3).length} Critical Gaps
                        </span>
                      </div>
                    </div>
                    <div style={{ marginLeft: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <button className="btn btn-primary btn-sm"><Download size={14} /> Export PDF</button>
                      <button className="btn btn-ghost btn-sm">Share Report</button>
                    </div>
                  </div>

                  <div className="tab-pills">
                    <button className={`tab-pill ${resultTab === 'skills' ? 'active' : ''}`} onClick={() => setResultTab('skills')}>Technical Scorecard</button>
                    <button className={`tab-pill ${resultTab === 'plan' ? 'active' : ''}`} onClick={() => setResultTab('plan')}>Upskilling Roadmap</button>
                  </div>

                  {resultTab === 'skills' && (
                    <div className="view active animate-in">
                      {report.data?.skill_assessment?.map((s, i) => (
                        <div key={i} className="skill-result-row">
                          <div className={`status-indicator ${s.assessed_level >= 4 ? 'bg-green' : s.assessed_level >= 3 ? 'bg-amber' : 'bg-red'}`}></div>
                          <div className="sr-name">{s.skill}</div>
                          <div className="etag etag-required" style={{ marginRight: '16px', fontSize: '10px' }}>{s.priority || 'REQUIRED'}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text3)', marginRight: '12px', fontWeight: 600, textTransform: 'uppercase' }}>Assessed</div>
                          <div className="level-dots" style={{ marginRight: '20px' }}>
                            {[1, 2, 3, 4, 5].map(d => (
                              <div key={d} className={`level-dot ${d <= s.assessed_level ? (s.assessed_level >= 4 ? 'ld-filled-green' : s.assessed_level >= 3 ? 'ld-filled-amber' : 'ld-filled-red') : ''}`}></div>
                            ))}
                          </div>
                          <div className={`large-status-dot ${s.assessed_level >= 4 ? 'bg-green' : s.assessed_level >= 3 ? 'bg-amber' : 'bg-red'}`}></div>
                        </div>
                      ))}
                    </div>
                  )}

                  {resultTab === 'plan' && (
                    <div className="view active animate-in">
                      {report.data?.learning_path?.map((lp, i) => (
                        <div key={i} className="plan-section">
                          <div className="plan-section-header">
                            <span className="etag etag-required bg-red" style={{ marginRight: '16px', fontSize: '10px', color: 'var(--red)' }}>
                              PRIORITY {i === 0 ? 'I — CRITICAL' : i === 1 ? 'II — HIGH' : 'III'}
                            </span>
                            <h3 style={{ fontSize: '18px', fontWeight: 600 }}>{lp.skill}</h3>
                            <span style={{ marginLeft: 'auto', fontSize: '13px', color: 'var(--text2)', fontWeight: 500 }}>
                              {lp.current_level}/5 → {lp.target_level}/5 target
                            </span>
                          </div>

                          <div className="plan-summary-line">
                            <div className="res-stat"><Clock size={14} /> {lp.time_estimate}</div>
                            <div className="v-line"></div>
                            <div className="res-stat"><BarChart3 size={14} /> Gap: {lp.current_level - lp.target_level} levels</div>
                            <div className="v-line"></div>
                            <div className="res-stat"><Zap size={14} /> Adjacent: Strong foundation helps</div>
                          </div>

                          <div className="plan-timeline">
                            {lp.milestones?.map((m, mi) => (
                              <div key={mi} className="timeline-block">
                                <div className="time-label">Wk {m.weeks}</div>
                                <div className="time-content">
                                  <div className="time-topic">{m.topic}</div>
                                  <div className="time-resource-link">
                                    <Layers size={12} /> {m.resource}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="resource-list">
                            <div className="res-item">
                              <div className="res-icon bg-purple"><FileText size={16} /></div>
                              <div className="res-name">Designing Data-Intensive Applications — Kleppmann</div>
                              <span className="res-tag tag-paid">PAID</span>
                            </div>
                            <div className="res-item">
                              <div className="res-icon bg-green"><PlayCircle size={16} /></div>
                              <div className="res-name">ByteByteGo System Design YouTube Channel</div>
                              <span className="res-tag tag-free">FREE</span>
                            </div>
                          </div>

                          <div className="success-marker">
                            <CheckCircle2 size={18} style={{ color: 'var(--green)', marginTop: '2px' }} />
                            <div>
                              <strong>Verification Milestone:</strong> Candidate can explain sharding vs partitioning and design a zero-downtime migration strategy using a dual-write pattern.
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
