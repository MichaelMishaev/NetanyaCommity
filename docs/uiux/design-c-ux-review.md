# UX review: design C and its revision

Date: 2026-12-02. Rules: [`ux-checklist.md`](ux-checklist.md) (same content as
`~/Desktop/devRules/AI-UX-CHECKLIST.md`). Original: `mockups/design-c-blend.html`.
Revision, approved: `mockups/design-c-ux-flat.html`. Glass version (section 5): `mockups/design-c-ux.html`. These three
files were removed on 2026-12-02 (D-012) and stay in git: `git show 5721d6f:docs/uiux/mockups/<file>`. The current mock is
[`mockups/design-c-ios27.html`](mockups/design-c-ios27.html).

## 1. Scope and coverage

- **Screen:** the information home only. Linked screens do not exist; their links are placeholders.
- **Roles:** none to separate (no user login, D-002).
- **Browsers:** Chromium only. Headless runs with real mouse and keyboard input at 320, 375, 768, 1024 and
  1440px, plus text enlarged through the browser's font-size setting.
- **Language:** Hebrew, RTL. Data is synthetic and labelled as sample data.
- **Not covered:** a real phone, iOS Safari, any screen reader, a real slow or offline network, and testing
  with representatives. Loading, empty and error states are switched on by the mock's review tools.

## 2. Findings in the original C

| ID | Checklist | Severity | Observed | Revision | Verification |
| --- | --- | --- | --- | --- | --- |
| C1 | UX-38 | Medium | The sticky dock covered 4 keyboard-focused links | Scroll padding equal to the dock | 0 covered in 14 tab stops and a focus sweep |
| C2 | UX-41, UX-39 | Medium | School carousel and event-type chips scrolled sideways; carousel was swipe-only | Schools are a vertical list; chips wrap | No sideways scroller at any width |
| C3 | UX-36 | Medium | 12 animations ran with no way to pause | Pause button; stops on hover, focus and reduced motion | Moves, holds when paused, resumes |
| C4 | UX-12 | Medium | "Closes in 5 days" was fixed text, already wrong one day later | Absolute date | Rendered text |
| C5 | UX-13, UX-24 | Medium | No loading, empty or error state | All three on each data section, with retry | Switched and read at 5 widths |
| C6 | UX-39 | Low | Year chip 36px, period buttons 40px | 44px or more | No target under 44px |
| C7 | UX-36 | Low | Unread notifications shown by a red dot alone | Number badge and spoken count | Rendered and accessible name |
| C8 | UX-21 | Low | Period buttons and type chips did nothing | Working filters with a result line and reset | Clicked; state read back |
| C9 | UX-36 | Low | Two headings contained a button or link | Controls moved beside the headings | 0 headings with controls |
| C10 | UX-10 | Low | Two topic chips led to the same section | Merged into one | Page |
| C11 | UX-40 | Low | Text at 11 to 11.5px | 12px or more, sized in `rem` | No text under 12px |

**Proposal, not an observed failure:** the pills "מאושר" and "משובץ" did not say what was approved or assigned.
They now read "נציג מאושר" and "נציג משובץ, טרם אושר".

### Defects found in the revision itself, then fixed

| Found | Fix | Re-checked |
| --- | --- | --- |
| A past year showed this year's chairpersons and events under a past-year banner (UX-12) | Each year-bound section shows an archive message | Yes |
| Count badges stayed on screen over empty, loading and error states (UX-12) | Counts hide with their lists | Yes |
| "1 אירועים" (UX-37) | Singular phrase | Yes |
| Dock items spilled out of the bar at 320px and at large text (UX-40) | Flexible items; wraps and stops floating at large text | Yes |
| Notification number outgrew its badge at large text (UX-40) | Badge sized in `rem` | Yes |
| Desktop columns ended about 800px apart (UX-44) | Grid that keeps page order | Gaps 14px, columns end 54px apart |
| Overlap pill squashed when it wrapped; one orphaned word in the purchase card | Shorter label; separate line | Screenshot |

## 3. Checklist coverage (revision)

| ID | Status | Evidence or reason |
| --- | --- | --- |
| UX-01 | PASS / NOT TESTED | Period, type and year are in the URL; kept after reload, back, forward. Scroll restore not tested |
| UX-02 | PASS / NOT TESTED | Popups close; past year has a way back. Linked screens not built |
| UX-03 | N/A | No user login |
| UX-04 | PASS | Purchase shows step 2 of 6, the next step and one button |
| UX-05 | N/A | No input to lose |
| UX-06 | PASS / NOT TESTED | Filters survive. Opening an item and returning not testable yet |
| UX-07 | NOT TESTED | The spotlight stops in a hidden tab in code only |
| UX-08 | PASS | Buttons name their result |
| UX-09 | N/A | No disabled controls. Who may join a purchase is undecided |
| UX-10 | PASS | One name per status and topic |
| UX-11 | PASS | Year chip and banner; filter name in the result line |
| UX-12 | PASS | See the fixes above |
| UX-13 | PASS / NOT TESTED | No data, no match, loading, failure, archive. Access denied not designed (D-002) |
| UX-14 to UX-20, UX-43 | N/A | The home has no form |
| UX-21 | PASS / NOT TESTED | Visible result for every control. Announcements not heard with a screen reader |
| UX-22 | PASS / NOT TESTED | Retry reloads one section. No server to check duplicates |
| UX-23 | N/A | No consequential action on this screen |
| UX-24 | NOT TESTED | States exist; real slow and offline behaviour does not |
| UX-25, UX-26, UX-27 | N/A | Nothing is saved |
| UX-28 | PASS | Current year, upcoming, all types; visible and changeable |
| UX-29 | N/A | Three years only; the full school list is another screen |
| UX-30 | PASS | Pressed chip, result count, reset |
| UX-31 | N/A | No bulk action |
| UX-32 | PASS | Less-used destinations are under "עוד" |
| UX-33, UX-34 | N/A | No server queries or background refresh. Filtering keeps focus |
| UX-35 | NOT TESTED | Sizes pass in emulation; no real phone |
| UX-36 | PASS / NOT TESTED | Keyboard order, skip link, focus return, text contrast 4.56 or better. No screen reader |
| UX-37 | PASS | RTL; Jerusalem times while the browser was set to New York |
| UX-38 | PASS | No focused control hidden |
| UX-39 | PASS | All targets 44px or more; nothing needs drag or hover |
| UX-40 | PASS / NOT TESTED | Long names and 200% text. Large data sets not tested |
| UX-41 | PASS | 320, 375, 768, 1024, 1440; each data state and popup |
| UX-42 | PASS / NOT TESTED | Two designed sheets: keyboard, Esc, backdrop, close button. No screen reader |
| UX-44 | PASS | Last content to dock 16px; dock to bottom 12px (phone), 36px (768px and up) |

## 4. Remaining work

**Differences from C that need the owner's agreement:**

- The swipeable school cards became a list of four with a highlight that moves down it.
- Event-type chips take several rows instead of one.
- Six topic chips became five.

**Open:**

- Event types are admin-managed. Past about six, wrapped chips get tall and need another control.
- What "חפיפה בזמנים" overlaps with is not defined (PRD).
- Names and live data are visible to anyone who can open the site (D-002).
- The moving highlight is a placeholder; the step 1 animation in `flow.md` is still to be designed.
- Hebrew wording needs a native reader's approval.

**Questions only people can answer:** do representatives find their school quickly, is "דורש תשומת לב" read as
intended, and is the school section eye-catching enough?

## 5. Glass version (D-005)

Added after approval; rules in `design-exploration.md` §7. Findings and coverage above still apply to the layout.

- **Checked.** iPhone 15 Pro size with touch, in WebKit and Chromium: taps, sheet drag (short drag springs
  back, long drag closes), Esc, tap outside, tab lens within 1px. Text contrast measured on screenshot pixels
  at every scroll position and all three glass strengths: no failure; lowest 4.73. Earlier flow, width and
  text-size checks re-run and clean.
- **Not checked.** The blur in real Safari: headless WebKit draws no backdrop blur at all, so blur was seen
  only in Chromium. A real iPhone, VoiceOver, scrolling smoothness and battery cost.
- **Changed from the approved flat version.** Review tools moved to the bottom of the page; a small "נתוני
  דוגמה" label under the title; sheets float with a grabber.

## 6. iOS 27 version

`mockups/design-c-ios27.html`; what it takes from its reference is in `design-exploration.md` §8.

- **Checked.** Flows, popups, search, data states and past year at iPhone size in Chromium, and the flows again
  in WebKit. Widths 320 to 1440 in each state. Text at 200%. Contrast on screenshot pixels at three glass
  strengths: no failure, lowest 5.18. Blur confirmed on each glass surface by comparing it with blur off.
- **Fixed while checking.** The browser's 16px clear control in search (UX-39); curved menu dividers; a badge
  crowding its neighbour; a colour wash cut off on desktop.
- **Not checked.** A real iPhone and its keyboard over the search sheet, VoiceOver, scrolling smoothness and
  battery cost. Keyboard order was checked in Chromium only (Safari skips links with Tab by default).

