import { useEffect, useRef, useState } from 'react';
import { AudioLines, ArrowLeft, ArrowRight, Check, Clipboard, FileText, Mic, MicOff, Plus, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import { ConsultationSession, doctors, DoseSchedule, Language, newMedication, newSession, patients, ParseResult, Report } from './model';
import { loadSessions, saveSessions } from './storage';
import { VoiceStream } from './voice';
import { draftExplanationWithModel, draftReportWithModel, type ExplanationDraft } from './ai';
import './workflow.css';

type View = 'home' | 'doctor' | 'doctor-patients' | 'doctor-dashboard' | 'patient' | 'patient-dashboard' | 'capture' | 'report' | 'explanation' | 'doctor-session' | 'patient-session';
const demoTranscript = 'Symptoms: fever and cough for 3 days. Diagnosis: viral fever. Treatment and advice: rest, drink fluids and stay hydrated. Prescription: paracetamol 500 mg, one dose in the morning, no dose in the afternoon and one dose at night for 3 days. Follow-up: after 5 days.';
const fields: Array<[keyof Omit<Report, 'medications'>, string]> = [
  ['symptoms', 'Symptoms'], ['diagnosis', 'Diagnosis'],
  ['treatmentAdvice', 'Treatment and advice'], ['followUp', 'Follow-up'],
];
const doseFields: Array<[keyof DoseSchedule, string]> = [
  ['morning', 'Morning dose number'], ['afternoon', 'Afternoon dose number'], ['night', 'Night dose number'],
];

function dateLabel(value: string) { return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); }
function displayStatus(status: ConsultationSession['status']) { return status === 'published' ? 'Published' : status === 'transcript' ? 'Transcript' : status === 'report-draft' ? 'Report draft' : status === 'report-approved' ? 'Report approved' : 'Summary draft'; }
function initials(name: string) { return name.replace(/^Dr\.\s*/, '').split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase(); }

export default function App() {
  const [view, setView] = useState<View>('home');
  const [doctorId, setDoctorId] = useState(doctors[0].id);
  const [patientId, setPatientId] = useState(patients[0].id);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ConsultationSession[]>(loadSessions);
  const [consent, setConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [speechLanguage, setSpeechLanguage] = useState('en-IN');
  const [message, setMessage] = useState('');
  const [reportChecked, setReportChecked] = useState(false);
  const [explanationChecked, setExplanationChecked] = useState(false);
  const [modelBusy, setModelBusy] = useState(false);
  const [modelReady, setModelReady] = useState<boolean | null>(null);
  const voiceRef = useRef<VoiceStream | null>(null);
  const active = sessions.find(session => session.id === activeId);
  const selectedDoctor = doctors.find(doctor => doctor.id === doctorId)!;
  const selectedPatient = patients.find(patient => patient.id === patientId)!;

  useEffect(() => { if (!saveSessions(sessions)) setMessage('Browser storage is unavailable or full. Your changes may be lost after refresh.'); }, [sessions]);
  useEffect(() => () => voiceRef.current?.stop(), []);
  useEffect(() => {
    const check = () => { void fetch('/api/health').then(response => response.json()).then(data => setModelReady(Boolean(data.ready))).catch(() => setModelReady(false)); };
    check();
    const timer = window.setInterval(check, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const updateSession = (id: string, patch: Partial<ConsultationSession>) =>
    setSessions(current => current.map(session => session.id === id ? { ...session, ...patch } : session));

  const goHome = () => { voiceRef.current?.stop(); setListening(false); setActiveId(null); setView('home'); setMessage(''); };
  const openDoctorSession = (session: ConsultationSession) => {
    setActiveId(session.id); setMessage(''); setReportChecked(false); setExplanationChecked(false);
    setView(session.status === 'transcript' ? 'capture' : session.status === 'report-draft' ? 'report' : session.status === 'published' ? 'doctor-session' : 'explanation');
  };
  const startSession = () => {
    const session = newSession(doctorId, patientId);
    setSessions(current => [session, ...current]); setActiveId(session.id); setConsent(false);
    setReportChecked(false); setMessage(''); setView('capture');
  };
  const startListening = async () => {
    if (!active || !consent) { setMessage('Confirm patient consent before starting the microphone.'); return; }
    if (voiceRef.current) { setMessage('The last recording is still being transcribed. Please wait.'); return; }
    const sessionId = active.id;
    const stream = new VoiceStream(
      active.transcript,
      text => updateSession(sessionId, { transcript: text }),
      error => setMessage(error),
      () => { setListening(false); setFinishing(false); voiceRef.current = null; setMessage('Transcription complete. Review the transcript before drafting the report.'); },
    );
    voiceRef.current = stream;
    try {
      await stream.start(speechLanguage);
      setListening(true); setFinishing(false); setMessage('Microphone connected to local Whisper. Transcript segments appear after a short delay.');
    } catch (error) {
      setListening(false); setFinishing(false); voiceRef.current = null;
      setMessage(error instanceof Error ? error.message : 'Could not start the local speech service.');
    }
  };
  const stopListening = () => { if (voiceRef.current) { setFinishing(true); setMessage('Finishing the last words locally. Please wait before drafting the report.'); } voiceRef.current?.stop(); setListening(false); };
  const draftReport = async () => {
    if (modelBusy) return;
    if (listening) { stopListening(); setMessage('Microphone stopped. Wait for the last words to appear, review the transcript, then select Draft report again.'); return; }
    if (voiceRef.current) { setMessage('Whisper is still transcribing the recording. Wait for completion before drafting the report.'); return; }
    if (!active?.transcript.trim()) { setMessage('Add consultation text before drafting the report.'); return; }
    stopListening();
    setModelBusy(true); setMessage('Qwen is drafting the report from the corrected transcript...');
    let parsed: ParseResult;
    try { parsed = await draftReportWithModel(active.transcript); setMessage('Model draft ready. Check every field against the transcript.'); }
    catch (error) { setModelBusy(false); setMessage(error instanceof Error ? error.message : 'The local model could not draft the report. Try again.'); return; }
    updateSession(active.id, { ...parsed, status: 'report-draft', reportApprovedAt: undefined, explanation: '', publishedAt: undefined });
    setReportChecked(false); setModelBusy(false); setView('report');
  };
  const editReport = (report: Report) => {
    if (!active || modelBusy) return;
    updateSession(active.id, { report, status: 'report-draft', reportApprovedAt: undefined, explanation: '', publishedAt: undefined });
    setReportChecked(false);
  };
  const approveReport = async () => {
    if (!active || !reportChecked || modelBusy) return;
    if (/\b\d+\s*(?:mg|mcg|ml|g)\b/i.test(active.report.diagnosis) || active.report.medications.some(medicine => medicine.name.trim() && active.report.diagnosis.toLowerCase().includes(medicine.name.trim().toLowerCase()))) {
      setMessage('The diagnosis appears to contain a medicine or dose. Correct the diagnosis before approval.'); return;
    }
    const language = active.explanationLanguage;
    setModelBusy(true); setMessage('Qwen is writing a short patient summary from the approved report...');
    let draft: ExplanationDraft;
    try { draft = await draftExplanationWithModel(active.report, language); setMessage('Patient summary ready. Review its wording before publication.'); }
    catch (error) { setModelBusy(false); setMessage(error instanceof Error ? error.message : 'The local model could not write the summary. Try again.'); return; }
    updateSession(active.id, {
      status: 'explanation-draft', reportApprovedAt: new Date().toISOString(),
      explanation: draft.text, explanationNeedsReview: draft.needsReview, explanationWarnings: draft.warnings,
    });
    setExplanationChecked(false); setModelBusy(false); setView('explanation');
  };
  const setExplanationLanguage = async (language: Language) => {
    if (!active || modelBusy) return;
    setModelBusy(true); setMessage('Writing the summary in the selected language...');
    let draft: ExplanationDraft;
    try { draft = await draftExplanationWithModel(active.report, language); setMessage('Patient summary ready. Review its wording before publication.'); }
    catch (error) { setModelBusy(false); setMessage(error instanceof Error ? error.message : 'The local model could not write the summary. Try again.'); return; }
    updateSession(active.id, { explanationLanguage: language, explanation: draft.text, explanationNeedsReview: draft.needsReview, explanationWarnings: draft.warnings, status: 'explanation-draft', publishedAt: undefined });
    setExplanationChecked(false); setModelBusy(false);
  };
  const publish = () => {
    if (!active || !explanationChecked || !active.explanation.trim()) return;
    updateSession(active.id, { status: 'published', publishedAt: new Date().toISOString() });
    setMessage(''); setView('doctor-session');
  };
  const copyExplanation = async () => {
    if (!active?.explanation) return;
    try { await navigator.clipboard.writeText(active.explanation); setMessage('Approved summary copied.'); }
    catch { setMessage('Clipboard unavailable. Select the summary text to copy it.'); }
  };

  return <div className="app"><header className="topbar"><button className="brand" onClick={goHome}><span className="brand-icon"><AudioLines size={20}/></span><span>voice<strong>scribe</strong></span><small>CLINICAL DEMO</small></button><div className="header-right"><span className="demo-badge">FICTIONAL DEMO DATA</span><span className={modelReady ? 'model-pill ready' : 'model-pill'}>{modelReady === null ? 'CHECKING MODEL' : modelReady ? 'REPORT MODEL READY' : 'REPORT MODEL UNAVAILABLE'}</span>{view !== 'home' && <button className="text-button" onClick={goHome}>Switch role</button>}</div></header>
    <main className={modelBusy ? 'page busy' : 'page'}>
      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage('')} aria-label="Dismiss">×</button></div>}

      {view === 'home' && <section className="hero"><div className="eyebrow">VOICE-FIRST CONSULTATION WORKFLOW</div><h1>From conversation to clarity.</h1><p>Capture the consultation, approve the clinical report, then publish a clear summary for the patient.</p><div className="role-grid"><button className="role-card" onClick={() => setView('doctor')}><Stethoscope size={30}/><strong>Doctor workspace</strong><span>Record, review and publish consultations</span><ArrowRight size={18}/></button><button className="role-card" onClick={() => setView('patient')}><Users size={30}/><strong>Patient view</strong><span>Read published reports and summaries</span><ArrowRight size={18}/></button></div><p className="fine-print"><ShieldCheck size={15}/> Demo profiles only. No account or secret key required.</p></section>}

      {view === 'doctor' && <section>
        <div className="page-heading"><div><div className="eyebrow">DOCTOR WORKSPACE</div><h1>Choose your doctor profile.</h1><p>Select a profile to open the patient list.</p></div><button className="button subtle" onClick={goHome}><ArrowLeft size={16}/> Roles</button></div>
        <div className="profile-grid doctor-profile-grid">{doctors.map(doctor => <button className="profile-card" key={doctor.id} onClick={() => { setDoctorId(doctor.id); setView('doctor-patients'); setMessage(''); }}>
          <span className="profile-card-top"><span className="profile-avatar doctor-avatar">{initials(doctor.name)}</span><ArrowRight size={20}/></span>
          <strong>{doctor.name}</strong><span className="profile-description">{doctor.specialty}</span>
          <span className="profile-card-footer"><span>{sessions.filter(session => session.doctorId === doctor.id).length} consultations</span><span>Open profile</span></span>
        </button>)}</div>
      </section>}

      {view === 'doctor-patients' && <section>
        <div className="page-heading"><div><div className="eyebrow">{selectedDoctor.name.toUpperCase()} · PATIENTS</div><h1>Choose a patient.</h1><p>Open a patient profile to start a session or review previous consultations.</p></div><button className="button subtle" onClick={() => setView('doctor')}><ArrowLeft size={16}/> Doctors</button></div>
        <div className="profile-grid">{patients.map(patient => <button className="profile-card" key={patient.id} onClick={() => { setPatientId(patient.id); setView('doctor-dashboard'); setMessage(''); }}>
          <span className="profile-card-top"><span className="profile-avatar patient-avatar">{initials(patient.name)}</span><ArrowRight size={20}/></span>
          <strong>{patient.name}</strong><span className="profile-description">{patient.age} years · {patient.gender}</span>
          <span className="profile-card-footer"><span>{sessions.filter(session => session.doctorId === doctorId && session.patientId === patient.id).length} sessions</span><span>Open profile</span></span>
        </button>)}</div>
      </section>}

      {view === 'doctor-dashboard' && <section>
        <div className="page-heading"><div><div className="eyebrow">{selectedDoctor.name.toUpperCase()} · PATIENT PROFILE</div><h1>{selectedPatient.name}</h1><p>Start a consultation or reopen one of this patient’s sessions.</p></div><div className="page-heading-actions"><button className="button subtle" onClick={() => setView('doctor-patients')}><ArrowLeft size={16}/> Patients</button><button className="button primary" onClick={startSession}><Plus size={17}/> New session</button></div></div>
        <PatientCard patientId={patientId}/>
        <h2 className="section-heading">Sessions with {selectedDoctor.name}</h2>
        <div className="session-list">{sessions.filter(session => session.patientId === patientId && session.doctorId === doctorId).sort((a,b) => b.createdAt.localeCompare(a.createdAt)).map(session => <button className="session-row" key={session.id} onClick={() => openDoctorSession(session)}><span><strong>{dateLabel(session.createdAt)}</strong><small>{session.report.diagnosis || 'Consultation in progress'}</small></span><em className={session.status === 'published' ? 'status published' : 'status'}>{displayStatus(session.status)}</em><ArrowRight size={17}/></button>)}{!sessions.some(session => session.patientId === patientId && session.doctorId === doctorId) && <div className="empty-state">No sessions yet. Start the first consultation above.</div>}</div>
      </section>}

      {view === 'patient' && <section>
        <div className="page-heading"><div><div className="eyebrow">PATIENT VIEW</div><h1>Choose your patient profile.</h1><p>Select a profile to read its published consultations.</p></div><button className="button subtle" onClick={goHome}><ArrowLeft size={16}/> Roles</button></div>
        <div className="profile-grid">{patients.map(patient => <button className="profile-card" key={patient.id} onClick={() => { setPatientId(patient.id); setView('patient-dashboard'); setMessage(''); }}>
          <span className="profile-card-top"><span className="profile-avatar patient-avatar">{initials(patient.name)}</span><ArrowRight size={20}/></span>
          <strong>{patient.name}</strong><span className="profile-description">{patient.age} years · {patient.gender}</span>
          <span className="profile-card-footer"><span>{sessions.filter(session => session.patientId === patient.id && session.status === 'published').length} published</span><span>Open profile</span></span>
        </button>)}</div>
      </section>}

      {view === 'patient-dashboard' && <section>
        <div className="page-heading"><div><div className="eyebrow">PATIENT PROFILE</div><h1>{selectedPatient.name}</h1><p>Read the reports and summaries your doctors have published.</p></div><button className="button subtle" onClick={() => setView('patient')}><ArrowLeft size={16}/> Patients</button></div>
        <PatientCard patientId={patientId}/>
        <h2 className="section-heading">Published sessions</h2>
        <div className="session-list">{sessions.filter(session => session.patientId === patientId && session.status === 'published').sort((a,b) => b.createdAt.localeCompare(a.createdAt)).map(session => <button className="session-row" key={session.id} onClick={() => { setActiveId(session.id); setView('patient-session'); setMessage(''); }}><span><strong>{dateLabel(session.createdAt)}</strong><small>{session.report.diagnosis || 'Consultation'} · {doctors.find(doctor => doctor.id === session.doctorId)?.name}</small></span><em className="status published">Published</em><ArrowRight size={17}/></button>)}{!sessions.some(session => session.patientId === patientId && session.status === 'published') && <div className="empty-state">No published sessions yet. A doctor can create and publish one from the Doctor workspace.</div>}</div>
      </section>}

      {view === 'capture' && active && <section>
        <WorkflowSteps current={0}/>
        <div className="page-heading"><div><div className="eyebrow">NEW CONSULTATION · {selectedPatient.name.toUpperCase()}</div><h1>Capture the consultation.</h1><p>Speak naturally, then correct the transcript before drafting the report.</p></div><button className="button subtle" onClick={() => { stopListening(); setView('doctor-dashboard'); }}><ArrowLeft size={16}/> Dashboard</button></div>
        <div className="capture-grid">
          <div className="panel mic-panel">
            <div className="mic-circle"><Mic size={42}/></div>
            <strong>{finishing ? 'Finishing transcript' : listening ? 'Listening now' : 'Ready to record'}</strong>
            <p>Recognition language</p>
            <select value={speechLanguage} onChange={event => setSpeechLanguage(event.target.value)}><option value="en-IN">English (India)</option><option value="hi-IN">Hindi (India)</option><option value="te-IN">Telugu (India)</option></select>
            <label className="checkbox"><input type="checkbox" checked={consent} onChange={event => { setConsent(event.target.checked); if (!event.target.checked) stopListening(); }}/><span>The patient has consented to recording.</span></label>
            <button className="button primary full" disabled={finishing} onClick={listening ? stopListening : startListening}>{listening ? <MicOff size={17}/> : <Mic size={17}/>} {finishing ? 'Finishing...' : listening ? 'Stop local microphone' : 'Start local microphone'}</button>
            <p className="mic-help">Local Whisper adds transcript text every few seconds. After stopping, wait for the last words. Review medicine names, strengths, and dose counts carefully.</p>
          </div>
          <div className="panel">
            <div className="panel-title"><FileText size={17}/><h2>Live transcript</h2></div>
            <textarea className="transcript" aria-label="Consultation transcript" value={active.transcript} onChange={event => { voiceRef.current?.updateText(event.target.value); updateSession(active.id, { transcript: event.target.value }); }} placeholder="Your speech appears here. Correct any words, names, or dosages before drafting the report."/>
            <div className="tip"><strong>Suggested dictation:</strong> Symptoms: fever and cough for 3 days. Diagnosis: viral fever. Treatment and advice: rest and drink fluids. Prescription: paracetamol 500 mg, one dose in the morning, no dose in the afternoon, and one dose at night for 3 days. Follow-up: after 5 days.</div>
            <div className="actions"><button className="button subtle" onClick={() => { voiceRef.current?.updateText(demoTranscript); updateSession(active.id, { transcript: demoTranscript }); }}>Use sample transcript</button><button className="button primary" onClick={draftReport}>Draft report <ArrowRight size={17}/></button></div>
          </div>
        </div>
      </section>}

      {view === 'report' && active && <section>
        <WorkflowSteps current={1}/>
        <div className="page-heading">
          <div><div className="eyebrow">REPORT DRAFT · {selectedPatient.name.toUpperCase()}</div><h1>Review the clinical report.</h1><p>Check each AI-written field against the transcript. Unstated details appear as “Not stated.”</p></div>
          <div className="page-heading-actions">
            <button className="button subtle" disabled={modelBusy} onClick={draftReport}>Regenerate report</button>
            <button className="button subtle" onClick={() => setView('capture')}><ArrowLeft size={16}/> Edit transcript</button>
          </div>
        </div>
        <div className="review-grid">
          <div>
            <div className="panel">
              <div className="panel-title"><Stethoscope size={17}/><h2>Clinical report</h2></div>
              <div className="field-grid">{fields.map(([key, label]) => <label className="field" key={key}><span>{label}</span><input value={active.report[key]} onChange={event => editReport({ ...active.report, [key]: event.target.value })} placeholder="Not stated"/>{active.evidence[key] && <small>Source: {active.evidence[key]}</small>}</label>)}</div>
            </div>
            <div className="panel spaced">
              <div className="panel-title"><FileText size={17}/><h2>Prescription</h2></div>
              {active.report.medications.map((medicine, index) => <div className="medicine-row" key={medicine.id}>
                <div className="medicine-top"><strong>Medicine {index + 1}</strong><button className="text-button" onClick={() => editReport({ ...active.report, medications: active.report.medications.filter(item => item.id !== medicine.id) })}>Remove</button></div>
                <div className="medicine-fields">
                  <label className="field"><span>Medicine name and strength</span><input value={medicine.name} onChange={event => editReport({ ...active.report, medications: active.report.medications.map(item => item.id === medicine.id ? { ...item, name: event.target.value } : item) })} placeholder="Not stated"/></label>
                  <label className="field"><span>Duration</span><input value={medicine.duration} onChange={event => editReport({ ...active.report, medications: active.report.medications.map(item => item.id === medicine.id ? { ...item, duration: event.target.value } : item) })} placeholder="Not stated"/></label>
                </div>
                <div className="medicine-fields spaced-dose-fields">{doseFields.map(([key, label]) => <label className="field" key={key}><span>{label}</span><input value={medicine.dose[key]} onChange={event => editReport({ ...active.report, medications: active.report.medications.map(item => item.id === medicine.id ? { ...item, dose: { ...item.dose, [key]: event.target.value } } : item) })} placeholder="Not stated"/></label>)}</div>
                {active.evidence[`medications.${index}`] && <small className="source">Source: {active.evidence[`medications.${index}`]}</small>}
              </div>)}
              <button className="button subtle" onClick={() => editReport({ ...active.report, medications: [...active.report.medications, newMedication()] })}><Plus size={15}/> Add medicine</button>
            </div>
          </div>
          <div>
            <div className="panel"><div className="panel-title"><AudioLines size={17}/><h2>Source transcript</h2></div><p className="source-transcript">{active.transcript}</p></div>
            <div className="panel spaced"><h2>Items to check</h2>{active.issues.length ? <ul className="issue-list">{active.issues.map((issue, index) => <li key={`${issue.field}-${index}`}><strong>{issue.field}</strong>: {issue.message}</li>)}</ul> : <p>Compare the AI draft with the transcript before approval.</p>}{active.unparsed.length > 0 && <><h3>Unassigned transcript phrases</h3><ul className="issue-list">{active.unparsed.map((phrase, index) => <li key={index}>{phrase}</li>)}</ul></>}</div>
          </div>
        </div>
        <div className="approval-bar"><label className="checkbox"><input type="checkbox" checked={reportChecked} onChange={event => setReportChecked(event.target.checked)}/><span>I checked the report and prescription against the transcript.</span></label><button className="button primary" disabled={!reportChecked} onClick={approveReport}><Check size={17}/> Approve report</button></div>
      </section>}

      {view === 'explanation' && active && <section><WorkflowSteps current={2}/><div className="page-heading"><div><div className="eyebrow">REPORT APPROVED · {selectedPatient.name.toUpperCase()}</div><h1>Review the patient summary.</h1><p>The app drafted this from the approved report. Edit the wording before publishing.</p></div><button className="button subtle" onClick={() => { updateSession(active.id, { status: 'report-draft', reportApprovedAt: undefined, explanation: '', publishedAt: undefined }); setReportChecked(false); setView('report'); }}><ArrowLeft size={16}/> Edit report</button></div><div className="review-grid"><div className="panel"><div className="panel-title"><Users size={17}/><h2>Patient summary</h2></div><label className="field">Language<select value={active.explanationLanguage} onChange={event => setExplanationLanguage(event.target.value as Language)}><option value="en">English</option><option value="hi">Hindi</option><option value="te">Telugu</option></select></label><textarea className="explanation-text" aria-label="Patient summary" value={active.explanation} onChange={event => { updateSession(active.id, { explanation: event.target.value, status: 'explanation-draft', publishedAt: undefined }); setExplanationChecked(false); }}/>{(active.explanationWarnings || []).map((warning, index) => <p className="warning" key={index}>{warning}</p>)}<p className="tip">This summary uses the approved report. Check medicine wording in the chosen language before publishing.</p></div><div><div className="panel"><h2>Approved report at a glance</h2><ReportReadOnly report={active.report} patientId={active.patientId}/></div><div className="panel spaced"><h2>Source transcript</h2><p className="source-transcript">{active.transcript}</p></div></div></div><div className="approval-bar"><label className="checkbox"><input type="checkbox" checked={explanationChecked} onChange={event => setExplanationChecked(event.target.checked)}/><span>I reviewed the patient wording, diagnosis, and medicine instructions.</span></label><button className="button primary" disabled={!explanationChecked || !active.explanation.trim()} onClick={publish}><Check size={17}/> Approve & publish</button></div></section>}

      {(view === 'doctor-session' || view === 'patient-session') && active && <section><div className="page-heading"><div><div className="eyebrow">PUBLISHED CONSULTATION</div><h1>{patients.find(patient => patient.id === active.patientId)?.name}</h1><p>{dateLabel(active.createdAt)} · {doctors.find(doctor => doctor.id === active.doctorId)?.name}</p></div><button className="button subtle" onClick={() => setView(view === 'doctor-session' ? 'doctor-dashboard' : 'patient-dashboard')}><ArrowLeft size={16}/> All sessions</button></div><div className="review-grid"><div className="panel"><div className="panel-title"><FileText size={17}/><h2>Final report</h2></div><ReportReadOnly report={active.report} patientId={active.patientId}/></div><div className="panel"><div className="panel-title"><Users size={17}/><h2>Simple summary · {active.explanationLanguage === 'hi' ? 'Hindi' : active.explanationLanguage === 'te' ? 'Telugu' : 'English'}</h2></div><p className="final-explanation">{active.explanation}</p><button className="button subtle" onClick={copyExplanation}><Clipboard size={15}/> Copy approved summary</button></div></div>{view === 'doctor-session' && <div className="panel spaced"><h2>Source transcript</h2><p className="source-transcript">{active.transcript}</p></div>}</section>}
    </main><footer className="footer"><span>VOICE SCRIBE · CLINICAL DEMO</span><span>Fictional profiles · Browser storage on this device</span></footer></div>;
}

function PatientCard({ patientId }: { patientId: string }) {
  const patient = patients.find(item => item.id === patientId)!;
  return <div className="patient-card"><span className="avatar">{patient.name[0]}</span><div><strong>{patient.name}</strong><small>{patient.age} years · {patient.gender} · Demo patient</small></div></div>;
}

function WorkflowSteps({ current }: { current: number }) {
  return <div className="steps">{['Transcript', 'Report review', 'Patient summary'].map((label, index) => <div className={index === current ? 'step current' : index < current ? 'step done' : 'step'} key={label}><span>{index < current ? <Check size={13}/> : index + 1}</span>{label}</div>)}</div>;
}

function ReportReadOnly({ report, patientId }: { report: Report; patientId: string }) {
  const patient = patients.find(item => item.id === patientId)!;
  return <div className="report-readonly">
    <div><span>Patient</span><strong>{patient.name} · {patient.age} years · {patient.gender}</strong></div>
    {fields.map(([key, label]) => <div key={key}><span>{label}</span><strong>{report[key] || 'Not stated'}</strong></div>)}
    <h3>Prescription</h3>
    {report.medications.length ? report.medications.map(medicine => <div key={medicine.id}>
      <span>{medicine.name || 'Medicine not stated'}</span>
      <strong>Morning: {medicine.dose.morning || 'Not stated'} · Afternoon: {medicine.dose.afternoon || 'Not stated'} · Night: {medicine.dose.night || 'Not stated'} · Duration: {medicine.duration || 'Not stated'}</strong>
    </div>) : <p>No medicines recorded.</p>}
  </div>;
}
