# UI/UX Rules

- [`ux-checklist.md`](ux-checklist.md): the review and development checklist (UX-01 to UX-44), an
  unchanged copy of `~/Desktop/devRules/AI-UX-CHECKLIST.md` taken 2026-12-01. Keep project-specific rules
  in this file so the checklist can be re-synced.

Apply the checklist while building a feature, not only in review. `../PRD.md` wins over both files.

- [`../design.md`](../design.md): the interface specification (colour, type, glass, components, states).

> **D-010 (2026-12-02):** the site is public and only the admin changes data. The role and permission lines
> below apply only as visitor and admin. **D-014:** the site is intended to provide public information.
> **D-016:** the vendors list can be edited by anyone, with update history stored in the database.

## Project branding

- **Selected logo.** Use [Layered Acrylic](logos/3d-layered-acrylic.png) for the platform. The Hebrew wordmark reads `ועד ההורים העירוני` and `נתניה`.
- **Asset.** The 3D logo is a PNG with a white background.

## Project scope

- **Language:** Hebrew only, RTL. UX-37 always applies. Dates are Asia/Jerusalem.
- **Layout:** design the Hebrew RTL phone view first, beginning at 320 and 375px. Adapt that reading order, content, and controls for tablet and desktop. Verify UX-41 at 320, 375, 768, 1024 and 1440px.
- **Accessibility:** keyboard navigation, labels, contrast and validation messages (PRD §5).
- **States:** empty, loading, error and permission-denied, each with a clear Hebrew message. Restricted
  records must not leak through search, export or attachments, including through messages and counts.
- **Navigation:** Information Home, Schools, Committees & Elections, Suppliers, Group Purchasing, Event
  Calendars, Documents, Administration (authorized roles only), with direct links to each event-type
  calendar and school profile. Link the operational dashboard from Home.
- **Roles to review:** system administrator, citywide committee administrator, school chairperson,
  committee representative, plus an expired member and a user from another school.

## Home page design acceptance

- Start on one information page. In the first phone viewport, readers can see who the guide serves, what it contains, and a way into the material.
- Keep topic descriptions and official references in the page's reading flow. Name the publisher beside each external reference. Keep internal material scoped to the reader's permissions.
- Check at 320px that Hebrew wraps naturally, links can be tapped or focused, and the full page can be read with vertical scrolling. Preserve the content and destinations when the layout expands.
- Follow the home flow in PRD §4 and [`../flow.md`](../flow.md): schools and chosen representatives (animated, with a static list when reduced motion is on), events, municipal committee bylaws, then a vendors button. The page also shows live data (D-003). Animation never holds information that is missing elsewhere on the page.
- The chosen design is [`mockups/design-c-ios27.html`](mockups/design-c-ios27.html) (D-006, D-012); its specification is [`../design.md`](../design.md). The other directions, including the three citywide dashboard directions, were removed on 2026-12-02 and stay in git (`git show 5721d6f:docs/uiux/mockups/<file>`).

## Critical journeys (PRD §7.6)

1. Record election winners and replace a member without losing history.
2. Add a recommended supplier and review it.
3. Compare historical quotes and actual prices.
4. Aggregate a multi-school purchase and confirm commitments.
5. Create a custom graduation event type and coordinate attendance across schools.
6. Switch academic year and verify history and access.
