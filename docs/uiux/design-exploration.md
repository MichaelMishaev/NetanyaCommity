# Design exploration (history)

How the interface design was chosen: references, the discarded directions, and each revision. **The current
specification is [`../design.md`](../design.md);** where this file differs, that one wins.

Written 2026-12-01 and 2026-12-02. It ends with the iOS 27 version (§8), approved on 2026-12-02
(`../decision.md` D-006). Status lines and open items below are as they stood when written.

**Files.** On 2026-12-02 the owner kept only `mockups/design-c-ios27.html` and `mockups/page-layers.html` (D-012).
Every other mockup named below was removed from the folder and can be read with `git show 5721d6f:docs/uiux/mockups/<file>`.

## 1. References

The owner pointed at Luma (iOS, UI elements) and Orb Social (iOS, screens) on Mobbin. I searched Mobbin for
screens of both apps and read the screens it returned. Mobbin's search returns screens, not the "UI elements"
gallery page, so the Luma elements below come from those screens. Mobbin shows left-to-right English apps, so
every item says how it flips for Hebrew.

| Element | Source | What it does | Use here (Hebrew, RTL) |
|---|---|---|---|
| Event row | [Luma home](https://mobbin.com/screens/4e0f5ef3-de35-450a-b8b8-f8e7ac192e6a) | Thumbnail at the start, a tinted status pill overlapping its bottom edge, a small host line, a bold title, meta lines with leading icons, hairlines between rows | The thumbnail becomes a date tile on the right. The pill carries the attendance state (מאושר, משובץ, חסר נציג). The host line carries the event type. |
| Date group header | [Luma calendar](https://mobbin.com/screens/1b35f53f-75e6-48d0-9822-4d9d6f08e17a) | Day in dark text, weekday in grey: "15 July / Wednesday" | "15 דצמ׳ / שלישי" |
| Chip row with counts | same screen | Horizontally scrolling outlined chips such as "Club 10" | One chip per event type with its own calendar (F07). The row scrolls toward the start edge. |
| Capsule control | [Luma upcoming/past](https://mobbin.com/screens/50a15c31-b0e5-481e-8093-26351c32d5b6) | Two-state capsule, white thumb on grey | קרובים / קודמים, with "קרובים" on the right |
| Detail action row | [Luma event](https://mobbin.com/screens/ecba9251-4434-4c20-aadf-28d41ffe5398) | One filled primary button next to equal secondary buttons, a green status line | Event page: confirm attendance, add to calendar, more |
| Floating capsule bar | Luma home | Translucent pill with icon and label tabs | Five destinations, mirrored. "עוד" opens the rest of the PRD §4 destinations. |
| Big-radius cards, round controls, large title with dropdown | [Orb feed](https://mobbin.com/screens/80ed36d6-eb62-459f-8da0-66a026bac7a7) | White 28px cards on a dark page, circular icon buttons, "For You ⌄" | Page title with the academic-year selector: "הנהגת ההורים [תשפ״ז ⌄]" |
| Dashed call-to-action box | [Orb /orb feed](https://mobbin.com/screens/26cc4b10-c785-42ae-b3bd-7b32d3a62d6b) | A dashed rounded box holding meta and one pill button | Open group purchase: estimated price, negotiated price, "הצטרפות לרכישה" |
| Profile header | [Orb profile](https://mobbin.com/screens/1b1759e6-6b4a-4bc1-a4d5-d853b1839fbb) | Circular avatar, name, counts, small uppercase pills, one wide pill button | School header: school name, chairperson, committee counts |
| People list | [Orb following](https://mobbin.com/screens/a87dd898-8f34-4bbc-8aeb-8496bb936c85) | Circular avatar, bold name, grey handle, a count label | Schools and chairpersons. **Initials only, no photos.** |
| Circular action cluster | Orb feed | Round buttons floating at the bottom | Used by option B instead of the capsule bar |

## 2. The three directions

All three use the same Hebrew copy and the same section order. Open them from `mockups/`.

| | File | Takes from | Schools and representatives (animated) |
|---|---|---|---|
| A | `design-a-luma.html` | Luma: flat rows, hairlines, capsule controls, floating capsule bar | A slow marquee of school and chairperson cards |
| B | `design-b-orb.html` | Orb: dark page, big white cards, round buttons, yellow primary, button cluster | Floating avatar bubbles that bob gently, in a dark panel |
| C | `design-c-blend.html` | Both: Orb's big-radius cards around Luma's rows, teal primary, a dot in each logo colour on the topic chips | A swipeable row where a ring and a small lift move from school to school |

The flow order in all three: intro with topic chips, needs attention, schools and representatives, events,
open purchase, municipal committee bylaws, a vendors button. The placement of "needs attention" and "open
purchase" is my choice for the mocks; it is open (`../flow.md`).

## 3. Rules shared by every direction

- **Mobile-first, RTL** per D-004: write for 320px, add upward breakpoints, use logical properties, keep touch
  targets at 44px or more.
- **Status is never colour alone.** Every pill carries text, and topic colours are dots next to a text label.
- **Nothing scrolls sideways** (UX-41): wrap chip groups; no swipe-only carousels.
- **Every live section has loading, empty, error and past-year states**, and shows no count when it shows no list.
- **Anything that moves on its own can be paused**, and the sticky bar never hides the focused control.
- **Animation holds no information that is missing elsewhere.** The animated stage is hidden from assistive
  technology, a plain list of the same schools and chairpersons is always in the page, and with reduced motion
  on the list replaces the animation. Animate only `transform` and `opacity`.
- **No people photos.** Avatars are initials on a colour. The home shows name and position only; contact
  details stay restricted (PRD §2).
- **Missing data is marked** ("טרם נקבע"), never filled in. Estimated and negotiated prices are separate lines.
- **Times** are shown in Asia/Jerusalem.

## 4. Logo palette and tokens

Colours sampled from the selected Layered Acrylic logo. Contrast is against white unless stated.

| Colour | Hex | Contrast | Use |
|---|---|---|---|
| Teal (wordmark) | `#027a78` | 5.18 | Primary, links, text, ring |
| Red (נתניה, waves) | `#fa0e17` | 4.09, fails for small text | Fills only. Use `#c4000b` (6.26) for red text and icons. |
| Yellow (ring) | `#fdce03` | 1.50 | Fill only, with ink `#14211f` on it (11.05) |
| Green | `#05a822` | 3.17, fails | Fill only. Use `#047a1a` (5.52) for text or white-on-green. |
| Orange | `#df6f04` | 3.27, fails | Fill only. Use `#a14a00` (6.01). |
| Lime, cyan | `#bfdd03`, `#01a4ae` | cyan 3.03, fails | Dots and avatar fills only; ink text on cyan is 5.09. |

Semantic token names used in the mocks, to become CSS variables in Tailwind v4 `@theme` (D-004): `bg`,
`surface`, `surface-2`, `text`, `text-2`, `muted`, `line`, `line-2`, `chip`, `primary`, `on-primary`, `link`,
`danger`, `focus`, the pill pairs `ok`, `warn`, `info` and `bad` (text and background each), and the radii
`r-card`, `r-in`, `r-tile`, `r-btn`. Components never use raw colours.

## 5. What was checked

- 320px and 375px: no horizontal overflow on any of the three, and the logo loads.
- Reduced motion on (option B): the animated stage is hidden, the six-item list shows, no animation runs.
- Every text and background pair used in the mocks is at 4.5:1 or better. The tightest is the inactive dock
  label in A at 4.62.
- **Not checked:** tablet and desktop adaptation (the mocks show one phone-width column), a screen reader,
  real devices, and how Hebrew and the heavier animations behave on a slow phone.

## 6. Open

- Look at the iOS 27 version on a real iPhone and choose the glass strength (§8).
- Final font. The mocks use Heebo from Google Fonts for the comparison; production loads a Hebrew-first
  variable font through `next/font`, picked by rendering real copy.
- Token values, once a direction is chosen. They move into the project's theme file.
- The animation for step 1 of the flow. The mocks use plain CSS; the real feature is still to be designed.

## 7. Glass and iPhone feel (D-005)

Applied in `mockups/design-c-ux.html`. A proposal until the owner has seen it. The approved flat version
is `design-c-ux-flat.html`.

- **Where the glass is.** Real backdrop blur only on what floats over moving content: top bar and its buttons,
  tab bar, sheets. Cards use a translucent fill without blur, since the background behind them does not move.
  Rows inside a card are a flat tint, never a second pane of glass.
- **Strength.** `--glass-a`: 0.54 clear, 0.58 regular (default), 0.92 tinted. Tab labels are dark ink; from
  0.54 up they keep 4.5:1 even over black content. Do not go lower.
- **Background.** A pale, fixed gradient in the logo hues, which gives the glass something to pick up.
- **Behaviour.** The large title collapses into the top bar; a lens in the tab bar follows the section being
  read; the period control has a sliding thumb; controls shrink slightly while pressed; sheets leave the way
  they came and can be dragged down. Every drag has a tap or key alternative.
- **Fallbacks.** Solid surfaces when blur is unsupported or the reader asks for less transparency or more
  contrast; no movement with reduced motion. Animate only `transform` and `opacity` (D-004).
- **Type.** The system font first (San Francisco on iPhone), Heebo elsewhere.
- **Not reproduced.** Apple's Liquid Glass also bends the content behind it; this is blur, saturation and a
  lit edge. No haptic feedback. The tab bar does not shrink on scroll.

## 8. iOS 27 version

`mockups/design-c-ios27.html`, built 2026-12-02. Reference:
[MacStories, iOS and iPadOS 27 review, "Design"](https://www.macstories.net/stories/ios-and-ipados-27-review/2/)
(page 2; its screenshots were viewed). Awaiting the owner's look.

**Taken from the reference**

- Solid grey background with white inset lists. Glass only on the controls that float.
- Section titles on the page, above each list.
- Top bar: one round glass item and a grouped glass capsule (notifications, more).
- Tab bar: floating capsule, filled icons, a pill behind the selected tab, search inside the bar.
- Menus that grow from the control that was tapped, with a row of quick actions.
- Glass with stronger diffusion, a darker outer edge and bright highlights, and a slider from clearer to more
  tinted.

**Our own choices:** the logo-colour wash at the top, five round topic shortcuts instead of chips, teal as the
app tint.

**Changed from the earlier versions:** "עוד" moved from the tab bar to "⋯" at the top; search was added (a
sheet over sample data; the real global search must apply the same permissions as screens); the year picker is
a menu instead of a sheet.

**Not copied:** the glass bending what is behind it, the tab bar shrinking on scroll, the extra bar above the
tab bar, haptics, dark mode.

**Sharpened, 2026-12-02** (owner: "sharp this design"; compared at 375px against the review's screenshots):

- Glass and teal buttons: a tighter, lighter shadow (4px / 16px) with a slightly darker .5px edge, closer to
  iOS 27's crisp controls than the earlier 28px drop shadow.
- Menus: no hairline between rows of one group, only between groups, as in the Files context menu in the
  review; corner radius 34.
- Menus put focus on the chosen year or the first row. Before, Chrome focused the scrollable panel itself and
  drew a 3px ring around the whole menu.
- Event rows: time and place share one line, one line shorter per event.
- Purchase card: the six-part step bar is 4px and the quantity bar 10px, so they no longer read as two
  progress bars.

