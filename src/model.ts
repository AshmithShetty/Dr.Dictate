export type Language = 'en' | 'hi' | 'te';
export type SessionStatus = 'transcript' | 'report-draft' | 'report-approved' | 'explanation-draft' | 'published';

export interface Doctor { id: string; name: string; specialty: string }
export interface Patient { id: string; name: string; age: number; gender: string }
export interface DoseSchedule { morning: string; afternoon: string; night: string }
export interface Medication {
  id: string;
  name: string;
  dose: DoseSchedule;
  duration: string;
}
export interface Report {
  symptoms: string;
  diagnosis: string;
  treatmentAdvice: string;
  followUp: string;
  medications: Medication[];
}
export interface ParseIssue { field: string; message: string; source?: string }
export interface ParseResult {
  report: Report;
  evidence: Record<string, string>;
  issues: ParseIssue[];
  unparsed: string[];
}
export interface ConsultationSession {
  id: string;
  doctorId: string;
  patientId: string;
  createdAt: string;
  status: SessionStatus;
  transcript: string;
  report: Report;
  evidence: Record<string, string>;
  issues: ParseIssue[];
  unparsed: string[];
  reportApprovedAt?: string;
  explanationLanguage: Language;
  explanation: string;
  explanationNeedsReview: boolean;
  explanationWarnings?: string[];
  publishedAt?: string;
}

export const doctors: Doctor[] = [
  { id: 'rajesh', name: 'Dr. Rajesh', specialty: 'General Medicine' },
  { id: 'tharun', name: 'Dr. Tharun', specialty: 'General Medicine' },
  { id: 'vikram', name: 'Dr. Vikram', specialty: 'General Medicine' },
];

export const patients: Patient[] = [
  { id: 'ananya', name: 'Ananya Sharma', age: 28, gender: 'Female' },
  { id: 'ramesh', name: 'Ramesh Kumar', age: 45, gender: 'Male' },
  { id: 'priya', name: 'Priya Reddy', age: 34, gender: 'Female' },
  { id: 'arjun', name: 'Arjun Patel', age: 19, gender: 'Male' },
  { id: 'meera', name: 'Meera Iyer', age: 62, gender: 'Female' },
  { id: 'farhan', name: 'Farhan Ali', age: 51, gender: 'Male' },
];

export const emptyReport = (): Report => ({
  symptoms: '', diagnosis: '', treatmentAdvice: '', followUp: '', medications: [],
});

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const newMedication = (): Medication => ({
  id: makeId(), name: '', dose: { morning: '', afternoon: '', night: '' }, duration: '',
});

export function newSession(doctorId: string, patientId: string): ConsultationSession {
  return {
    id: makeId(), doctorId, patientId, createdAt: new Date().toISOString(),
    status: 'transcript', transcript: '', report: emptyReport(), evidence: {}, issues: [],
    unparsed: [], explanationLanguage: 'en', explanation: '', explanationNeedsReview: false,
  };
}
