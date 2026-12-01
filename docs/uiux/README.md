# UI/UX Rules

- [`ux-checklist.md`](ux-checklist.md): the review and development checklist (UX-01 to UX-44), an
  unchanged copy of `~/Desktop/devRules/AI-UX-CHECKLIST.md` taken 2026-12-01. Keep project-specific rules
  in this file so the checklist can be re-synced.

Apply the checklist while building a feature, not only in review. `../PRD.md` wins over both files.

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
- [Compare the three HTML directions](mockups/citywide-dashboard-designs.html). All three use the same copy, topic summaries, and reference destinations.

## Critical journeys (PRD §7.6)

1. Record election winners and replace a member without losing history.
2. Add a recommended supplier and review it.
3. Compare historical quotes and actual prices.
4. Aggregate a multi-school purchase and confirm commitments.
5. Create a custom graduation event type and coordinate attendance across schools.
6. Switch academic year and verify history and access.
