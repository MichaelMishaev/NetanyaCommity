# Design

The specification of the platform's interface. The look was approved by the owner on 2026-12-02
(`decision.md` D-006).

- **Reference build:** [`uiux/mockups/design-c-ios27.html`](uiux/mockups/design-c-ios27.html). If a value here
  disagrees with the mock, the mock is what was approved: fix this file. The mock was redrawn on 2026-12-03 for D-019 and
  D-020 (masthead, leadership card, "מהכיתה ועד העיר", bylaws card, vendors card, motion); those parts wait for the
  owner's approval, the rest is as approved in D-006. The bylaws page (`/bylaws`) has no mock: the app is its
  reference.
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
5. **One action colour.** Blue (`tint`, the deep version of the logo's blue figure, D-023) on a control means "you can act here". Other colours mark categories and status.
   The home's colour comes from the logo's palette, as decoration and soft fills (D-022); it has no solid surface
   beyond its buttons (D-051).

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
| `tint` | `#0a6f96` | primary button, progress, current step | 5.6 / 5.1 |
| `tint-ink` | `#084f6d` | links, text buttons, selected tab | 8.9 / 8.0 |
| `tint-soft` | `#dff0f8` | highlighted row | |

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
| Schools | `#0a6f96` | `#d6ecf6` / `#084f6d` |
| Events | `#c4000b` | `#fff0b8` / `#6b4c00` |
| Purchases | `#a14a00` | `#fde0e2` / `#a4000a` |
| Documents | `#3d6300` | `#e3f2cf` / `#3d6300` |
| Suppliers | | `#fbe6d2` / `#8a3f00` |

Avatars are monograms on the logo's colours (D-022): the ink of a hue on its soft fill with a rim, taking the
six hues in turn down a list; the colour only tells neighbours apart. The first member of a committee is white on
`tint` inside a white ring and the logo's yellow ring. No photos of people.

**The logo's palette (D-022).** The owner asked for "colors similar to logo" in place of D-019's deep teal, then found green dominating (D-023): the action colour moved from teal to blue,
the title went black, and green and lime stay only in small accents. The
bright colour is decoration only (arcs, ribbon, rims); text goes on the soft fill, in the ink of the same hue or in
`label`.

| Hue | Bright | Soft / ink | Ink on soft | From the logo |
| --- | --- | --- | --- | --- |
| `sky` | `#14b1cc` | `#dcf3f8` / `#06586a` | 7.0 | first figure |
| `leaf` | `#12a52b` | `#ddf3e1` / `#0a5c18` | 7.0 | second figure |
| `lime` | `#b4d512` | `#eff7cf` / `#445200` | 7.7 | third figure |
| `sun` | `#fdd30a` | `#fff4bf` / `#6b4c00` | 7.1 | fourth figure and the ring |
| `amber` | `#f6860f` | `#fde8d2` / `#8a3f00` | 6.3 | fifth figure |
| `coral` | `#ee1c25` | `#fde2e3` / `#a4000a` | 6.7 | the waves and "נתניה" |

- **Masthead:** white. In its end corner, the five bright hues as concentric arcs, centred on the corner, over a
  faint `hero-glow` (`rgb(253 206 3 / .30)`); the same five as a 60×4px ribbon. No text reaches the arcs: 84px
  radius on phones, 140px from 768px. Title in `label` (D-023); in the organisation line the organisation is
  `tint-ink` and the city is `events` red (6.3).
- **Where the hues go:** topic shortcuts (sky and sun), the four number tiles (sky, sun, amber, coral), and, as
  small accents, the monograms and the five ladder nodes in the logo's order. No large surface is green or lime (D-023).
- **Vendors shelf (D-051):** each type tile takes its type's stored hue: the soft fill, a rim, and the hue's ink for the
  icon and count.

**Top wash.** Three soft radial gradients behind the first 460px of the page, full width:
teal `rgb(1 164 174 / .28)`, yellow `rgb(253 206 3 / .30)`, green `rgb(5 168 34 / .10)`.

## 3. Type

```css
font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Hebrew", Heebo, system-ui,
             "Segoe UI", Arial, sans-serif;
```

Apple's font first, Heebo elsewhere (D-007). One exception: the names in the leadership section are set in Frank Ruhl
Libre (D-049). In practice:

| Where | Hebrew | Digits and punctuation |
| --- | --- | --- |
| Safari engine on a Mac, with an iPhone screen profile (checked) | Apple | Apple |
| Chrome on a Mac (checked) | Heebo | Apple |
| A real iPhone (expected, same engine; not tested) | Apple | Apple |
| Windows, Android (expected; not tested) | Heebo | Heebo |

Check wrapping and widths with both: the two fonts differ most on digits and Latin text.

| Style | Size, weight | Use |
| --- | --- | --- |
| Display | 44px, 700, line 1.1 | the home's title from 768px |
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
- From 1024px, two columns that still read in page order: page head spans both; leadership, events (D-028)
  and schools in the first column ("מהכיתה ועד העיר" is hidden, D-034); the purchase, bylaws and vendors shelf in the second.
  **While sections have no data (D-018, D-020):** the page head spans both; the leadership is
  the first column (the people); the bylaws, the vendors shelf and the "בקרוב באתר" card are the second
  (the documents). Each column is its own flex stack, so neither leaves a hole.
- **Bylaws page:** one reading column, 720px at most from 1024px, so a line of legal text stays readable.
- **Radii:** card 26; masthead 34; topic shortcut 20; buttons, chips and capsules fully round; tab bar 34;
  menu 34; search sheet 38; date tile 14; icon square 9.
- **Masthead (D-019):** up to 440px wide it runs edge to edge and slides under the top bar (64px plus the safe
  area), with only its lower corners rounded; wider, it is a card below the top bar. With large text on a narrow
  screen it stays below the bar. The shortcuts hang 28px below its lower edge.
- **Sizes:** touch targets at least 44px; list row at least 60px; primary button 50px; icon square 32px;
  avatar 40px (56px for a committee's first member); topic shortcut 56px or taller; ladder node 36px; number tile
  radius 14; date tile 52px wide. Purchase step bar 4px high, quantity bar 10px, so the two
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
| Install sheet (D-021) | .86 (`--glass-sheet-a`) | 40px |
| Fade under the top bar once scrolled | page colour .94 to 0 | 14px |

- Glass is used on the surfaces above and nowhere else.
- **Never below .54:** tab labels would stop meeting 4.5:1 over dark content.
- **No glass on glass:** the selected-tab pill and the rows inside popups are near-solid fills.
- Fallbacks: without backdrop blur, controls go to .97; with reduced transparency or increased contrast,
  surfaces are solid, the wash and rim are removed and controls get an outline.

## 6. Motion

- Spring `cubic-bezier(.34, 1.28, .64, 1)`; sheet `cubic-bezier(.32, .72, 0, 1)`; swell `cubic-bezier(.77, 0, .175, 1)`.
- Press: scale .93 (.975 for large buttons) in 80ms, release over .4s. List rows tint instead.
- Selected-tab pill .5s; segmented thumb .45s; menu .38s growing from .45 with a .18s fade; sheet .46s; row
  highlight .35s.
- Animate only `transform` (including `translate` and `scale`) and `opacity` (D-004).
- **Home (D-019), all in CSS:**
  - *On load, once:* the masthead's ribbon, organisation line, title, lead and shortcuts rise 16px and fade in,
    70ms apart, .72s each; the arcs open ring by ring from .72 over 1.2s, innermost first, 90ms apart. The cards
    below follow in the same order. The vendors tiles rise on scroll like other rows (D-051).
  - *Always (D-024):* every 6s a swell runs outward through the masthead's arcs: each ring grows to 1.06 and settles
    (swell curve, .72s up, 1.08s back), 140ms after the ring inside it. The first starts 1.4s after load. At 1.06 a
    ring still stops short of the next, and the arcs and the logo mark are the only things on the page that keep moving.
  - *The logo mark (D-026), every page:* on load its figures and waves unfold in turn. Then, on the arcs' 6s beat,
    each figure leans out to 1.12 from where they meet, in its arc's order, and the waves sway. It stops under a
    pointer or focus. With the arcs, it is the only thing that keeps moving.
  - *While scrolling:* each list row rises as it enters, finishing 140px above the screen's bottom edge, clear of
    the tab bar, except in the leadership, whose members never fade, so every name is readable at all times (D-033); the bylaws' number tiles do the same. The line of "מהכיתה ועד העיר" draws downward rung by rung.
    The masthead's rings drift up as it leaves.
  - Keyframes name the hidden state only, so the resting state is the finished one. With reduced motion, in print,
    without scroll timelines (Firefox) or without JavaScript, everything is simply there.
  - **No scroll-linked light behind text.** A band tied to scrolling can stop behind a line and lowers its
    contrast for as long as it rests (measured: 3.97:1 on the former vendors card). Scroll-linked decoration must be
    darker than the surface.
  - A view timeline is inset by the page's `scroll-padding` unless told otherwise; the home sets `0px`.
- A popup leaves the way it came.
- Reduced motion: no animation or transition, no moving highlight, no pause button.
- Anything that moves on its own can be paused, and stops on hover, focus and a hidden tab.

## 7. Components

| Component | Anatomy | Behaviour |
| --- | --- | --- |
| Top bar | The logo's mark (figures and waves, no name: `public/logo-mark-layers.webp`) filling a 52px round glass button at the start (D-025), lightly moving (D-026); one glass capsule at the end with the download (install) icon and "⋯"; no notifications bell (D-026). In the app, on the home, the end holds "⋯" (D-035: round, drawn 32px with a 44px touch area, opening the Menu with כניסת מנהל only) and, beside it, the install capsule (D-021): drawn 32px tall with a 44px touch area (D-025), install icon in `tint-ink` and "התקנה" in 13px `label` | Clear at the top. After the large title scrolls away: fade, compact title and school year in the middle; the install capsule shrinks to a round icon. It shows only where the device can install the site and not inside the installed app. Inside the installed app a "שיתוף" capsule of the same shape takes its place (D-048) |
| Page head (masthead, D-019, D-022) | On a white surface with the logo's arcs in its end corner: the logo's ribbon, organisation line (organisation · city · school year, plain text; organisation blue, city red), large black title, short lead. On its lower edge, the topic shortcuts: soft logo-coloured controls with a white icon circle and one word (הנהגה, תקנון) | Shortcuts jump to their section; two share a phone's width with the icon above the word, beside it from 768px, and stacked with large text on a narrow screen. The year button (glass, up-down chevrons) returns when the year is a menu |
| Leadership (D-019, D-049) | Section title and count; a certificate of honour: cream card (`cream`, `cream-glow` at the head) in a double gold frame, the logo drawn simply, the first member in the admin's order in a 72px medallion (white on `tint`, white ring, yellow ring), name 28px, position in `tint-ink` with its role icon; the logo's waves; then the others centred: a shield in the logo's colours in turn with the role icon, name, position. Two to a row from four members after the first; an odd count ends with three on a row. Names in Frank Ruhl Libre 700 (this section only) | Rows are not links. The order is the admin's; the page does not name a chairperson beyond the position text. Icons and colours are decoration: the icon follows words in the position, with a neutral one otherwise. Every name shows whole and nothing fades with scrolling. Once on load: the medallion pops, members rise 80ms apart, a light goes twice round the ring (done within 5s) |
| Section | Title on the grey page, optional count, optional "all" link at the end; white card below | |
| List row | Icon square or avatar, title, detail, chevron | The whole row is the link. Hairline between rows, inset past the icon |
| Schools and chairpersons | Initials avatar, school, "יו״ר הוועד: …"; footer with pause and "all schools" | A soft highlight moves down the list every 3.2s. Placeholder until the real animation is designed (D-008) |
| Events | Segmented "קרובים / קודמים"; type chips with counts; result line; date header; event rows | Chips wrap. A chosen type offers its own calendar (F07). The home shows a month calendar with the selected day’s events (D-045) |
| Event row | Date tile (month in red, day), type, title, one line with time and place (`19:00 · place`), status pills | |
| Open purchase | Stage pill ("שלב 2 מתוך 6"), name, deadline, six-part step bar and next step, quantity bar, schools joined, price rows, primary button, one-line note | Estimated and negotiated prices are separate rows |
| "מהכיתה ועד העיר" (D-020; hidden from the home, D-034) | Section title; one card: a line saying it is a summary, then an ordered ladder of the five institutions. Each rung: a 36px numbered node, the name, a chip for where it sits (בכיתה, בבית הספר, בעיר), one line. The nodes take the logo's five colours in its order, and the last has the monogram's yellow ring. Under a hairline, links to the two chapters it summarises | The joining line draws as the reader scrolls. The numbers are decoration: the list is an `ol` |
| Bylaws on the home (D-020, D-041) | Section title; one card with two 60px rows. First: documents square, "קריאת התקנון המלא", the document's name under it, chevron. Second: documents square with the download arrow, "הורדת התקנון", "קובץ PDF, נפתח בלשונית חדשה" under it, no chevron | The first row opens `/bylaws`. The second opens the original PDF on beeri.online in a new tab; its second line says so |
| Bylaws page (D-020) | Back button to the home; the document's name as the title and whose it is; a wrapping row of gray chips, one per chapter; a section and card per chapter with its clauses (teal marker column, 17px text, line 1.6, sub-clauses nested); a note that this is a copy, then the original PDF (gray button) and the source page | Chips jump to their chapter. Markers follow the page's direction. תקנון is the current tab |
| Vendors shelf (D-051) | Section "ספקים" with the count; one card: a line, up to six tiles (the biggest types in their own colours with icon, name and count; "עוד N סוגים" last when more than six), three across, two on a narrow card, six from 560px; then "לכל הספקים" (primary) and "הוספת ספק" (gray) | No tiles with fewer than two types; with no vendors it says the list is empty; a failed read shows no numbers. Tiles rise as they scroll into view |
| "בקרוב באתר" card (D-018) | Section title, one card, a 60px row per topic without data: icon square in the topic's colour, title, one line, no chevron | Keeps the topic's id (`schools`, `events`, `bylaws`, purchase) so old links land; a row becomes its real section once data exists |
| Back button (sub-pages) | 44px round glass button at the top bar's start, chevron toward the start | Named by its destination ("ספקים" on vendor sub-pages, "בית" on the bylaws page) |
| Tab bar | Floating glass capsule with a cool edge highlight: בית, ספקים, תקנון. 24px icons and 12px labels | A blue-tinted pill follows the current destination (`aria-current`). The home tab scrolls to the top from home, and the other tabs open the corresponding public pages. Events are accessible through the home calendar |
| Menu | 272px glass panel; "⋯" has three quick actions (ועדים ובחירות, מסמכים, לוח בקרה) then רכישות קבוצתיות and כניסת מנהלים; the year menu has a checkmark. As in iOS 27, rows of one group have no hairline between them; a hairline only separates groups | Grows from the control that opened it, stays on screen, flips above if needed. Focus starts on the chosen year or the first row, never on the panel |
| Search sheet | Grabber, title, close, search field with a 44px clear button, result count, result rows | Drag down to close, with button, outside tap and Esc as alternatives. Choosing a result moves focus to its section |
| Install sheet (D-021, iPhone and iPad) | Glass sheet, 440px at most, over a `scrim`: grabber, title and round close, the app icon (the logo, rounded as iOS draws it) beside one line, a white card with three numbered steps (32px `tint-soft` number, text, the iOS symbol each step names), a footnote for links opened inside another app | Drag down, close button, outside tap and Esc close it; focus returns to the capsule. No motion with reduced motion |
| Share sheet (D-048, installed app only) | The install sheet's shell: grabber, title and round close, the app icon beside one line, then three full-width 50px buttons: WhatsApp (primary), copy link, and the device's share menu (gray; the last only where the browser has it), with a status line under them | Copying says "הקישור הועתק"; a failure shows the address to copy by hand. Closes as the install sheet does |
| Buttons | Primary: capsule in the action colour. Gray: `fill` with `tint-ink` text. Plain: `tint-ink` text | The label says what happens |

## 8. States and behaviour

Every section that loads data (schools, events, purchase) has all of these. A count shows only
while its list shows.

| State | Shows |
| --- | --- |
| Content | the list |
| Loading | skeleton blocks, `aria-busy`, a hidden status message |
| Empty | icon, what is empty, one sentence, a next step |
| Error | red icon, what failed, "טעינה מחדש"; retry affects that section only |
| Past year | what is archived, with a link where there is somewhere to go |

- After an admin save, a toast "השינוי נשמר" (ok colours, check icon) floats above the tab bar for 3.5 seconds. It
  takes no focus and blocks no taps (D-038).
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
- The bylaws are shown as copied, straight quotes included; only the interface's own text uses `״` and `׳`
  (D-020). A summary of the bylaws says it is a summary and links to the chapter.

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
  --color-tint: #0a6f96;      --color-tint-ink: #084f6d;  --color-tint-soft: #dff0f8;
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

- The D-019 motion was seen in Chromium and in Playwright's WebKit with an iPhone profile, not in Safari on a real
  iPhone. The home's entrance has not been measured for its effect on loading metrics.
- Never tried on a real iPhone. Fonts were checked with a Safari-engine test browser and Chrome on one Mac.
  Blur was seen only in Chrome's engine. VoiceOver, the keyboard over the search
  sheet, scrolling smoothness and battery cost are untested.

**Not designed**

- The schools and representatives animation: Fable designs it when the section is built (D-008, brief in
  `flow.md` §4).
- Dark mode; every screen other than the information home; the admin area, including its password screen and access-denied states (D-010).
- More than about six event types: wrapped chips get tall and need another control.
- What "חפיפה בזמנים" overlaps with (PRD).

## Vendor types (D-042)

- `/suppliers`: heading with "הוספה", search, then type tiles two across (icon above the name below 360px). From
  1024px a side column of types with the vendors grouped beside it. A type with no vendor has no tile.
- A type page lists its vendors with "גם ב:" for their other types.
- A vendor row is a shared `ListRow` in a `List inset="avatar"` card: a monogram of the name (the logo's colours in
  turn, as in the people lists; the colour carries no meaning), the name and the note as the link, with the chevron.
  The monogram sits at the top of the name. Below the link (`below`, outside it): the address when known, the type
  chips, then a call button with the number and WhatsApp for mobile numbers, or "לא צוין טלפון".
  - Phones (320, 375): the part below the link uses the row's full width from its start edge, and call and WhatsApp sit
    side by side, each growing to share the row (a call button alone fills it). At a larger text size they wrap to two
    full-width lines rather than overflow.
  - From 768px: the part below lines up with the name, and the buttons size to their words.
- Each type has a stored icon and one of the six logo hues; a new type gets the vendors bag in amber.
- The new-type question is a bottom sheet of submit buttons over a dimmed page; similar types come first.


## Vendor page

`/suppliers/[id]`: the name, what the vendor gives and the type chips sit together at the top, without field labels.
One card holds the phone and the address as rows of at least 60px; with a phone the whole row dials. A missing phone
or address is said in words and the row opens the edit page. The edit button spans the width below the card, and the
save notice is one slim line.
