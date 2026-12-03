# Netanya Parents Committee Platform — Product Requirements Document

Version: 1.0, amended 2026-12-01 (§4 home flow, F08, §9; see decision.md D-003 and flow.md), amended 2026-12-02 (public information, D-014–D-016) | Status: Proposed implementation baseline | Audience: Claude Code and developers

> **Replaced in part (2026-12-02, [decisions D-010, D-014 and D-016](decision.md)).** The site is public and
> is intended to provide public information (D-010, D-014). Visitors read; only the admin, with a password,
> changes data, except the vendors list, which anyone may edit with stored history (D-016). Where this
> document says private, verified representatives, role permissions or per-user actions, these decisions win.

## 1. Product vision
A public information and organizational knowledge platform for Netanya's citywide parent committee (הנהגת ההורים העירונית) and school parent committees, intended to provide public information. Preserve knowledge across academic years, make elected representatives discoverable, reduce repeated supplier searches, enable collective purchasing and coordinate attendance at school events.

The platform is not a social network or a WhatsApp replacement. Initially support Netanya; avoid architectural assumptions that prevent expansion to other municipalities.

## 2. Users and permissions
| Role | Permissions |
|---|---|
| System administrator | Manage system configuration, users, municipalities and access; audit changes. |
| Citywide committee administrator | Manage city schools, committee records, event types, supplier categories, citywide events and attendance assignments. |
| School committee chairperson | Manage own school profile, committee composition, elections, events, supplier engagements and purchasing participation. |
| Committee representative | Read authorized shared data, recommend suppliers, submit reviews, participate in group purchasing and register event attendance. |

The site is public for reading (D-010, D-014). Only the password-protected admin changes data (D-010), except the vendors list, which anyone may add to and edit, with every change stored as history (D-016). Representatives' personal contact details and restricted financial documents stay admin-only (D-014). Enforce permissions server-side, scoped by municipality and school as appropriate. Historical membership does not automatically confer current access. No public parent or supplier accounts in the initial release. Under D-010 only two roles exist in the app: visitor and admin; the roles above are the original proposal.

## 3. Core functional requirements

### F01 — School directory
Maintain all participating schools, with name, address, neighborhood, educational level (elementary, middle, high), school contact details, management contacts, current and past committees, and school-specific documents. Provide search and filtering by educational level and neighborhood. School detail pages link to elections, committees, supplier history and events.

Acceptance: authorized administrators can create/edit schools; users can browse and filter; historical records remain accessible after school details change; duplicates are prevented or flagged.

### F02 — Committee directory
Record each school's elected chairperson, deputy, other representatives and representatives to the citywide committee. Store name, authorized contact details, position, responsibilities, academic year and active/former status. A person may hold multiple roles or represent multiple schools. Support citywide committee composition as well as school committees. Preserve membership history and changes during the year.

Acceptance: users can identify current and previous representatives for any school and academic year; authorized changes preserve effective dates and history; former members lose current privileges unless independently authorized.

### F03 — Election history
Record election date, school or citywide committee, academic year, elected candidates/winners, elected positions, results and supporting protocols. Record midyear resignations, replacements and effective dates without overwriting original results. This is an election record system, not an electronic voting system.

Acceptance: authorized users can record election results; view historical winners and committee composition; attach supporting documents; record subsequent changes while retaining original results.

### F04 — Recommended supplier directory
Only suppliers recommended by a verified committee representative may be added. Reviews, ratings and feedback are permitted, including critical feedback about actual experience. Supplier profiles include business name, description, configurable service categories, contact details, website, recommending schools, service history, historical prices, quotations, reviews and last recommendation date. Multiple schools can recommend the same supplier. Prevent duplicate listings; allow authorized correction or archival. A recommendation is not an endorsement by the municipality.

Example categories: gifts, souvenirs, event production, school clothing, transportation, catering, photography, printing, educational workshops, entertainment, security, cleaning, equipment and maintenance.

Open vendors list (D-016): the vendors list is public and anyone may add and edit entries, with stored change history. The entries the owner supplied have no recommending school, so for now a vendor can exist without a school-linked recommendation; the recommendation and review rules for the open list are still open.

Acceptance: a new supplier requires a school-linked recommendation; existing suppliers can receive additional recommendations; users can filter by category and recommending school; verified representatives can leave reviews tied to their own actual experience; review authorship and date are retained. Do not automatically remove a supplier solely because of a negative review; moderation/removal policy requires confirmation.

### F05 — Supplier engagement history and price comparison
Record school, academic year, supplier, service/product, quantity, unit price, total price, currency, service date, quotation/invoice attachments, recommendation and linked review. Distinguish quotes from final paid prices and record whether tax is included or unknown. Allow comparisons by supplier, service, school and year. Display quantity and date alongside prices so users can assess comparability. Default currency ILS; do not infer missing prices or tax status.

Acceptance: authorized school users can record engagements and upload supporting documents; users with access can compare historical prices; restricted documents remain protected; missing data is explicitly marked.

### F06 — Group purchasing
Allow schools to create shared procurement opportunities and aggregate demand for products or services. Store initiator, product/service, category, proposed supplier (optional until selected), estimated price, minimum quantity, participating schools, requested quantities by school, registration deadline, final negotiated price, documents and status.

Workflow: Draft → Open for participation → Negotiation → Awaiting confirmation → Confirmed → Completed; allow cancellation with reason. Schools join, change quantities before deadline, and confirm their final commitment. Show aggregate quantities, minimum quantity progress and participating schools. Keep estimates separate from final negotiated prices. Notify affected participants of significant changes. No automated payment processing or binding supplier contracts in initial scope.

Acceptance: multiple schools can join one purchase; aggregate totals update correctly; school representatives cannot alter other schools' participation without authorization; deadline and status rules are enforced; commitments are explicitly confirmed; completed/cancelled records remain searchable.

### F07 — Shared event calendars by event type
Event types are administrator-configurable entities, each with its own dedicated citywide calendar spanning all relevant schools. This is a central product requirement: a calendar must be accessible directly by event type, not merely as a generic calendar with event labels.

Examples: Grade 6 graduation ceremonies, Grade 9 graduation ceremonies, Grade 12 graduation ceremonies, committee elections, committee meetings, school open days, school community events and citywide activities. Administrators can add new event types without code changes.

Example workflow: a citywide administrator creates the Grade 6 Graduation Ceremonies calendar; each elementary school enters its ceremony date and details; citywide representatives view all ceremonies in that calendar and coordinate who will attend. The calendar highlights overlapping ceremonies and events with no confirmed citywide representative.

Event fields: event type, hosting school (optional for citywide events), academic year, title, date, start/end time, location, contact person, description, status, attendance records. Store times consistently and display in Asia/Jerusalem. Support month and chronological list views, combined calendars and filters by school, educational level and year. Representatives can register attendance; authorized administrators can assign representatives; distinguish intended, assigned, confirmed, declined and cancelled attendance. Detect time overlaps when sufficient timing information exists. Export to external calendars (ICS); notify participants of upcoming events and changes.

Acceptance: creating an event type creates a directly accessible dedicated calendar; events from different schools of the same type appear together; unrelated types do not appear there; combined calendar displays authorized events across types; representative assignments and coverage gaps are visible; overlapping events are flagged; changed or cancelled events are reflected in the system and notifications. Calendar categories are not hardcoded.

### F08 — Document repository
Store committee regulations, Ministry of Education circulars, election and meeting protocols, contracts, quotations, official letters, templates and municipal guidelines. The city committee's bylaws (תקנון ועד עירוני) belong here and are presented on the home page (§4). Support configurable categories, title, description, upload date, uploader, academic year, access scope and links to schools, committees, suppliers, purchases or events. Preserve document history and protect private files from unauthorized direct access.

Acceptance: users can upload, search, filter and download authorized documents; permissions apply to both metadata and file retrieval; documents remain available after committee turnover.

### F09 — Annual handover
Create academic-year records, archive outgoing committee composition, register newly elected representatives, update access, preserve supplier recommendations and reviews, documents, events and previous activities, and maintain unfinished purchasing activities across years without duplication. Allow authorized historical browsing. Do not automatically grant new users access to unrelated private material.

Acceptance: opening a new academic year does not delete prior data; new representatives can access permitted shared knowledge; expired memberships cease to authorize current changes; ongoing purchases remain intact; historical committee records remain unchanged.

## 4. Information home, dashboards and navigation

Home is one Hebrew RTL information page for citywide and school committee representatives. It is the public first page of the site (D-010, D-014). Introduce the committee workspace in plain Hebrew, then let a reader find a topic or follow a reference on the same page. Design the phone layout first, then adapt it to tablet and desktop.

The home page covers schools, committees and election history, suppliers, group purchasing, event calendars, and documents and handover. Each topic has a descriptive label and a short explanation. Give official external references a clear publisher and destination. Internal links use the reader's existing school, municipality and role permissions.

Home flow (owner direction, 2026-12-01; order and status are tracked in [flow.md](flow.md)). Right after the introduction comes the citywide leadership section, titled "הנהגת ההורים העירונית" (F02, citywide committee composition): names and positions, read from stored data that the admin can edit (D-015). Then the home presents these sections in this order. Each maps to existing features; none adds scope. Sections with no data yet show their designed empty states; they are neither hidden nor filled with invented data (D-015).
1. **Events** (F07). Upcoming events, with a direct link to each event-type calendar. The admin enters them (D-028).
2. **Schools and chosen representatives** (F01, F02, F03). Each school with the chairperson of its parents committee, presented with animation. The animation never holds information that is missing elsewhere: with reduced motion on, the same schools and representatives appear as a plain static list. Show the school name and the representative's name and position only; contact details stay restricted (§2).
3. **Municipal committee bylaws** (תקנון ועד עירוני) (F08). A place for the city committee's bylaws, using the data now published at https://beeri.online/he/municipal-bylaws, to be fetched when this section is built. Name the publisher beside it, as for every external reference above.
4. **Vendors** (F04, F05). A button to the supplier area.

Live data on the home (decision D-003): the home also shows upcoming events and open group purchases, computed from authorized real data with missing values marked as missing. This amends the earlier description of the home as a reading-only page; the operational dashboard stays a linked destination. Where "open purchases" sits relative to the four sections above is not decided. There is no "needs attention" section: pages show what the admin entered, and no scheduled job runs (decision D-027).

Home acceptance: on a 320px phone a reader can identify the audience and purpose, find a topic and reach an official reference without horizontal scrolling or opening a menu. Keep the same information and references available at larger widths.

Primary destinations: Home, Schools, Committees & Elections, Suppliers, Group Purchasing, Event Calendars, Documents, and Administration (authorized roles only). Provide direct links to each event-type calendar and school profile. The role-specific operational dashboard is a secondary destination from Home.

Citywide dashboard: school count, current representative count, recommended supplier count, active group purchases, upcoming events, schools with updated committee composition, events lacking representation. School dashboard: own school records, pending purchase commitments, upcoming events and outstanding updates. Calculate metrics from actual authorized data; never seed production with invented statistics.

## 5. Cross-cutting requirements
- Hebrew-first, RTL, responsive mobile-first interface; support accessible keyboard navigation, labels, contrast and validation messages. Additional languages not required initially.
- Global search across schools, representatives, suppliers and documents, respecting permissions; filters by category, year, school and educational level where applicable.
- Notifications for events, attendance changes, purchasing deadlines and important updates. In-app notifications are proposed baseline; email/WhatsApp integration requires separate approval.
- Export authorized data to Excel/CSV and PDF, and events to ICS. Exports must enforce the same access rules as screens.
- Audit important changes: actor, action, target, timestamp and relevant before/after metadata; avoid copying sensitive data into logs unnecessarily.
- Secure authentication, session management, server-side authorization, input validation, protected file storage, backup/recovery and rate limiting. No credentials in source control. Do not collect student personal information for the initial scope.
- Preserve historical records; use archive/status rather than destructive deletion for records referenced by other entities. Define retention and deletion policy before production deployment.
- Handle empty, loading, error and permission-denied states; provide clear Hebrew messages. Do not reveal restricted records via search, export, API or attachments.

## 6. Logical data model
The following is a logical model, not a mandated database implementation.

| Entity | Key relationships and fields |
|---|---|
| Municipality | id, name; owns schools and citywide committee |
| AcademicYear | id, label, start/end dates, status |
| School | municipality, name, level, neighborhood, contacts, status |
| User | identity, contact details, verification status |
| Committee | municipality, optional school, academic year, scope |
| Membership | committee, user, role, effective start/end, status |
| Election | committee, date, academic year, protocol |
| ElectionResult | election, elected user/candidate, position, result |
| SupplierCategory | configurable name, status |
| Supplier | business name, contacts, website, description, status |
| SupplierCategoryLink | supplier, category |
| Recommendation | supplier, school, author, academic year, date |
| SupplierEngagement | supplier, school, year, product/service, quantity, prices, dates |
| Review | supplier, author, school, optional engagement, rating, text, timestamp |
| GroupPurchase | municipality, initiator, supplier optional, item, quantity threshold, prices, deadline, status |
| PurchaseParticipation | purchase, school, author, quantities, confirmation status |
| EventType | municipality, name, description, active status; defines calendar |
| Event | type, municipality, optional school, academic year, title, time, location, contact, status |
| EventAttendance | event, user, attendance status, assigned by |
| Document | metadata, storage key, category, visibility, uploader |
| DocumentLink | document, related entity |
| Notification | recipient, event/action reference, read state |
| AuditLog | actor, action, target, timestamp, safe change metadata |

Use referential integrity, appropriate unique constraints and transactional updates. Prevent duplicate participation per school per purchase and duplicate attendance per user per event. Enforce tenant boundaries on all applicable relationships. Preserve historical membership and recommendation references.

## 7. Implementation guidance for coding agents
1. Treat this PRD as product requirements; do not silently remove features or expand scope. Inspect the repository and existing conventions before choosing a stack. If greenfield, propose architecture and document decisions before implementation. No technology stack has been approved in this PRD.
2. Create supporting docs: `tech-stack.md`, `design.md`, `dev-rules.md`, `decision.md`, `QA.md`, and an API contract (OpenAPI where applicable). Keep requirements traceable to feature IDs F01–F09.
3. Proposed delivery order: foundation/auth/permissions/academic years; schools/committees/elections; suppliers/recommendations/engagements/reviews; purchasing; typed calendars/attendance; documents/handover; dashboard/search/notifications/exports. All nine modules are core scope, not optional exclusions.
4. Break work into small vertical slices with migrations, server-side validation, UI, authorization and automated tests. Use test-driven development where practical. Maintain API contracts and migrations together with implementation.
5. Test unit rules, integration/database constraints, API authorization, cross-school and cross-municipality isolation, file security and end-to-end user journeys. Include Hebrew RTL/mobile checks and negative cases. Tests use synthetic data; the seed of public information uses the real data the owner supplied (D-015), which the owner approved as public (D-014).
6. Critical end-to-end scenarios: record election winners and replace a member without losing history; add recommended supplier and review it; compare historical quotes and actual prices; aggregate multi-school purchase and confirm commitments; create custom graduation event type and coordinate attendance across schools; switch academic year and verify history and access.
7. Do not report a feature complete until its acceptance criteria and relevant tests pass. Report unresolved issues and assumptions. Do not deploy to production, send external notifications or handle live personal information without approval; the public information in the seed is approved by D-014.

## 8. Success criteria
Participating schools maintain up-to-date committee information; representatives can find historical elected officials, recommended suppliers and prices; supplier knowledge survives turnover; schools coordinate collective purchases; citywide representatives can find all ceremonies of one type and coordinate coverage; incoming committees receive appropriate access to accumulated knowledge. Track adoption and completeness using real data; quantitative targets have not yet been agreed.

## 9. Out of scope and decisions pending
Out of scope initially: social feed, public parent accounts, student records, online election voting, payment processing, supplier self-registration and WhatsApp replacement. Additional ideas from brainstorming (equipment sharing, anonymous budget benchmarking, AI knowledge search, successful-project library, problem-solving database) are backlog candidates, not committed core scope.

Decisions requiring confirmation for the home flow (§4): ~~whether the bylaws are copied from beeri.online or kept as a link~~ (answered by D-020: copied) and who is named as publisher (a wording is shown, to confirm); ~~whether representative names on the home may be read by anyone while there is no user login (decision D-002)~~ (answered by D-014: they are public information); where "open purchases" sits on the page.

Decisions requiring confirmation for the open vendors list (D-016): who may remove or archive a vendor, and how vandalism is reverted (proposal: only the admin archives or reverts; anyone can add and edit).

Decisions requiring confirmation: authentication and representative verification, exact role delegation, supplier moderation and conflicts of interest, document visibility, rating scale, notifications channels, annual rollover process, export scope, data retention, hosting and technology stack. Attendance assignment, conflict detection, dashboard metrics, export formats and proposed security/workflow details are implementation proposals included for review, not separately approved user decisions.
