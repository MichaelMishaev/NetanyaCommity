# Design

The specification of the platform's interface. The look was approved by the owner on 2026-12-02
(`decision.md` D-006).

- **Reference build:** [`uiux/mockups/design-c-ios27.html`](uiux/mockups/design-c-ios27.html). If a value here
  disagrees with the mock, the mock is what was approved: fix this file.
- **Source of the look:** iOS 27, after the
  [MacStories iOS and iPadOS 27 review](https://www.macstories.net/stories/ios-and-ipados-27-review/2/).
  It is a web approximation, not Apple's material.
- **What wins:** `PRD.md` for behaviour and scope, `decision.md` for decisions,
  [`uiux/ux-checklist.md`](uiux/ux-checklist.md) for usability. This file covers look and interaction.
- **How the design was chosen:** [`uiux/design-exploration.md`](uiux/design-exploration.md).

## 1. Principles

1. **Content is solid, controls are glass.** Lists and cards are opaque white on grey. Only what floats over
   scrolling content is glass.
2. **Phone first, Hebrew first.** Design at 320px in RTL, then add wider breakpoints.
3. **Nothing hidden or sideways.** No horizontal scrolling; no action that needs a swipe, drag or hover.
4. **Say the state.** Loading, empty, error and past-year views are designed. Missing data says it is missing.
5. **One action colour.** Teal means "you can act here". Other colours mark categories and status.

## 2. Colour

Components use token names, never raw values (D-004). Light mode only.

| Token | Value | Use | Contrast on card / page |
| --- | --- | --- | --- |
| `page` | `#f2f2f7` | page background | |
| `card` | `#ffffff` | grouped lists and cards | |
| `label` | `#1c1c1e` | text | 17.0 / 15.3 |
| `label-2` | `#48484a` | secondary text; required for text over the top wash | 9.1 / 8.2 |
| `label-3` | `#636366` | row details and captions | 6.0 / 5.4 |
| `separator` | `rgb(60 60 67 / .2)` | hairlines | |
| `fill` | `rgb(118 118 128 / .12)` | gray buttons, chips, segmented track | |
| `fill-2` | `rgb(118 118 128 / .08)` | date tile | |
| `tint` | `#027a78` | primary button, progress, current step | 5.2 / 4.6 |
| `tint-ink` | `#016462` | links, text buttons, selected tab | 7.0 / 6.3 |
| `tint-soft` | `#e0f0ef` | highlighted row | |

**Status.** Always words, with an icon where space allows; never colour alone.

| Token | Text / background | Used for | Contrast |
| --- | --- | --- | --- |
| `ok` | `#17692a` / `#e1f5e6` | representative confirmed | 6.0 |
| `warn` | `#6b4c00` / `#fff0b8` | representative missing; past-year banner | 6.9 |
| `info` | `#4a37a8` / `#ebe7fb` | assigned, not confirmed; purchase stage | 7.2 |
| `bad` | `#a4000a` / `#fde5e7` | time overlap; load error; badges; month on date tile | 6.8 |
| neutral | `label-2` / `fill` | past event | |

**Category colours**, taken from the logo:

| Category | List icon square | Topic circle: background / icon |
| --- | --- | --- |
| Schools | `#027a78` | `#d7eeed` / `#016462` |
| Events | `#c4000b` | `#fff0b8` / `#6b4c00` |
| Purchases | `#a14a00` | `#fde0e2` / `#a4000a` |
| Documents | `#3d6300` | `#e3f2cf` / `#3d6300` |
| Suppliers | | `#fbe6d2` / `#8a3f00` |

Avatars are initials in white on `#027a78`, `#a14a00`, `#047a1a` or `#c4000b`. No photos of people.

**Top wash.** Three soft radial gradients behind the first 460px of the page, full width:
teal `rgb(1 164 174 / .28)`, yellow `rgb(253 206 3 / .30)`, green `rgb(5 168 34 / .10)`.

## 3. Type

```css
font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Hebrew", Heebo, system-ui,
             "Segoe UI", Arial, sans-serif;
```

Apple's font first, Heebo elsewhere (D-007). In practice:

| Where | Hebrew | Digits and punctuation |
| --- | --- | --- |
| Safari engine on a Mac, with an iPhone screen profile (checked) | Apple | Apple |
| Chrome on a Mac (checked) | Heebo | Apple |
| A real iPhone (expected, same engine; not tested) | Apple | Apple |
| Windows, Android (expected; not tested) | Heebo | Heebo |

Check wrapping and widths with both: the two fonts differ most on digits and Latin text.

| Style | Size, weight | Use |
| --- | --- | --- |
| Large title | 34px, 700, line 1.15 | page title |
| Section title | 22px, 700 | above each list; sheet title |
| Headline | 20px, 700 | item name inside a card |
| Body | 17px; 600 for row titles | rows, buttons, inputs |
| Subhead | 15px, 400 to 600 | row details, lead, chips, compact buttons |
| Footnote | 13px | host line, group date, notes |
| Caption | 12px, 600 or 700 | tab labels, pills; nothing is smaller |

Sizes are in `rem` so the reader's text size applies. Line height 1.45; Hebrew paragraphs 1.55. Inputs are
17px: below 16px, iOS Safari zooms the page on focus.

## 4. Layout and sizes

- Page gutter 16px (24px from 1024px). 22px between sections.
- Column width: 440px on phones, 720px from 768px, 1040px from 1024px.
- From 1024px, two columns that still read in page order: page head and "needs attention" span both; schools,
  purchase and bylaws in the first column; events and the suppliers button in the second.
  **While sections have no data (D-018):** the page head spans both; the leadership is the first column; the
  suppliers button and the "בקרוב באתר" card are the second. Each column is its own flex stack, so neither leaves
  a hole.
- **Radii:** card 26; buttons, chips and capsules fully round; tab bar 34; menu 34; search sheet 38; date tile
  14; icon square 9.
- **Sizes:** touch targets at least 44px; list row at least 60px; primary button 50px; icon square 32px;
  avatar 40px; topic circle 52px; date tile 52px wide. Purchase step bar 4px high, quantity bar 10px, so the two
  never read as the same thing.
- Top bar and tab bar are sticky. Reserve scroll padding (76px plus safe area at the top, 104px at the bottom)
  so a focused control is never hidden.
- Respect `env(safe-area-inset-*)`.
- **Large text on a narrow screen** (`max-width: 19rem`, which follows the reader's font setting): the top bar
  and tab bar stop floating, and the tab bar wraps.

## 5. Glass

```css
.glass {
  background: rgb(255 255 255 / var(--glass-a));
  backdrop-filter: blur(40px) saturate(190%);   /* also -webkit- */
  box-shadow: 0 0 0 .5px rgb(0 0 0 / .15), 0 4px 16px rgb(0 0 0 / .09),
              inset 0 1px 1px rgb(255 255 255 / .95), inset 0 -1px 1px rgb(255 255 255 / .65);
}
.glass::after { /* 1px rim: white at two opposite corners, faint between, shown with a mask */ }
```

| Surface | White opacity | Blur |
| --- | --- | --- |
| Top bar controls, year button, tab bar | `--glass-a` .66 (user range .54 to .94) | 40px |
| Menus | .84 | 40px |
| Search sheet | .86 | 44px |
| Fade under the top bar once scrolled | page colour .94 to 0 | 14px |

- Glass is used on the surfaces above and nowhere else.
- **Never below .54:** tab labels would stop meeting 4.5:1 over dark content.
- **No glass on glass:** the selected-tab pill and the rows inside popups are near-solid fills.
- Fallbacks: without backdrop blur, controls go to .97; with reduced transparency or increased contrast,
  surfaces are solid, the wash and rim are removed and controls get an outline.

## 6. Motion

- Spring `cubic-bezier(.34, 1.28, .64, 1)`; sheet `cubic-bezier(.32, .72, 0, 1)`.
- Press: scale .93 (.975 for large buttons) in 80ms, release over .4s. List rows tint instead.
- Selected-tab pill .5s; segmented thumb .45s; menu .38s growing from .45 with a .18s fade; sheet .46s; row
  highlight .35s.
- Animate only `transform` and `opacity` (D-004).
- A popup leaves the way it came.
- Reduced motion: no animation or transition, no moving highlight, no pause button.
- Anything that moves on its own can be paused, and stops on hover, focus and a hidden tab.

## 7. Components

| Component | Anatomy | Behaviour |
| --- | --- | --- |
| Top bar | Logo in a round glass button at the start; one glass capsule at the end with notifications (number badge) and "⋯" | Clear at the top. After the large title scrolls away: fade, compact title and school year in the middle |
| Page head | Large title, organisation line, year button (glass, up-down chevrons), short lead, topic shortcuts (circle icon and one or two words) | Shortcuts jump to their section and wrap |
| Section | Title on the grey page, optional count, optional "all" link at the end; white card below | |
| List row | Icon square or avatar, title, detail, chevron | The whole row is the link. Hairline between rows, inset past the icon |
| Needs attention | List rows, nearest date first; red count | Not shown until events or purchases exist (D-018) |
| Schools and chairpersons | Initials avatar, school, "יו״ר הוועד: …"; footer with pause and "all schools" | A soft highlight moves down the list every 3.2s. Placeholder until the real animation is designed (D-008) |
| Events | Segmented "קרובים / קודמים"; type chips with counts; result line; date header; event rows | Chips wrap. A chosen type offers its own calendar (F07). Home shows up to 3 |
| Event row | Date tile (month in red, day), type, title, one line with time and place (`19:00 · place`), status pills | |
| Open purchase | Stage pill ("שלב 2 מתוך 6"), name, deadline, six-part step bar and next step, quantity bar, schools joined, price rows, primary button, one-line note | Estimated and negotiated prices are separate rows |
| Bylaws | One row with the publisher named | |
| Suppliers button | Full-width teal capsule with icon, name and one line | |
| "בקרוב באתר" card (D-018) | Section title, one card, a 60px row per topic without data: icon square in the topic's colour, title, one line, no chevron | Keeps the topic's id (`schools`, `events`, `bylaws`, purchase) so old links land; a row becomes its real section once data exists |
| Back button (sub-pages) | Round glass button at the top bar's start, same size as the logo button, chevron toward the start | Named by its destination ("ספקים"); on vendor sub-pages only |
| Tab bar | Floating glass capsule: בית, בתי ספר, אירועים, ספקים, חיפוש. Filled 24px icons, 12px labels | A pill sits behind the section being read and slides between tabs (`aria-current`) |
| Menu | 272px glass panel; "⋯" has three quick actions (ועדים ובחירות, מסמכים, לוח בקרה) then רכישות קבוצתיות and כניסת מנהלים; the year menu has a checkmark. As in iOS 27, rows of one group have no hairline between them; a hairline only separates groups | Grows from the control that opened it, stays on screen, flips above if needed. Focus starts on the chosen year or the first row, never on the panel |
| Search sheet | Grabber, title, close, search field with a 44px clear button, result count, result rows | Drag down to close, with button, outside tap and Esc as alternatives. Choosing a result moves focus to its section |
| Buttons | Primary: teal capsule. Gray: `fill` with `tint-ink` text. Plain: `tint-ink` text | The label says what happens |

## 8. States and behaviour

Every section that loads data (needs attention, schools, events, purchase) has all of these. A count shows only
while its list shows.

| State | Shows |
| --- | --- |
| Content | the list |
| Loading | skeleton blocks, `aria-busy`, a hidden status message |
| Empty | icon, what is empty, one sentence, a next step |
| Error | red icon, what failed, "טעינה מחדש"; retry affects that section only |
| Past year | what is archived, with a link where there is somewhere to go |

- A filtered list with no match says so and offers "ניקוי הסינון".
- The result line states what is shown: "מוצגים 3 מתוך 5 אירועים קרובים".
- Period, event type and school year are kept in the address, so Back, reload and shared links keep the view.
- A past year shows a banner at the top with a way back; it is read-only.
- Popups close with Esc and an outside tap, and return focus to what opened them.

## 9. Hebrew, content and formats

- `lang="he" dir="rtl"`; logical properties only.
- Dates in `he-IL`, `Asia/Jerusalem`. Group header "יום שלישי, 15 בדצמבר 2026"; short form 06.12.2026; times on
  the 24-hour clock.
- Money in ₪. A missing value reads "טרם נקבע" and is never filled in.
- Singular has its own phrase: "אירוע קרוב אחד", not "1 אירועים".
- Representative status: "נציג מאושר", "חסר נציג", "נציג משובץ, טרם אושר". Also "חפיפה בזמנים" and "התקיים".
- Search treats `'` and `׳`, and `"` and `״`, as the same.
- The home shows representatives' names and positions only; contact details stay restricted (PRD §2). The home
  also shows the citywide leadership (names and positions) right after the intro (D-015).

## 10. Accessibility requirements

The full list is `uiux/ux-checklist.md`. This design depends on:

- Text contrast 4.5:1 or better, **measured over what is really behind it**, glass included.
- Visible focus (3px outline); a skip link; headings that follow rank.
- Targets of 44px or more; a tap or key alternative for every gesture.
- Announced result counts and status changes; names on icon-only buttons.
- No information carried only by colour or animation.
- Checked widths: 320, 375, 768, 1024 and 1440px, and text at 200%.

## 11. Building it (proposal)

Not yet approved; confirm when the project is scaffolded.

```css
@theme {
  --color-page: #f2f2f7;      --color-card: #fff;
  --color-label: #1c1c1e;     --color-label-2: #48484a;   --color-label-3: #636366;
  --color-tint: #027a78;      --color-tint-ink: #016462;  --color-tint-soft: #e0f0ef;
  --color-separator: rgb(60 60 67 / .2);
  --color-fill: rgb(118 118 128 / .12);                   --color-fill-2: rgb(118 118 128 / .08);
  --color-ok: #17692a;        --color-ok-bg: #e1f5e6;     --color-warn: #6b4c00;   --color-warn-bg: #fff0b8;
  --color-info: #4a37a8;      --color-info-bg: #ebe7fb;   --color-bad: #a4000a;    --color-bad-bg: #fde5e7;
  --radius-card: 26px;        --radius-menu: 30px;        --radius-sheet: 38px;
  --ease-spring: cubic-bezier(.34, 1.28, .64, 1);         --ease-sheet: cubic-bezier(.32, .72, 0, 1);
}
```

Font (D-007):

```ts
// app/layout.tsx
import { Heebo } from 'next/font/google'
const heebo = Heebo({ subsets: ['hebrew', 'latin'], variable: '--font-heebo', preload: false })
// <html lang="he" dir="rtl" className={heebo.variable}>
```

```css
@theme inline {
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Hebrew", var(--font-heebo),
               system-ui, "Segoe UI", Arial, sans-serif;
}
```

- `preload: false` matters: preloading would make iPhones download a font they never draw.
- Map the colour tokens to shadcn/ui's theme variables, and make `glass` one shared utility so every screen
  matches.
- Likely primitives: menu for the two menus, dialog or drawer for search, toggle group for the period and type
  controls, progress for the purchase bar. Check the Base UI variants when scaffolding.
- Let the primitives position menus and the tab pill logically. The mock computes physical coordinates in its
  own script, which D-004 does not allow in the app.
- Real search must cover what PRD §5 lists (schools, representatives, suppliers, documents, with filters) and
  apply the same permissions as the screens. The mock searches sample schools, events, bylaws and one purchase.
- Add an automated contrast check over glass; reading CSS colours is not enough.

## 12. Not verified and not designed

**Not verified**

- Never tried on a real iPhone. Fonts were checked with a Safari-engine test browser and Chrome on one Mac.
  Blur was seen only in Chrome's engine. VoiceOver, the keyboard over the search
  sheet, scrolling smoothness and battery cost are untested.

**Not designed**

- The schools and representatives animation: Fable designs it when the section is built (D-008, brief in
  `flow.md` §4).
- Dark mode; every screen other than the information home; the admin area, including its password screen and access-denied states (D-010).
- More than about six event types: wrapped chips get tall and need another control.
- What "חפיפה בזמנים" overlaps with (PRD).
