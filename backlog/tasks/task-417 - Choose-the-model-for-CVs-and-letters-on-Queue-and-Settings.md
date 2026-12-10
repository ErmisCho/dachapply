---
id: TASK-417
title: Choose the model for CVs and letters on Queue and Settings
status: To Do
assignee: []
created_date: '2026-12-10 20:30'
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
- [ ] #1 With no saved choice, CVs, letters and their requirements analysis use openai/gpt-6.2-sol
- [ ] #2 A per-user saved document model (provider, model, effort) is used by automatic preparation and preselected in the manual generation dialog
- [ ] #3 Generating a CV or letter manually with a model saves that model as the user's document model
- [ ] #4 The Queue page and the Settings page both show the current document model with a picker of cloud and local models; a change is saved and survives a reload
- [ ] #5 A failed or blocked document row names the model that failed and offers a picker to retry that item with another model immediately
- [ ] #6 Fit analysis has its own saved model switch with the same behaviour as #2, #4 and #5 (default openai/gpt-6.2-sol)
- [ ] #7 Qwen (qwen/qwen4-35b-a3b, LM Studio) measured on one real CV and letter: completes or not, time, context length, visible defects
<!-- AC:END -->
