---
id: TASK-418
title: Make the Queue page one calm list
status: Done
assignee: []
created_date: '2026-12-19 12:00'
labels: []
dependencies: []
priority: medium
ordinal: 422000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-19: make the Queue more intuitive, easy to use, minimalistic and professional. Chosen design: one list grouped by status with small status dots, one primary action per row and the rest in a menu, Done collapsed by default, the model pickers in a slim header line. Today the page is five stacked white cards with a row of grey buttons on every item.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The queue is one list grouped Needs attention (blocked, failed), Running, Queued, Done; each row shows a status dot and a status word
- [x] #2 Each row shows at most one primary button; its other actions sit in a keyboard-reachable menu
- [x] #3 Done is collapsed by default, shows its count and expands on click
- [x] #4 The model pickers sit in a slim header line and still save and survive a reload
- [x] #5 Every action of the old page stays reachable, and the provider pause notice and automatic retry time still show
- [x] #6 Verified on localhost in light and dark mode, no horizontal overflow at 375px
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-20: verified on the branch served from its own backend on :8001 (localhost:8000's runtime was down, its controller stuck in "starting"), bundle index-BvOsk1A1.js served = dist. One list with sections Needs attention, Running, Done in that order (Queued empty, so hidden); each row a dot plus a word. Row menu: Enter opened it (aria-expanded true, items Continue anyway, Skip), Escape closed it and focus returned to the button. Done collapsed with 50 rows, expanded on click. The model pickers are in the header line; a change saved and survived a reload. Dark mode checked by screenshot. With main constrained to 375px, scrollWidth 375 = clientWidth and no element passes the right edge (the queue has no breakpoint classes that change width). Old actions all reachable: queued Move to front/Cancel/Skip and blocked Continue/Cloud/Skip in the menu, Retry/Restart/Choose job text/Review as the primary button (prepQueue.test.tsx).
<!-- SECTION:NOTES:END -->
