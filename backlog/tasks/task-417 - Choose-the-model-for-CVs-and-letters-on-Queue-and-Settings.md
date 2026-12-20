---
id: TASK-417
title: Choose the model for CVs and letters on Queue and Settings
status: Done
assignee: []
created_date: '2026-12-10 20:30'
updated_date: '2026-12-11 09:52'
labels: []
dependencies: []
priority: high
ordinal: 421000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-10: CVs and letters always use one hardcoded model (CV_DEFAULT_MODEL, GPT-6.1-Sol). The owner wants a visible, saved switch on the Queue and Settings pages, cloud or local (e.g. Qwen in LM Studio). The default is GPT-6.2-Sol, and from then on the default is the model last used to create a CV or letter. When a document fails, the queue row should say which model failed and let the owner pick another one on the spot.

Follows the drafts model setting (UserProfile.draft_provider/draft_model/draft_effort). Owner, same day: fit analysis gets its own switch the same way, default also GPT-6.2-Sol, changeable on the spot. Migration approved by the owner (apply to production right before restarting localhost).

TASK-416's automatic switch on usage limits stays.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 With no saved choice, CVs, letters and their requirements analysis use openai/gpt-6.2-sol
- [x] #2 A per-user saved document model (provider, model, effort) is used by automatic preparation and preselected in the manual generation dialog
- [x] #3 Generating a CV or letter manually with a model saves that model as the user's document model
- [x] #4 The Queue page and the Settings page both show the current document model with a picker of cloud and local models; a change is saved and survives a reload
- [x] #5 A failed or blocked document row names the model that failed and offers a picker to retry that item with another model immediately
- [x] #6 Fit analysis has its own saved model switch with the same behaviour as #2, #4 and #5 (default openai/gpt-6.2-sol)
- [x] #7 Qwen (qwen/qwen4-35b-a3b, LM Studio) measured on one real CV and letter: completes or not, time, context length, visible defects
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-11: PR #472 squash-merged (148db5d) with review fixes (a switched fit-analysis model keeps TASK-394's medium effort; a generation without a model keeps the saved one). Migration 0063 applied to production by hand (DACHAPPLY_ALLOW_PROD_DB=1, owner-approved). Localhost restarted on 148db5d (bundle index-DMPxOUwo.js served = dist). Browser: Queue and Settings both show CVs & letters and Fit analysis menus (default GPT-6.2-Sol, 23 models: openai, anthropic, ollama, lmstudio); Fit analysis set on Queue survived a reload and showed on Settings, then reset to default there. AC2/3/6 by test_model_switches.py (8 pass). Open: AC5 not seen live (no failed/blocked row to retry), AC7 Qwen measurement not run. Codex review skipped: workspace out of credits; reviewed by Claude.

2026-12-20 (TASK-418 branch): AC5 -- queue items carry `model` ('provider|key'): a document variant records the model its own attempt ran on, a fit or requirements analysis the model it actually called (none while still fetching), and a TASK-416 switch whose second provider fails names that one. Failed rows say "Failed with <label>", blocked "Ran on <label>"; a model-capability refusal ("... is available for job evaluation only") also gets the Retry with picker. Live on the branch server (:8001): job 2132's refused row showed its model in the error and the picker; the incomplete-posting row showed none. Red/green on 7 new backend tests and 1 frontend test.
AC7 -- Qwen qwen/qwen4-35b-a3b in LM Studio, loaded at 32768 context (load 65 s), real job 2132 (German), run through generate_cv_package with Qwen flagged CV-capable only in that process, files suffixed -qwen-eval. Requirements analysis: completed inside the 5-minute limit. CV: FAILED after 4049 s (67 min): LaTeX "Undefined control sequence (line 121)", both automatic repairs failed. Letter (anschreiben): completed in 1226 s (20 min) after one compile repair; self-review timed out at 300 s; text read through pdftotext: correct German, facts match the evidence file, no visible defects. Candidate context 69,310 characters. Verdict: LM Studio models stay "evaluation only" for documents (cv_generator's evidence rule): Qwen did not produce a compiling CV.
<!-- SECTION:NOTES:END -->
