import { ConsultationSession, DoseSchedule, doctors, newSession, patients, Report } from './model';

const key = 'voice-scribe-sessions-v2';

function sampleMedication(id: string, name: string, morning: string, afternoon: string, night: string, duration: string) {
  return { id, name, dose: { morning, afternoon, night }, duration };
}

function sampleSession(doctorId: string, patientId: string, date: string, transcript: string, report: Report, summary: string): ConsultationSession {
  const session = newSession(doctorId, patientId);
  return { ...session, id: `sample-${patientId}-${date}`, createdAt: `${date}T10:30:00.000Z`,
    status: 'published', transcript, report, reportApprovedAt: `${date}T10:40:00.000Z`,
    explanationLanguage: 'en', explanation: summary, explanationNeedsReview: false,
    publishedAt: `${date}T10:45:00.000Z` };
}

function sampleSessions(): ConsultationSession[] {
  return [
    sampleSession('rajesh', 'ananya', '2026-11-05',
      'Ananya has a runny nose, sneezing and a mild cough for two days. This is a common cold. Rest, drink fluids and use saline nasal spray, one dose in the morning and one at night for five days. Return if fever develops or the cough worsens.',
      { symptoms: 'Runny nose, sneezing and mild cough for 2 days', diagnosis: 'Common cold', treatmentAdvice: 'Rest and drink plenty of fluids', followUp: 'Return if fever develops or the cough worsens', medications: [sampleMedication('sample-ananya-1-med', 'Saline nasal spray', '1', '0', '1', '5 days')] },
      'You have a common cold, which explains the runny nose, sneezing and mild cough. Rest and drink plenty of fluids. Use one dose of saline nasal spray in the morning and one at night for five days. Return if you develop a fever or your cough worsens.'),
    sampleSession('tharun', 'ananya', '2026-11-20',
      'Ananya reports a tight headache after long screen use for one day, without vomiting. This is a tension headache. Take regular screen breaks, drink water and use paracetamol 500 mg, one tablet in the morning and one at night for two days. Return if the headache persists beyond two days or becomes severe.',
      { symptoms: 'Tight headache after screen use for 1 day; no vomiting', diagnosis: 'Tension headache', treatmentAdvice: 'Take regular screen breaks and drink water', followUp: 'Return if headache lasts beyond 2 days or becomes severe', medications: [sampleMedication('sample-ananya-2-med', 'Paracetamol 500 mg tablet', '1', '0', '1', '2 days')] },
      'Your headache appears to be a tension headache after screen use. Take regular screen breaks and drink water. Take one paracetamol 500 mg tablet in the morning and one at night for two days. Return if the headache lasts longer than two days or becomes severe.'),

    sampleSession('vikram', 'ramesh', '2026-11-07',
      'Ramesh has burning in the upper abdomen after meals for three days. Diagnosis is acid reflux. Eat smaller meals and avoid lying down just after eating. Take one antacid chewable tablet in the morning and one at night for five days. Return if pain persists or swallowing becomes difficult.',
      { symptoms: 'Burning upper-abdominal discomfort after meals for 3 days', diagnosis: 'Acid reflux', treatmentAdvice: 'Eat smaller meals and avoid lying down immediately after eating', followUp: 'Return if pain persists or swallowing becomes difficult', medications: [sampleMedication('sample-ramesh-1-med', 'Antacid chewable tablet', '1', '0', '1', '5 days')] },
      'Your symptoms fit acid reflux, which can cause burning after meals. Eat smaller meals and stay upright after eating. Chew one antacid tablet in the morning and one at night for five days. Return if the pain continues or you have trouble swallowing.'),
    sampleSession('rajesh', 'ramesh', '2026-11-22',
      'Ramesh reports sneezing and an itchy nose every morning for a week. Diagnosis is allergic rhinitis. Reduce dust exposure and clean bedding regularly. Take cetirizine 10 mg, one tablet at night and none in the morning or afternoon, for five days. Review in one week if symptoms continue.',
      { symptoms: 'Morning sneezing and itchy nose for 1 week', diagnosis: 'Allergic rhinitis', treatmentAdvice: 'Reduce dust exposure and clean bedding regularly', followUp: 'Review in 1 week if symptoms continue', medications: [sampleMedication('sample-ramesh-2-med', 'Cetirizine 10 mg tablet', '0', '0', '1', '5 days')] },
      'You have a nose allergy that may be triggered by dust. Reduce dust exposure and clean your bedding regularly. Take one cetirizine 10 mg tablet at night for five days. Return in a week if the sneezing and itching continue.'),

    sampleSession('tharun', 'priya', '2026-11-08',
      'Priya has a sore throat and low fever for two days. Diagnosis is a viral sore throat. Drink warm fluids and gargle with warm salt water. Take paracetamol 500 mg, one tablet in the morning and one at night for two days. Return if fever continues for more than three days or swallowing becomes difficult.',
      { symptoms: 'Sore throat and low fever for 2 days', diagnosis: 'Viral sore throat', treatmentAdvice: 'Drink warm fluids and gargle with warm salt water', followUp: 'Return if fever lasts over 3 days or swallowing becomes difficult', medications: [sampleMedication('sample-priya-1-med', 'Paracetamol 500 mg tablet', '1', '0', '1', '2 days')] },
      'Your sore throat appears to be caused by a virus. Drink warm fluids and gargle with warm salt water. Take one paracetamol 500 mg tablet in the morning and one at night for two days. Return if the fever lasts more than three days or swallowing becomes difficult.'),
    sampleSession('vikram', 'priya', '2026-11-23',
      'Priya reports itchy eyes and frequent sneezing after cleaning the house for three days. Diagnosis is allergic rhinitis. Avoid dust while cleaning and wash the face after exposure. Take cetirizine 10 mg, one tablet at night for five days, with no morning or afternoon dose. Return in one week if symptoms remain.',
      { symptoms: 'Itchy eyes and sneezing after dust exposure for 3 days', diagnosis: 'Allergic rhinitis', treatmentAdvice: 'Avoid dust while cleaning and wash the face after exposure', followUp: 'Return in 1 week if symptoms remain', medications: [sampleMedication('sample-priya-2-med', 'Cetirizine 10 mg tablet', '0', '0', '1', '5 days')] },
      'Your sneezing and itchy eyes appear to be a dust-related allergy. Limit dust exposure and wash your face after cleaning. Take one cetirizine 10 mg tablet at night for five days. Return in a week if the symptoms do not settle.'),

    sampleSession('rajesh', 'arjun', '2026-11-09',
      'Arjun twisted his right ankle yesterday and has mild swelling and pain when walking. Diagnosis is a mild ankle sprain. Rest the ankle, apply a cold pack for short periods and keep it raised. Take paracetamol 500 mg, one tablet in the morning and one at night for two days. Return if he cannot bear weight or swelling increases.',
      { symptoms: 'Right ankle pain and mild swelling after a twist 1 day ago', diagnosis: 'Mild ankle sprain', treatmentAdvice: 'Rest the ankle, apply a cold pack briefly and keep it raised', followUp: 'Return if unable to bear weight or if swelling increases', medications: [sampleMedication('sample-arjun-1-med', 'Paracetamol 500 mg tablet', '1', '0', '1', '2 days')] },
      'You have a mild sprain of your right ankle. Rest it, use a cold pack for short periods and keep it raised. Take one paracetamol 500 mg tablet in the morning and one at night for two days. Return if you cannot put weight on the foot or the swelling increases.'),
    sampleSession('tharun', 'arjun', '2026-11-24',
      'Arjun has upper-abdominal discomfort and nausea after spicy meals for two days. Diagnosis is gastritis. Eat simple meals and avoid spicy food for several days. Chew one antacid tablet in the morning and one at night for three days. Return if pain worsens or vomiting begins.',
      { symptoms: 'Upper-abdominal discomfort and nausea after spicy meals for 2 days', diagnosis: 'Gastritis', treatmentAdvice: 'Eat simple meals and avoid spicy food for several days', followUp: 'Return if pain worsens or vomiting begins', medications: [sampleMedication('sample-arjun-2-med', 'Antacid chewable tablet', '1', '0', '1', '3 days')] },
      'Your stomach discomfort appears to be gastritis. Eat simple meals and avoid spicy food for several days. Chew one antacid tablet in the morning and one at night for three days. Return if the pain gets worse or you start vomiting.'),

    sampleSession('vikram', 'meera', '2026-11-10',
      'Meera reports hard stools and straining for four days. Diagnosis is constipation. Increase water intake, add fibre to meals and walk gently each day. Take one ispaghula husk sachet at night and none in the morning or afternoon for five days, mixed with water as directed. Return if abdominal pain develops or constipation continues.',
      { symptoms: 'Hard stools and straining for 4 days', diagnosis: 'Constipation', treatmentAdvice: 'Drink more water, add fibre to meals and walk gently each day', followUp: 'Return if abdominal pain develops or constipation continues', medications: [sampleMedication('sample-meera-1-med', 'Ispaghula husk sachet', '0', '0', '1', '5 days')] },
      'You have constipation. Drink more water, eat more fibre and take a gentle walk each day. Mix one ispaghula husk sachet with water as directed and take it at night for five days. Return if you develop abdominal pain or the constipation continues.'),
    sampleSession('rajesh', 'meera', '2026-11-25',
      'Meera has aching in both knees when walking for two weeks, without a recent injury. Diagnosis is knee osteoarthritis. Use gentle knee exercises and avoid prolonged standing. Take paracetamol 500 mg, one tablet in the morning and one at night for three days. Review in one week if pain limits walking.',
      { symptoms: 'Aching in both knees while walking for 2 weeks; no recent injury', diagnosis: 'Knee osteoarthritis', treatmentAdvice: 'Do gentle knee exercises and avoid prolonged standing', followUp: 'Review in 1 week if pain limits walking', medications: [sampleMedication('sample-meera-2-med', 'Paracetamol 500 mg tablet', '1', '0', '1', '3 days')] },
      'Your knee pain is consistent with osteoarthritis, which can make walking uncomfortable. Try gentle knee exercises and avoid standing for long periods. Take one paracetamol 500 mg tablet in the morning and one at night for three days. Return in a week if pain is limiting your walking.'),

    sampleSession('tharun', 'farhan', '2026-11-11',
      'Farhan has fever, body aches and tiredness for two days. Diagnosis is a viral fever. Rest and drink fluids regularly. Take paracetamol 500 mg, one tablet in the morning and one at night for two days. Return if fever persists for more than three days or breathing becomes difficult.',
      { symptoms: 'Fever, body aches and tiredness for 2 days', diagnosis: 'Viral fever', treatmentAdvice: 'Rest and drink fluids regularly', followUp: 'Return if fever lasts over 3 days or breathing becomes difficult', medications: [sampleMedication('sample-farhan-1-med', 'Paracetamol 500 mg tablet', '1', '0', '1', '2 days')] },
      'You have a viral fever with body aches and tiredness. Rest and drink fluids regularly. Take one paracetamol 500 mg tablet in the morning and one at night for two days. Return if the fever lasts more than three days or you have trouble breathing.'),
    sampleSession('vikram', 'farhan', '2026-11-21',
      'Farhan reports a dry cough and a scratchy throat for three days, with no fever. Diagnosis is an uncomplicated upper respiratory infection. Drink warm fluids and avoid smoke. Take one throat lozenge in the morning, one in the afternoon and one at night for three days. Return if fever develops or breathing becomes difficult.',
      { symptoms: 'Dry cough and scratchy throat for 3 days; no fever', diagnosis: 'Uncomplicated upper respiratory infection', treatmentAdvice: 'Drink warm fluids and avoid smoke', followUp: 'Return if fever develops or breathing becomes difficult', medications: [sampleMedication('sample-farhan-2-med', 'Throat lozenge', '1', '1', '1', '3 days')] },
      'Your dry cough and scratchy throat appear to be from a mild upper respiratory infection. Drink warm fluids and avoid smoke. Take one throat lozenge in the morning, afternoon and at night for three days. Return if you develop a fever or have trouble breathing.'),
  ];
}

const stated = (value: unknown): string => typeof value === 'string' && value.trim() ? value.trim() : 'Not stated';

function migrateSession(session: ConsultationSession): ConsultationSession {
  const old = session.report as Report & { symptomDuration?: string; treatment?: string; advice?: string };
  const symptomDuration = old.symptomDuration?.trim();
  const symptoms = stated(old.symptoms);
  const combinedAdvice = old.treatmentAdvice || [old.treatment, old.advice].filter(value => value && value.trim()).join('; ');
  let hasOldMedicine = false;
  const medications = old.medications.map(medicine => {
    const previous = medicine as unknown as { id?: string; name?: string; dose?: DoseSchedule | string; duration?: string; frequency?: string };
    const oldDose = typeof previous.dose === 'string' ? previous.dose.trim() : '';
    if (typeof previous.dose === 'string') hasOldMedicine = true;
    let name = stated(previous.name);
    if (oldDose && !['not stated', 'not specified'].includes(oldDose.toLowerCase()) && !name.toLowerCase().includes(oldDose.toLowerCase())) name += ` ${oldDose}`;
    const schedule = previous.dose && typeof previous.dose === 'object' ? previous.dose : undefined;
    return { id: previous.id || `migrated-${Math.random()}`, name,
      dose: { morning: stated(schedule?.morning), afternoon: stated(schedule?.afternoon), night: stated(schedule?.night) },
      duration: stated(previous.duration) };
  });
  const report: Report = {
    symptoms: symptomDuration && !['not stated', 'not specified'].includes(symptomDuration.toLowerCase()) && symptoms !== 'Not stated'
      ? `${symptoms} for ${symptomDuration.replace(/^for\s+/i, '')}` : symptoms,
    diagnosis: stated(old.diagnosis), treatmentAdvice: stated(combinedAdvice),
    followUp: stated(old.followUp), medications,
  };
  return { ...session, report, issues: hasOldMedicine
    ? [...(session.issues || []), { field: 'Prescription', message: 'Earlier session used a different dose format. Regenerate or check each time-of-day dose against the transcript.' }]
    : session.issues || [] };
}

export function loadSessions(): ConsultationSession[] {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) return sampleSessions();
    const value: unknown = JSON.parse(stored);
    if (!Array.isArray(value)) return sampleSessions();
    const saved = value.filter((item): item is ConsultationSession =>
      item !== null && typeof item === 'object' &&
      typeof item.id === 'string' && typeof item.patientId === 'string' &&
      typeof item.doctorId === 'string' && typeof item.transcript === 'string' &&
      typeof item.status === 'string' && item.report !== null && typeof item.report === 'object' &&
      Array.isArray(item.report.medications) &&
      patients.some(patient => patient.id === item.patientId) &&
      doctors.some(doctor => doctor.id === item.doctorId),
    ).filter(session => !session.id.startsWith('sample-')).map(migrateSession);
    return [...sampleSessions(), ...saved];
  } catch { return sampleSessions(); }
}

export function saveSessions(sessions: ConsultationSession[]): boolean {
  try { localStorage.setItem(key, JSON.stringify(sessions)); return true; }
  catch { return false; }
}
