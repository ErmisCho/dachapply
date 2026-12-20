"""TASK-417: the saved models for CVs/letters and for fit analysis, default GPT-6.2-Sol."""
from unittest.mock import patch

import pytest

from jobradar.models import UserProfile
from jobradar.services import application_prep, cv_generator, cv_tasks, job_evaluator
from jobradar.services.cv_generator import cv_default_choice
from jobradar.tests.test_application_prep import _job, _move, _one_german_letter, client, generator, owner, workspace  # noqa: F401 -- fixtures
from jobradar.tests.test_application_prep_queue import tasks, timers  # noqa: F401 -- fixtures
from jobradar.tests.test_auto_pipeline import _add, model  # noqa: F401 -- fixtures
from jobradar.tests.test_link_only_prep import fetch  # noqa: F401 -- fixtures

SOL = {'provider': 'openai', 'key': 'gpt-6.2-sol', 'label': 'GPT-6.2-Sol', 'efforts': ['medium', 'high', 'xhigh'], 'default_effort': 'medium'}
QWEN = {'provider': 'lmstudio', 'key': 'qwen/qwen4-35b-a3b', 'label': 'qwen4', 'efforts': [], 'default_effort': ''}
OPTIONS = [{**SOL, 'key': 'gpt-6.1-sol'}, SOL, QWEN]


def _save(user, kind, provider, model, effort=''):
    UserProfile.objects.update_or_create(user=user, defaults={f'{kind}_provider': provider, f'{kind}_model': model, f'{kind}_effort': effort})


def test_without_a_saved_model_the_default_is_gpt_6_2_sol_at_high():
    assert cv_default_choice(OPTIONS) == (SOL, 'high')


def test_a_saved_model_and_effort_win_and_a_gone_one_falls_back_to_the_default():
    assert cv_default_choice(OPTIONS, ('lmstudio', 'qwen/qwen4-35b-a3b', '')) == (QWEN, '')
    assert cv_default_choice(OPTIONS, ('openai', 'gpt-6.2-sol', 'xhigh')) == (SOL, 'xhigh')
    assert cv_default_choice(OPTIONS, ('lmstudio', 'unloaded-model', '')) == (SOL, 'high')


def test_saved_documents_model_runs_the_automatic_cvs_and_letters(client, owner, generator, django_capture_on_commit_callbacks):
    _one_german_letter(owner)
    _save(owner, 'document', 'anthropic', 'sonnet', 'medium')
    _move(client, _job(owner), 'to_apply', django_capture_on_commit_callbacks)
    assert generator['calls'] and {(c['provider'], c['model'], c['effort']) for c in generator['calls']} == {('anthropic', 'sonnet', 'medium')}


@pytest.mark.parametrize('saved,expected', [('low', 'low'), ('', 'medium')])  # '': the switch saves no effort, so TASK-394's medium applies
def test_saved_analysis_model_runs_the_fit_analysis(saved, expected, owner, client, tasks, fetch, model, monkeypatch, django_capture_on_commit_callbacks):
    monkeypatch.setattr(application_prep, 'available_model_options', lambda: [{**SOL, 'efforts': ['low', 'medium', 'high']}])
    _save(owner, 'analysis', 'openai', 'gpt-6.2-sol', saved)
    used = []
    inner = job_evaluator.evaluate_jobs
    monkeypatch.setattr(job_evaluator, 'evaluate_jobs', lambda ids, user, *args, **kw: used.append(args[:3]) or inner(ids, user, *args, **kw))
    model['answers'] = ['skip']
    _add(client, django_capture_on_commit_callbacks)
    assert used == [('openai', 'gpt-6.2-sol', expected)]


def test_a_manual_generation_saves_its_model_as_the_documents_default(client, owner, monkeypatch):
    job = _job(owner)
    monkeypatch.setattr('jobradar.views.start_cv_task', lambda *a, **k: 'task-1')
    monkeypatch.setattr('jobradar.views._started_cv_task', lambda task_id, user_id: {'task_id': task_id})
    monkeypatch.setattr('jobradar.views.validate_model_capability', lambda *a, **k: None)
    monkeypatch.setattr('jobradar.views.load_candidate_evidence', lambda *a, **k: 'evidence')
    response = client.post(f'/api/jobs/{job.id}/cv-generation/run/', {'provider': 'lmstudio', 'model': 'qwen/qwen4-35b-a3b', 'effort': '',
                                                                 'cv_template': 'en', 'create_letter': False}, format='json')
    assert response.status_code == 202, response.content
    profile = UserProfile.objects.get(user=owner)
    assert (profile.document_provider, profile.document_model) == ('lmstudio', 'qwen/qwen4-35b-a3b')


def test_the_models_endpoint_says_what_each_switch_resolves_to(client, owner):
    _save(owner, 'document', 'lmstudio', 'qwen/qwen4-35b-a3b')
    with patch('jobradar.views_application_prep.available_model_options', return_value=OPTIONS):
        data = client.get('/api/jobs/application-prep/models/').json()
    assert data['document']['model'] == 'qwen/qwen4-35b-a3b' and data['document']['saved'] == 'lmstudio|qwen/qwen4-35b-a3b'
    assert (data['analysis']['model'], data['analysis']['effort'], data['analysis']['saved']) == ('gpt-6.2-sol', 'high', '')
    assert len(data['models']) == 3 and data['default']['model'] == 'gpt-6.2-sol'


def test_a_failure_names_the_model_that_failed():
    exc = cv_generator._provider_failure('Engine protocol predict request returned 400', provider='lmstudio', model='qwen/qwen4-35b-a3b')
    assert exc.summary == 'LM Studio qwen/qwen4-35b-a3b could not complete the request.'


def _row(owner, kind):
    return next(item for item in application_prep.queue_state(owner)['items'] if item['status'] == kind)


def test_a_failed_document_row_keeps_the_model_its_own_attempt_ran_on(client, owner, generator, django_capture_on_commit_callbacks):
    _one_german_letter(owner)
    _save(owner, 'document', 'anthropic', 'sonnet', 'medium')
    generator['fail'] = {'cv-de', 'cv-en'}
    job = _job(owner)
    _move(client, job, 'to_apply', django_capture_on_commit_callbacks)
    # Codex review: the job's model changing later (another document prepared with B) must not relabel the failed CV
    application_prep._save(job, owner.pk, lambda prep: prep.update(model={'provider': 'openai', 'model': 'gpt-6.1', 'effort': '', 'speed': ''}))
    assert _row(owner, 'failed')['model'] == 'anthropic|sonnet'


def test_a_failed_document_row_names_the_model_that_actually_failed(client, owner, generator, monkeypatch, django_capture_on_commit_callbacks):
    def generate(*_args, **_kwargs):
        failed = cv_generator.RecoverableGenerationError('Claude failed.')
        failed.ran = 'anthropic|opus'  # what run_structured_model sets when TASK-416's switched-to provider fails
        raise failed
    monkeypatch.setattr(cv_tasks, 'generate_cv_package', generate)
    _save(owner, 'document', 'openai', 'gpt-6.1')
    _move(client, _job(owner), 'to_apply', django_capture_on_commit_callbacks)
    assert _row(owner, 'failed')['model'] == 'anthropic|opus'


def test_a_failed_fit_analysis_records_the_model_that_ran_and_its_blocked_row_carries_it(owner, client, tasks, fetch, model, monkeypatch, django_capture_on_commit_callbacks):
    monkeypatch.setattr(application_prep, 'available_model_options', lambda: [SOL])
    model['answers'] = [RuntimeError('boom')]
    job = _add(client, django_capture_on_commit_callbacks)
    assert application_prep._state(job, owner)['pipeline']['model'] == 'openai|gpt-6.2-sol'
    assert _row(owner, 'blocked')['model'] == 'openai|gpt-6.2-sol'


def test_a_failed_requirements_analysis_row_names_the_model_that_ran(client, owner, generator, monkeypatch, django_capture_on_commit_callbacks):
    from jobradar.tests.test_application_prep import _model as _requirements_model
    calls = _requirements_model(monkeypatch, cv_generator.RecoverableGenerationError('Quota exceeded.'))
    _move(client, _job(owner, requirements={}), 'to_apply', django_capture_on_commit_callbacks)
    (_, provider, model, _), = calls
    assert _row(owner, 'blocked')['model'] == f'{provider}|{model}'


def test_a_fit_analysis_that_fails_while_fetching_names_no_model(owner, client, tasks, fetch, model, monkeypatch, django_capture_on_commit_callbacks):
    monkeypatch.setattr(application_prep, 'available_model_options', lambda: [SOL])
    monkeypatch.setattr(application_prep, 'fetch_missing_sources', lambda jobs, **kw: (_ for _ in ()).throw(RuntimeError('site down')))
    job = _add(client, django_capture_on_commit_callbacks)  # Codex review: no model was called, so none is named
    assert application_prep._state(job, owner)['pipeline']['model'] == ''


def test_a_requirements_analysis_switched_by_a_usage_limit_names_the_model_that_failed(client, owner, generator, monkeypatch, django_capture_on_commit_callbacks):
    from jobradar.tests.test_application_prep import _model as _requirements_model
    failed = cv_generator.RecoverableGenerationError('Claude failed.')
    failed.ran = 'anthropic|opus'  # what run_structured_model sets when TASK-416's switched-to provider fails
    _requirements_model(monkeypatch, failed)
    _move(client, _job(owner, requirements={}), 'to_apply', django_capture_on_commit_callbacks)
    assert _row(owner, 'blocked')['model'] == 'anthropic|opus'
