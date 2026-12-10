---
id: TASK-416
title: A provider at its usage limit hands the run to the other cloud provider
status: Done
assignee: []
created_date: '2026-12-10 12:00'
labels: []
dependencies: []
priority: high
ordinal: 420000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-10: Codex is out of tokens and the queue just waits for the reset. When one cloud provider (Codex or Claude) refuses a run for its usage limit, the same run should switch to the other one automatically, and only wait for the reset when both are limited.

All model calls go through `cv_generator.run_structured_model`, which already recognises a usage limit (TASK-317), so the switch lives there.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A Codex usage limit reruns the same prompt once on the Claude CLI and returns Claude's answer
- [x] #2 A Claude usage limit reruns once on Codex (CV_DEFAULT_MODEL) the same way
- [x] #3 When the other provider is also limited, or its CLI is not installed, the original limit error is raised unchanged, so the queue's reset-time retry (TASK-317) still applies
- [x] #4 Any failure that is not a usage limit, and local providers, never switch provider
- [x] #5 A run with a correction image does not switch to Claude (its CLI path cannot send the image)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Merged in #470. Verified with a real call on the owner's machine on 2026-12-10: codex 0.174 refused with "Your workspace is out of credits", the run switched to Claude Opus and returned in 12 s. That wording was not recognised as a limit before; it now is. Localhost runtime restarted on 374c86f, health 200. Codex review skipped: Codex had no credits.
<!-- SECTION:NOTES:END -->
