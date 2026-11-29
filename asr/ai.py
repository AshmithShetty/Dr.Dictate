import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import URLError
from urllib.request import Request, urlopen

LLM_URL = os.environ.get('LLM_URL', 'http://localhost:8080')
MODEL = 'qwen3-0.6b'
FIELDS = ('symptoms', 'diagnosis', 'treatmentAdvice', 'followUp')
MEDICINE_FIELDS = ('name', 'dose', 'duration')
DOSE_FIELDS = ('morning', 'afternoon', 'night')
NOT_STATED = 'Not stated'
STRING = {'type': 'string'}
DOSE_SCHEMA = {
    'type': 'object',
    'properties': {field: STRING for field in DOSE_FIELDS},
    'required': list(DOSE_FIELDS),
}
REPORT_SCHEMA = {
    'type': 'object',
    'properties': {
        **{field: STRING for field in FIELDS},
        'medications': {
            'type': 'array',
            'items': {
                'type': 'object',
                'properties': {'name': STRING, 'dose': DOSE_SCHEMA, 'duration': STRING},
                'required': list(MEDICINE_FIELDS),
            },
        },
    },
    'required': [*FIELDS, 'medications'],
}
EXPLANATION_SCHEMA = {
    'type': 'object',
    'properties': {'summary': STRING},
    'required': ['summary'],
}
EMPTY_FORM = {**{field: NOT_STATED for field in FIELDS}, 'medications': []}


def stated_or_default(value):
    cleaned = value.strip()
    missing_words = ('', 'not stated', 'not specified', 'not mentioned', 'not provided',
                     'unspecified', 'unknown', 'n/a')
    return NOT_STATED if cleaned.casefold() in missing_words else cleaned


def ask_model(system, user, schema):
    payload = {
        'model': MODEL,
        'stream': False,
        'temperature': 0,
        'max_tokens': 800,
        'response_format': {'type': 'json_schema', 'schema': schema},
        'chat_template_kwargs': {'enable_thinking': False},
        'reasoning_effort': 'none',
        'messages': [
            {'role': 'system', 'content': system},
            {'role': 'user', 'content': user},
        ],
    }
    request = Request(
        f'{LLM_URL}/v1/chat/completions',
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
    )
    with urlopen(request, timeout=120) as response:
        data = json.load(response)
    return json.loads(data['choices'][0]['message']['content'])


def draft_report(transcript):
    if not isinstance(transcript, str) or not transcript.strip() or len(transcript) > 20000:
        raise ValueError('Enter a transcript of at most 20,000 characters.')

    result = ask_model(
        'Read the COMPLETE doctor transcript before filling the clinical report. '
        'Use only facts explicitly stated in that transcript. Rephrase supported facts concisely, '
        'but preserve uncertainty and do not fill gaps with medical knowledge or likely guesses. '
        'Symptoms describe current complaints; include a symptom duration only when the transcript '
        'states how long those symptoms have already been present. '
        'Diagnosis is only a condition the doctor states; preserve tentative wording if the doctor is uncertain. '
        'treatmentAdvice contains only care instructions the doctor states. '
        'followUp contains only the stated return time and any condition for returning. '
        'Create a medication row only when the transcript explicitly prescribes a medicine or gives '
        'a clear instruction to take one. If the spoken medicine name is unclear or garbled, set name '
        'to "Not stated"; never guess a known medicine from its sound, symptoms, strength, or intended use. '
        'Include a medicine strength and unit in name only when both are explicitly stated. '
        'Each dose.morning, dose.afternoon, and dose.night value is the explicitly stated number of doses '
        'at that time, written as a digit string. Put a stated evening dose in the night slot. '
        'Use zero only when the doctor explicitly says there is no dose at that time. '
        'A medicine duration must be explicitly linked to taking that medicine; a follow-up time '
        'is never a medicine duration or symptom duration. '
        'For every missing or ambiguous report field or medicine detail, write exactly "Not stated". '
        'Use an empty medications array when no medicine is prescribed. '
        'Do not invent, silently correct, or substitute clinical details. '
        'Return only the completed form as JSON with exactly the supplied field names.',
        'Form to complete:\n'
        + json.dumps(EMPTY_FORM, ensure_ascii=False)
        + '\n\nComplete doctor transcript:\n'
        + transcript,
        REPORT_SCHEMA,
    )
    if not isinstance(result, dict):
        raise ValueError('Model returned an invalid report.')

    report = {}
    for field in FIELDS:
        value = result.get(field)
        if not isinstance(value, str):
            raise ValueError(f'Model returned an invalid {field} field.')
        report[field] = stated_or_default(value)

    medicines = result.get('medications')
    if not isinstance(medicines, list) or len(medicines) > 20:
        raise ValueError('Model returned an invalid prescription list.')
    report['medications'] = []
    for medicine in medicines:
        if not isinstance(medicine, dict):
            raise ValueError('Model returned an invalid medicine row.')
        if not isinstance(medicine.get('name'), str) or not isinstance(medicine.get('duration'), str):
            raise ValueError('Model returned an invalid medicine name or duration.')
        dose = medicine.get('dose')
        if not isinstance(dose, dict) or any(not isinstance(dose.get(field), str) for field in DOSE_FIELDS):
            raise ValueError('Model returned an invalid morning, afternoon, or night dose.')
        row = {
            'name': stated_or_default(medicine['name']),
            'dose': {field: stated_or_default(dose[field]) for field in DOSE_FIELDS},
            'duration': stated_or_default(medicine['duration']),
        }
        if (row['name'] == NOT_STATED and row['duration'] == NOT_STATED
                and all(value == NOT_STATED for value in row['dose'].values())):
            continue
        row['id'] = f'ai-med-{len(report["medications"])}'
        report['medications'].append(row)

    return {
        'report': report,
        'evidence': {},
        'issues': [{'field': 'AI draft', 'message': 'Compare every field and medicine instruction with the transcript before approval.'}],
        'unparsed': [],
    }


def draft_explanation(report, language):
    if language not in ('en', 'hi', 'te') or not isinstance(report, dict):
        raise ValueError('Invalid report or summary language.')
    language_name = {'en': 'English', 'hi': 'Hindi', 'te': 'Telugu'}[language]
    result = ask_model(
        f'Read the entire doctor-approved report and write one short, natural patient summary in {language_name}. '
        'Explain the recorded diagnosis and symptoms in everyday language. Include approved treatment and advice, '
        'follow-up conditions, and every prescribed medicine with its approved morning, afternoon, and night '
        'dose counts and duration when those details are stated. A dose count of "0" means no dose at that time. '
        'Do not add missing medicine details or turn "Not stated" into zero. '
        'Treat "Not stated" as missing information: omit that detail from the patient paragraph. '
        'If diagnosis is "Not stated", say no diagnosis was recorded; do not invent one. '
        'Write a single paragraph without headings, field labels, bullets, or JSON inside the summary. '
        'Rephrase clinical wording but preserve exact medicine names, amounts, times, and conditions. '
        'Do not invent clinical facts or instructions. Return only JSON with a summary string.',
        'Approved report:\n' + json.dumps(report, ensure_ascii=False),
        EXPLANATION_SCHEMA,
    )
    if not isinstance(result, dict) or not isinstance(result.get('summary'), str):
        raise ValueError('Model returned an invalid patient summary.')
    summary = ' '.join(result['summary'].split()).strip()
    if not summary:
        raise ValueError('Model returned an empty patient summary.')
    return {
        'text': summary,
        'warnings': ['Review the AI-written summary and medicine instructions before publication.'],
        'needsReview': True,
    }


class ApiHandler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != '/api/health':
            return self.send_json(404, {'error': 'Not found'})
        try:
            with urlopen(f'{LLM_URL}/health', timeout=3) as response:
                ready = response.status == 200
            self.send_json(200, {'ready': ready, 'model': MODEL})
        except (URLError, TimeoutError):
            self.send_json(200, {'ready': False, 'model': MODEL})

    def do_POST(self):
        if self.path not in ('/api/report', '/api/explanation'):
            return self.send_json(404, {'error': 'Not found'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length < 1 or length > 100000:
                raise ValueError('Request is empty or too large.')
            data = json.loads(self.rfile.read(length))
            result = (draft_report(data.get('transcript')) if self.path == '/api/report'
                      else draft_explanation(data.get('report'), data.get('language')))
            self.send_json(200, result)
        except ValueError as error:
            self.send_json(400, {'error': str(error)})
        except Exception as error:
            self.send_json(503, {'error': f'Local report model unavailable: {error}'})


def serve_api():
    server = ThreadingHTTPServer(('0.0.0.0', 8766), ApiHandler)
    print('Local report API listening on port 8766', flush=True)
    server.serve_forever()
