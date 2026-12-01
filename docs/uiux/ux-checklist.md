# AI UX Review and Development Checklist

Instructions for a coding or browser-testing AI. Apply to new features, existing flows, and regression reviews.

## Task instructions for the AI

Review the application from the user's perspective. Evaluate whether users can discover actions, understand consequences, complete tasks, recover from mistakes, and trust the result.

### Establish scope

- Identify the application, environment, feature or flow, user roles, supported devices, languages, and existing product requirements.
- Start with the user's requested flow and its connected screens. For a general review, prioritize the most frequent and consequential user journeys.
- Use available project context before asking questions. State any remaining assumptions.
- Apply every relevant checklist item. Record a reason for items that do not apply.
- In an audit, report findings. When implementation is requested, fix relevant issues and verify the resulting behavior.
- Use test accounts and test data for actions that send notifications, submit requests, delete records, or otherwise affect real users.

### Evidence rules

- Inspect the rendered interface and exercise the flow when browser access is available. Read code to diagnose issues and identify related cases.
- Do not mark browser behavior as passed from source code alone. Label source-only conclusions as unverified at runtime.
- Record observed behavior separately from a suspected usability problem or improvement proposal.
- If the browser, account, device, or required data is unavailable, mark affected checks NOT TESTED or BLOCKED and state why.
- Do not claim representative users find the app comfortable based only on an AI review. Identify remaining questions for human usability testing.
- Preserve existing business rules, permissions, intentional session expiry, and established design conventions.

## Checklist

For each applicable item, record PASS, FAIL, NOT TESTED, BLOCKED, or N/A, with evidence or a reason. The boxes below are working markers; an empty box does not mean failure.

### A. Navigation, state, and continuity

- [ ] **UX-01 — Back and forward:** Browser and in-app navigation return to the expected screen. Restore filters, scroll position, selected tab, and unfinished input where appropriate. Exercise Forward as well as Back. Restore user context while refreshing data that may have changed.
- [ ] **UX-02 — Navigation and exits:** Every screen has a clear way back or out. Directly opened pages have a useful destination when there is no prior in-app history. Missing or inaccessible records explain the situation and provide an exit.
- [ ] **UX-03 — Login continuity:** Refresh, new tabs, and Back do not unexpectedly log users out within the intended session policy. Explain genuine session expiry, then return users to the intended task after login where permitted. Do not expose a previous account's data after logout or account switching.
- [ ] **UX-04 — Next action:** The main action is easy to identify. Multi-step flows show the current step, what remains, and prerequisites. A completed step gives a clear continuation or completion state.
- [ ] **UX-05 — Unsaved work:** Preserve drafts during navigation or refresh where appropriate. Warn before leaving when work would be lost. If draft storage fails, do not falsely show that the draft is saved. Persist only data appropriate for the application and account.
- [ ] **UX-06 — Search and list continuity:** Opening an item and returning preserves search terms, sort order, filters, page, and relevant list position. Editing a record does not unnecessarily reset the user's working context.
- [ ] **UX-07 — Returning after interruption:** After switching tabs or apps, locking the phone, or resuming an idle session, users can continue. Reconcile stale data and pending work without unexpectedly clearing their input.

### B. Clarity and confidence

- [ ] **UX-08 — Action labels:** Buttons describe their result, such as “Save draft,” “Send request,” or “Approve transfer.” Destructive actions identify what will be affected. Avoid ambiguous labels where consequences differ.
- [ ] **UX-09 — Unavailable actions:** Explain why an action is unavailable and how to enable it when possible. Avoid unexplained disabled controls or critical explanations available only through hover.
- [ ] **UX-10 — Consistent language:** Use the same names for objects, roles, actions, and statuses across screens, forms, notifications, and reports. Use terms users understand.
- [ ] **UX-11 — Visible context:** Keep the relevant person, team, record, date, or other working context visible. Users should not need to memorize information from another screen to act correctly.
- [ ] **UX-12 — Completion and status meaning:** Clearly distinguish states such as draft, saved, submitted, approved, and synchronized. The displayed result matches the actual operation state. Users can determine whether anything remains to be done.
- [ ] **UX-13 — Empty states:** Distinguish no data yet, no matching results, lack of access, loading, and failure. Explain the actual situation and offer an appropriate next action, such as adding a record or clearing filters.

### C. Forms and correction

- [ ] **UX-14 — Form requirements:** Show required fields, relevant constraints, and format guidance before submission. Keep entered values after an error. Identify the affected field and explain how to correct it.
- [ ] **UX-15 — Reasonable input formats:** Accept unambiguous variations such as spaces or hyphens in phone numbers and names with apostrophes. Normalize only where safe; retain meaningful characters and leading zeros where relevant.
- [ ] **UX-16 — Validation timing:** Avoid showing errors before users have had a reasonable opportunity to finish input. Usually validate when they attempt to continue. Use earlier feedback where it helps, such as a character limit, without interrupting typing or moving focus.
- [ ] **UX-17 — Error discovery:** After submission, show all currently detectable errors together. For longer forms, provide an accessible summary linked to fields, with matching messages beside those fields. Users can reach errors above or below the current viewport.
- [ ] **UX-43 — Visible blocking validation:** Every validation error must be visible on screen, especially when it disables or blocks Submit, Save, Continue, or another primary action. Never leave the primary action disabled or unresponsive without a visible reason next to the affected field and near the action (for example, “Fix 2 fields to continue,” linked to those fields). This includes errors in collapsed sections, other tabs or steps, hidden or conditional fields, scrolled-off areas, and form-level or cross-field rules such as date ranges or matching passwords. A primary action that seems to do nothing is a defect. Prefer keeping Submit enabled and showing all errors when it is pressed (see UX-17); if it must be disabled, the reason is always visible and announced to assistive technology, not shown only on hover or in the console.
- [ ] **UX-18 — Reuse known information:** Prefill information already provided in the flow where appropriate and allow corrections. Do not ask users to repeat information the application can reliably reuse.
- [ ] **UX-19 — Paste and autofill:** Support paste, autofill, and password managers where applicable. Provide suitable mobile input modes. Input formatting must not unexpectedly move the caret or corrupt pasted values.
- [ ] **UX-20 — Local corrections:** Editing an answer from a review page returns users to that review when finished. Do not require repeating unaffected steps. If a changed answer creates new requirements, explain and collect them.

### D. Feedback, errors, and recovery

- [ ] **UX-21 — Action feedback:** Every action has an appropriate observable result: working, saved, failed, or waiting. Provide prompt acknowledgement. Important status messages are accessible and remain discoverable long enough to act on them.
- [ ] **UX-22 — Retry and duplicate prevention:** Failed requests offer a safe next step. Repeated clicks or retries do not create duplicate operations. Verify server behavior where required; disabling a button alone is not proof of duplicate prevention.
- [ ] **UX-23 — Undo and consequential actions:** Offer Undo where genuinely supported. Confirm serious or irreversible actions with clear scope and consequences. Cancel leaves the prior state intact. Avoid unnecessary confirmation for routine harmless actions.
- [ ] **UX-24 — Slow or offline use:** Show meaningful loading feedback and distinguish working, failed, and awaiting sync. Never leave an endless spinner without recovery. If offline changes are supported, show their pending status; otherwise explain the limitation and preserve recoverable input.
- [ ] **UX-25 — Uncertain save outcome:** If the connection drops after submission, reconcile whether the operation succeeded before inviting a potentially duplicate submission. Do not report definitive failure or success when the outcome is unknown.
- [ ] **UX-26 — Concurrent edits:** When another user or tab changes the same record, do not silently discard the current user's work. Explain conflicts and provide a recovery path appropriate to the product, such as review, reload with a retained draft, or merge.

### E. Efficiency and large datasets

- [ ] **UX-27 — Repeated tasks:** Where users repeatedly create or update records, provide an efficient continuation such as “Save and add another.” Retain helpful shared context while clearing values that must be entered anew.
- [ ] **UX-28 — Defaults:** Use appropriate, visible, editable defaults, such as the current team or date. Verify the default against the user's actual context. Do not silently preselect consequential consent or decisions.
- [ ] **UX-29 — Long selectors:** Long option lists are reasonably searchable or otherwise navigable. Distinguish identical names with useful context. Preserve the selected item and allow keyboard operation.
- [ ] **UX-30 — Active filters:** Make active filters and result counts clear. Provide an easy reset. Users can understand why expected records are absent.
- [ ] **UX-31 — Bulk action scope:** State how many items and which scope an action affects: selected rows, this page, or all matching results. Keep selection behavior across pagination and filtering understandable.
- [ ] **UX-32 — Advanced options:** Keep frequent tasks easy to discover. Reveal uncommon options when relevant without hiding essential controls, required information, or consequences.
- [ ] **UX-33 — Rapid searching:** When queries or filters change quickly, displayed results correspond to the latest request. Older, slower responses cannot overwrite newer results or revive cleared searches.
- [ ] **UX-34 — Background updates:** Refreshing data does not reset typing, selection, focus, or scroll. Avoid moving actionable rows under the pointer during interaction. Explain meaningful remote changes when needed.

### F. Mobile, accessibility, and language

- [ ] **UX-35 — Mobile operation:** Buttons are easy to tap; forms remain usable with the keyboard open. Menus and dialogs do not trap users. Test a real phone where possible, and label emulator-only coverage accurately.
- [ ] **UX-36 — Accessibility:** Support keyboard navigation, visible focus, accessible names and labels, and detectable errors and status messages. Dialog focus is managed and restored appropriately. Do not communicate required information through color alone.
- [ ] **UX-37 — RTL and localization:** For Hebrew, verify RTL navigation and layout, mixed Hebrew/English/numbers, punctuation, and input behavior. For Israel-based operational dates, use the product's intended Israel time zone, including daylight-saving behavior; do not assume a fixed UTC offset.
- [ ] **UX-38 — Unobscured controls:** Sticky headers, banners, footers, dialogs, and the mobile keyboard do not hide the current field, focused control, error, or required action. Users can scroll to and operate all necessary controls.
- [ ] **UX-39 — Targets and gestures:** Provide adequately sized and spaced interaction targets. Small visible icons can have larger clickable areas. Provide alternatives to drag-only interaction and do not rely on hover on touch devices.
- [ ] **UX-40 — Realistic content and display:** Test long names and messages, mixed scripts, empty lists, large datasets, narrow viewports, and enlarged text or zoom. Check wrapping, truncation, overlap, scroll behavior, and whether essential information remains available.
- [ ] **UX-41 — No horizontal scrolling:** At supported mobile, tablet, and desktop widths, the page and primary navigation/filter controls fit the viewport without sideways scrolling. Wrap dense tab or filter groups so every option stays visible and tappable; if a data table intentionally scrolls sideways, keep that scrolling inside the table and preserve its row context and actions. Supported widths: 320px (minimum), 375px, 768px, 1024px, and 1440px; every page must pass this item at each width.
- [ ] **UX-42 — Designed popups:** Every app-owned modal, confirmation, popover, menu, tooltip, and toast looks like part of the product, using its design system for typography, colors, spacing, surfaces, button hierarchy, and motion where appropriate. Give each popup a clear purpose, specific copy, and a deliberate visual hierarchy; avoid generic, unstyled overlays and native `alert`, `confirm`, or `prompt` dialogs for product interactions. Verify Hebrew RTL, narrow screens, keyboard and screen-reader use, focus behavior, and a clear way to dismiss or complete it. Browser-controlled permission and security prompts are outside the app's visual design.

- [ ] **UX-44 — Useful spacing and scroll endings:** Keep spacing proportional to the content and task. Inspect short and long forms, every wizard step, and the bottom of the page at supported viewport sizes. Primary actions stay visually connected to their fields. Avoid unexplained empty regions, excessive minimum heights, spacer elements, and stacked bottom padding reserved by both the page and its application shell. Reserve only the clearance needed for fixed navigation, safe areas, and the keyboard; remove obsolete clearance when actions move into normal document flow. Verify the final field and action remain reachable and unobscured, and record a screenshot plus the measured gap between the final action and navigation at the scroll end. Intentional breathing room is acceptable when it supports grouping or readability; blank space caused by duplicate layout reservations is a defect.

## Browser review scenarios

Test each applicable checklist item by performing it in the browser for every critical journey: complete the task as a first-time user, then repeat it under the conditions the items describe (Back/Forward, refresh, direct link, invalid and blocked submission, rapid clicks, slow or dropped connection, session expiry, a second tab, mobile keyboard, keyboard only, Hebrew and long text, leaving and returning). Record the expected outcome before each run. A full review covers all applicable items; a feature review focuses on changed behavior and the shared components it affects.

Use representative data and roles. Do not infer all-role coverage from an administrator account. For test automation, use user-visible behavior as assertions; avoid forced clicks or direct state manipulation that bypasses the interaction being reviewed.

## Required AI report

### 1. Scope and coverage

List reviewed journeys, roles, browser/device conditions, languages, and available evidence. State access limitations and assumptions.

### 2. Findings, ordered by impact

| ID | Checklist IDs | Severity | Screen / flow | Reproduction steps | Observed behavior | Expected behavior / recommendation | Evidence | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

Use these severity definitions:

- **Critical:** Confirmed serious work loss, unintended consequential action, or exposure of another user's information.
- **High:** Blocks a core task, gives a materially misleading outcome, or has no reasonable recovery path.
- **Medium:** Task can be completed but requires significant confusion, repeated work, or a workaround.
- **Low:** Minor friction or inconsistency with limited task impact.

Label recommendations without observed failures as proposals. Do not present them as confirmed defects. Include screenshots, traces, or precise observed steps where available. Code references explain causes; they do not replace runtime evidence.

### 3. Checklist coverage

| Checklist ID | Status | Evidence or reason |
| --- | --- | --- |

Report every item in scope. Do not silently omit checks or convert untested items to passes.

### 4. Changes and remaining work

If implementation was requested, list fixes, verification performed, remaining findings, and any human usability questions. Keep initial failures visible with a separate fix verification result.

## Completion criteria

- The selected journeys have been exercised under relevant normal, error, and interruption conditions, or missing coverage is explicitly reported.
- Requested fixes are verified in the affected flow and relevant shared behavior.
- Add focused regression checks for repeatable issues where useful. Reuse existing tests and expand testing to address concrete risk; do not rerun the entire end-to-end suite for every small change unless a project gate requires it.
- The conclusion states what was verified and what remains uncertain. Passing functional or automated accessibility checks alone is not a declaration of good UX or complete accessibility.

## Reference guidance

This checklist adapts the following guidance into application review checks. Product-specific scenarios are engineering recommendations, not claims that every behavior is mandated by these sources.

- Nielsen Norman Group — [10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/)
- GOV.UK Design System — [Buttons](https://design-system.service.gov.uk/components/button/)
- GOV.UK Design System — [Recover from validation errors](https://design-system.service.gov.uk/patterns/validation/)
- GOV.UK Design System — [Check answers](https://design-system.service.gov.uk/patterns/check-answers/)
- W3C — [What's new in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
