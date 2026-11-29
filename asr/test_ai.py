import io
import json
import unittest
from unittest.mock import patch

import ai


def model_report(**fields):
    return {**{field: 'Not stated' for field in ai.FIELDS}, 'medications': [], **fields}


class ModelWorkflowTests(unittest.TestCase):
    def test_llama_server_receives_json_schema(self):
        answer = {'diagnosis': 'viral fever'}
        body = {'choices': [{'message': {'content': json.dumps(answer)}}]}
        with patch.object(ai, 'urlopen', return_value=io.BytesIO(json.dumps(body).encode())) as send:
            result = ai.ask_model('Fill the form', 'fever', ai.REPORT_SCHEMA)
        payload = json.loads(send.call_args.args[0].data)
        self.assertEqual(result, answer)
        self.assertEqual(payload['response_format']['type'], 'json_schema')
        self.assertEqual(payload['response_format']['schema'], ai.REPORT_SCHEMA)

    def test_model_fills_new_form_and_preserves_each_dose_count(self):
        transcript = ('The patient has fever. Give paracetamol 650 mg once in the morning, '
                      'once in the afternoon, and twice in the evening. Eat citrus fruits. '
                      'Come back in seven days if the fever continues.')
        medicine = {'name': 'paracetamol 650 mg',
                    'dose': {'morning': '1', 'afternoon': '1', 'night': '2'},
                    'duration': 'Not stated'}
        response = model_report(
            symptoms='fever', treatmentAdvice='Paracetamol prescribed; eat citrus fruits',
            followUp='Return in seven days if fever continues', medications=[medicine],
        )
        with patch.object(ai, 'ask_model', return_value=response) as ask:
            result = ai.draft_report(transcript)
        self.assertEqual(result['report']['treatmentAdvice'], response['treatmentAdvice'])
        self.assertEqual(result['report']['followUp'], response['followUp'])
        self.assertEqual(result['report']['medications'][0]['dose'], medicine['dose'])
        self.assertEqual(result['report']['medications'][0]['id'], 'ai-med-0')
        self.assertNotIn('symptomDuration', result['report'])
        self.assertIn(transcript, ask.call_args.args[1])
        self.assertIn('"treatmentAdvice"', ask.call_args.args[1])
        self.assertIn('dose.morning', ask.call_args.args[0])

    def test_missing_dose_slots_become_not_stated(self):
        response = model_report(diagnosis='Not specified', medications=[{
            'name': 'paracetamol',
            'dose': {'morning': '1', 'afternoon': '', 'night': 'Not specified'},
            'duration': '',
        }])
        with patch.object(ai, 'ask_model', return_value=response):
            report = ai.draft_report('Paracetamol in the morning.')['report']
        self.assertEqual(report['diagnosis'], 'Not stated')
        self.assertEqual(report['medications'][0]['dose'],
                         {'morning': '1', 'afternoon': 'Not stated', 'night': 'Not stated'})
        self.assertEqual(report['medications'][0]['duration'], 'Not stated')

    def test_old_medicine_shape_is_rejected(self):
        response = model_report(medications=[{
            'name': 'paracetamol', 'dose': '500 mg', 'duration': '3 days',
        }])
        with patch.object(ai, 'ask_model', return_value=response):
            with self.assertRaisesRegex(ValueError, 'morning, afternoon, or night dose'):
                ai.draft_report('Paracetamol 500 mg for three days.')

    def test_model_writes_patient_summary_from_new_form(self):
        report = model_report(
            symptoms='fever', diagnosis='Not stated',
            treatmentAdvice='Eat citrus fruits', followUp='Return in seven days if fever persists',
            medications=[{'name': 'paracetamol 650 mg',
                          'dose': {'morning': '1', 'afternoon': 'Not stated', 'night': '2'},
                          'duration': 'Not stated'}],
        )
        paragraph = ('The report does not name a diagnosis. Eat citrus fruits. '
                     'Take paracetamol 650 mg once in the morning and twice at night. '
                     'Return in seven days if the fever persists.')
        with patch.object(ai, 'ask_model', return_value={'summary': paragraph}) as ask:
            result = ai.draft_explanation(report, 'en')
        self.assertEqual(result['text'], paragraph)
        self.assertIn('"night": "2"', ask.call_args.args[1])
        self.assertTrue(result['needsReview'])


if __name__ == '__main__':
    unittest.main()
