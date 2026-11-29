import { Language, ParseResult, Report } from './model';

export interface ExplanationDraft { text: string; needsReview: boolean; warnings: string[] }

async function request<T>(path: string, body: object): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 125000);
  try {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Local model request failed (${response.status}).`);
    return data as T;
  } finally { window.clearTimeout(timeout); }
}

export async function draftReportWithModel(transcript: string): Promise<ParseResult> {
  const result = await request<ParseResult>('/api/report', { transcript });
  const report = result?.report;
  if (!report || !['symptoms', 'diagnosis', 'treatmentAdvice', 'followUp'].every(field => typeof report[field as keyof Report] === 'string') ||
      !Array.isArray(report.medications) || !Array.isArray(result.issues) ||
      report.medications.some(medicine => !medicine || typeof medicine.name !== 'string' || typeof medicine.duration !== 'string' ||
        !medicine.dose || typeof medicine.dose.morning !== 'string' || typeof medicine.dose.afternoon !== 'string' || typeof medicine.dose.night !== 'string'))
    throw new Error('Local model returned an invalid report.');
  return result;
}

export async function draftExplanationWithModel(report: Report, language: Language): Promise<ExplanationDraft> {
  const result = await request<ExplanationDraft>('/api/explanation', { report, language });
  if (typeof result.text !== 'string' || !Array.isArray(result.warnings))
    throw new Error('Local model returned an invalid explanation.');
  return result;
}
