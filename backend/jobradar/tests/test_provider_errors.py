"""TASK-222: what the owner is shown when a provider run fails.

The failure detail used to be `(stderr or stdout)[-6000:]`. Two real runs on the owner's machine
showed what that costs, and both are reproduced here as fakes:

1. ollama answered `ERROR: ... does not support tools` and the dialog showed a slab of the
   evaluation prompt's own "job matching rules" section instead.
2. CV generation through lmstudio / deepseek-r1-distill-qwen-7b failed with `Engine protocol predict
   request returned 400: request (40654 tokens) exceeds the available context size (32768 tokens)`,
   and Technical details showed the same rules section, cut mid-word -- because the model echoed the
   prompt back AFTER the error line, so the tail window held nothing else.

No provider is launched here: `_run_command` is a stand-in and no subprocess is started.
"""
from unittest.mock import patch

import pytest

from jobradar.services import cv_generator
from jobradar.services.cv_generator import RecoverableGenerationError


# A prompt of this project's real order of magnitude (~42k characters, seven times the detail
# budget), so an echo of it cannot fit in the window and the tail slice has to lose something.
RULES_PROMPT = 'JOB MATCHING RULES:\n' + '\n'.join(
    f'- Rule {n}: weigh ingestion and search reliability, evaluating retrieval quality honestly.' for n in range(500))
LMSTUDIO_CAUSE = ('Engine protocol predict request returned 400: request (40654 tokens) exceeds the '
                  'available context size (32768 tokens)')
OLLAMA_CAUSE = 'ERROR: gemma3:4b does not support tools'


def _failed_run(tmp_path, prompt, stdout='', stderr='', provider='openai'):
    """A CLI that exits non-zero and writes no result file, which is what a failed run leaves behind."""
    def fake_run(command, cancelled=None, **kwargs):
        return type('R', (), {'returncode': 1, 'stdout': stdout, 'stderr': stderr})()

    with patch('jobradar.services.cv_generator.shutil.which', return_value='/usr/bin/codex'), \
         patch('jobradar.services.cv_generator._run_command', side_effect=fake_run), \
         pytest.raises(RecoverableGenerationError) as exc:
        cv_generator.run_structured_model(prompt, {'type': 'object'}, provider, 'deepseek', workdir=tmp_path)
    return exc.value.diagnostics


def test_the_cause_survives_an_echo_that_arrives_after_it(tmp_path):
    """Reproduction 2, the one the old tail slice could not survive: error first, then 42k of echo."""
    detail = _failed_run(tmp_path, RULES_PROMPT, stdout=f'Loading model...\n{LMSTUDIO_CAUSE}\n{RULES_PROMPT}')
    assert LMSTUDIO_CAUSE in detail


def test_the_echoed_prompt_is_not_shown_as_the_models_answer(tmp_path):
    """Reproduction 1: the cause is short and last, and the rules section is what filled the window."""
    detail = _failed_run(tmp_path, RULES_PROMPT, stdout=f'{RULES_PROMPT}\n{OLLAMA_CAUSE}')
    assert OLLAMA_CAUSE in detail
    assert 'Rule 499' not in detail and 'JOB MATCHING RULES' not in detail


def test_removed_echo_is_counted_where_the_owner_can_see_it(tmp_path):
    detail = _failed_run(tmp_path, RULES_PROMPT, stdout=f'Loading model...\n{LMSTUDIO_CAUSE}\n{RULES_PROMPT}')
    assert f'[{len(RULES_PROMPT.splitlines())} line(s) of echoed prompt removed]' in detail


def test_an_output_that_is_nothing_but_the_echo_says_so(tmp_path):
    """Removing all of it would leave an empty dialog, so it is kept and labelled for what it is."""
    detail = _failed_run(tmp_path, RULES_PROMPT, stdout=RULES_PROMPT)
    assert 'is the prompt echoed back, not the model' in detail
    assert 'character(s) omitted' in detail and len(detail) <= 6000


def test_output_over_the_budget_keeps_both_ends_and_counts_what_it_dropped(tmp_path):
    """A cause has no reason to sit at the end, so the head is no longer thrown away unannounced."""
    noise = '\n'.join(f'provider log line {n}: streaming tokens' for n in range(1000))
    detail = _failed_run(tmp_path, 'a short prompt', stdout=f'START: launching runtime\n{noise}\nFINAL: exit status 1')
    assert 'START: launching runtime' in detail and 'FINAL: exit status 1' in detail
    assert 'character(s) omitted' in detail and len(detail) <= 6000


def test_a_cause_on_the_other_stream_is_not_dropped(tmp_path):
    """`stderr or stdout` showed one stream only; a short stderr used to hide everything stdout said."""
    detail = _failed_run(tmp_path, RULES_PROMPT, stderr='exit status 1', stdout=f'{RULES_PROMPT}\n{OLLAMA_CAUSE}')
    assert OLLAMA_CAUSE in detail and 'exit status 1' in detail


def test_the_claude_path_is_treated_the_same_way(tmp_path):
    """The defect is not one provider's: whatever the CLI, the echo is recognised by what we sent it."""
    detail = _failed_run(tmp_path, RULES_PROMPT, stderr=f'{RULES_PROMPT}\nAPI Error: 400 context length exceeded',
                         provider='anthropic')
    assert 'API Error: 400 context length exceeded' in detail and 'Rule 499' not in detail


def test_a_repeated_cause_the_repair_prompt_quotes_is_reported_at_least_once(tmp_path):
    """The known limit of comparing against the prompt, pinned rather than left to be discovered.

    CV generation retries twice and quotes the previous failure into the next prompt, so on attempt 2
    the recurring cause IS a line of the prompt and is filtered with the echo around it. The owner
    still reads it, because the loop joins every attempt and attempt 1's block carries it -- but the
    attempt-2 block does not, and that is what this pins.
    """
    repair_prompt = f'{RULES_PROMPT}\n\nFAILURE TO FIX:\nThe selected model could not complete the request.\n{LMSTUDIO_CAUSE}'
    first = _failed_run(tmp_path, RULES_PROMPT, stdout=f'Loading model...\n{LMSTUDIO_CAUSE}\n{RULES_PROMPT}')
    second = _failed_run(tmp_path, repair_prompt, stdout=f'Loading model...\n{LMSTUDIO_CAUSE}\n{RULES_PROMPT}')
    assert LMSTUDIO_CAUSE in first
    assert LMSTUDIO_CAUSE not in second and 'echoed prompt removed' in second


def test_a_run_that_said_nothing_at_all_still_says_that(tmp_path):
    assert _failed_run(tmp_path, RULES_PROMPT) == 'No model output was returned.'


def test_a_successful_run_is_untouched(tmp_path):
    """Every model path in the project goes through this function; only the failure path changed."""
    def fake_run(command, cancelled=None, **kwargs):
        (tmp_path / 'model-result.json').write_text('{"answer": "ok"}', encoding='utf-8')
        return type('R', (), {'returncode': 0, 'stdout': '', 'stderr': ''})()

    with patch('jobradar.services.cv_generator.shutil.which', return_value='/usr/bin/codex'), \
         patch('jobradar.services.cv_generator._run_command', side_effect=fake_run):
        assert cv_generator.run_structured_model(RULES_PROMPT, {'type': 'object'}, 'openai', 'deepseek',
                                                 workdir=tmp_path) == {'answer': 'ok'}


# --- TASK-317: a usage limit says so, with when it resets ---------------------------------------

CODEX_LIMIT = ('ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit '
               'https://chatgpt.com/settings/usage to purchase more credits or try again at 6:51 PM.')


def _limit(tmp_path, stdout, provider='openai'):
    with patch('jobradar.services.cv_generator.shutil.which', return_value='/usr/bin/codex'), \
         patch('jobradar.services.cv_generator._run_command', side_effect=lambda command, cancelled=None, **kwargs: type('R', (), {'returncode': 1, 'stdout': stdout, 'stderr': ''})()), \
         pytest.raises(RecoverableGenerationError) as exc:
        cv_generator.run_structured_model('a short prompt', {'type': 'object'}, provider, 'gpt-6.1', workdir=tmp_path)
    return exc.value


def test_a_codex_usage_limit_names_its_reset_in_24h_local_time(tmp_path):
    exc = _limit(tmp_path, f'Reading prompt from stdin...\n{CODEX_LIMIT}')
    assert exc.summary == 'Codex limit reached. Try again after 18:51.' and exc.usage_limit
    assert (exc.reset_at.hour, exc.reset_at.minute) == (18, 51) and exc.reset_at.tzinfo
    assert CODEX_LIMIT in exc.diagnostics  # the provider's own words stay in Technical details


def test_a_reset_already_past_today_is_tomorrows_and_claude_wording_counts():
    from datetime import datetime, timedelta, timezone
    now = datetime(2026, 10, 19, 20, 0, tzinfo=timezone(timedelta(hours=2)))
    exc = cv_generator._provider_failure('Claude usage limit reached. Your limit will reset at 7pm (Europe/Vienna).', now, 'anthropic')
    assert exc.summary == 'Claude limit reached. Try again after 19:00.' and exc.reset_at == datetime(2026, 10, 20, 19, 0, tzinfo=now.tzinfo)
    exc = cv_generator._provider_failure('5-hour limit reached ∙ resets 2am', now, 'anthropic')
    assert exc.summary == 'Claude limit reached. Try again after 02:00.'


def test_a_usage_limit_without_a_time_says_to_try_again_when_it_resets(tmp_path):
    exc = _limit(tmp_path, 'Claude AI usage limit reached|1760000000', provider='anthropic')
    assert exc.summary == 'Claude limit reached. Try again when the limit resets.' and exc.usage_limit and exc.reset_at is None


def test_any_other_failure_keeps_the_generic_summary(tmp_path):
    exc = _limit(tmp_path, OLLAMA_CAUSE)
    assert exc.summary == 'Codex gpt-6.1 could not complete the request.' and not exc.usage_limit and exc.reset_at is None


# --- TASK-416: a provider at its usage limit hands the run to the other cloud provider ----------

CLAUDE_LIMIT = 'Claude AI usage limit reached. Your limit will reset at 7pm.'


def _switch(tmp_path, provider, answers, which=lambda name: f'/usr/bin/{name}', image_path=None):
    """answers: CLI name ('codex'/'claude') -> 'limit', 'fail' or 'ok'. Returns (result or error, CLIs run)."""
    runs = []

    def fake_run(command, cancelled=None, **kwargs):
        cli = 'claude' if 'claude' in command[0] else 'codex'
        runs.append((cli, command[command.index('--model') + 1]))
        answer = answers[cli]
        if answer == 'ok':
            if cli == 'codex':
                (tmp_path / 'model-result.json').write_text('{"by": "codex"}', encoding='utf-8')
            return type('R', (), {'returncode': 0, 'stdout': '{"structured_output": {"by": "claude"}}', 'stderr': ''})()
        out = {'limit': CODEX_LIMIT if cli == 'codex' else CLAUDE_LIMIT, 'fail': OLLAMA_CAUSE}[answer]
        return type('R', (), {'returncode': 1, 'stdout': out, 'stderr': ''})()

    with patch('jobradar.services.cv_generator.shutil.which', side_effect=which), \
         patch('jobradar.services.cv_generator._run_command', side_effect=fake_run):
        try:
            return cv_generator.run_structured_model('a prompt', {'type': 'object'}, provider, 'gpt-6.1' if provider == 'openai' else 'sonnet',
                                                     workdir=tmp_path, image_path=image_path), runs
        except RecoverableGenerationError as exc:
            return exc, runs


def test_a_codex_limit_reruns_on_claude(tmp_path):
    result, runs = _switch(tmp_path, 'openai', {'codex': 'limit', 'claude': 'ok'})
    assert result == {'by': 'claude'} and runs == [('codex', 'gpt-6.1'), ('claude', 'opus')]


def test_a_claude_limit_reruns_on_codex(tmp_path):
    result, runs = _switch(tmp_path, 'anthropic', {'codex': 'ok', 'claude': 'limit'})
    assert result == {'by': 'codex'} and runs == [('claude', 'sonnet'), ('codex', cv_generator.CV_DEFAULT_MODEL[1])]


def test_both_limited_keeps_the_first_limit_and_its_reset(tmp_path):
    exc, runs = _switch(tmp_path, 'openai', {'codex': 'limit', 'claude': 'limit'})
    assert exc.summary.startswith('Codex limit reached') and exc.usage_limit and exc.reset_at and len(runs) == 2


def test_a_switched_run_that_fails_names_the_model_it_switched_to(tmp_path):
    exc, runs = _switch(tmp_path, 'openai', {'codex': 'limit', 'claude': 'fail'})
    assert not exc.usage_limit and exc.ran == 'anthropic|opus' and len(runs) == 2  # TASK-417: the Queue names this one


def test_no_other_cli_keeps_the_limit_without_a_second_run(tmp_path):
    exc, runs = _switch(tmp_path, 'openai', {'codex': 'limit', 'claude': 'ok'},
                        which=lambda name: f'/usr/bin/{name}' if 'codex' in name else None)
    assert exc.summary.startswith('Codex limit reached') and len(runs) == 1


def test_a_failure_that_is_not_a_limit_never_switches(tmp_path):
    exc, runs = _switch(tmp_path, 'openai', {'codex': 'fail', 'claude': 'ok'})
    assert not exc.usage_limit and len(runs) == 1


def test_a_run_with_an_image_stays_on_codex(tmp_path):
    image = tmp_path / 'fix.png'
    image.write_bytes(b'png')
    exc, runs = _switch(tmp_path, 'openai', {'codex': 'limit', 'claude': 'ok'}, image_path=image)
    assert exc.usage_limit and runs == [('codex', 'gpt-6.1')]


def test_a_local_provider_limit_never_switches(tmp_path):
    def limited(*args, **kwargs):
        raise OSError('HTTP 429 Too Many Requests')
    with patch('jobradar.services.cv_generator._post_local_json', side_effect=limited), \
         patch('jobradar.services.cv_generator._run_command') as cli, pytest.raises(RecoverableGenerationError):
        cv_generator.run_structured_model('a prompt', {'type': 'object'}, 'lmstudio', 'qwen', workdir=tmp_path)
    assert not cli.called


def test_codex_out_of_credits_counts_as_a_limit(tmp_path):
    """TASK-416: the real codex 0.174 wording on 2026-12-10, which the queue used to treat as a generic failure."""
    exc = _limit(tmp_path, 'user\nERROR: Your workspace is out of credits. Ask your workspace owner to refill in order to continue.')
    assert exc.usage_limit and exc.summary == 'Codex limit reached. Try again when the limit resets.'
