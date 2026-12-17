# UKH Connect

A student community and peer-learning web application prototype built for the **University of Kurdistan Hewlêr (UKH)** semester project.

> [!NOTE]
> **Disclaimer**: UKH Connect is an educational student prototype. It is not an official service of the University of Kurdistan Hewlêr, is not endorsed by university administration, and does not replace official university email or Moodle.

---

## Features

1. **Authentication & Student Profiles (`US-01`, `US-02`)**:
   - Registration requires a six-digit code sent to a university-issued `@ukh.edu.krd` address. A new student chooses a display name and password after verification. An existing unverified account also needs its current password.
   - Login, session persistence across page refreshes, and password reset.
   - Student profile management: display name, department, academic year, courses, and interests (saved through the authenticated profile API).
   - Protected peer student profile views (`/profiles/:id`) accessible from club leadership, announcement authors, and authorized study-group views.
   - Privacy by design (`NFR-07`): student email addresses are strictly private to the account owner on `/account` and are omitted from public profile responses.
2. **Clubs & Communities (`US-03`, `US-04`, `US-05`, `US-06`)**:
   - Active-only club discovery directory (`/clubs`) with live case-insensitive search by name or category, category filtering (*Movie*, *Engineering*, *Sports*, *Medical*, plus admin-created categories), and one-click **Reset filters**.
   - Club detail pages showing active membership counts and assigned club leaders.
   - One-click join/leave with database constraints preventing duplicate joins, archived-club joins, and orphaned club leaders.
   - Member-scoped club announcements and scoped club-leader controls (edit club descriptions and publish/edit/delete announcements).
   - *Note (`US-11` Deferred)*: Ordinary club-member roster viewing and removal by club leaders are excluded from the MVP per the corrected project backlog.
3. **Course-Based Study Groups (`US-07`–`US-10`)**:
   - Peer study groups (both independent and club-linked).
   - Discovery directory with filters: topic, club association, availability, and tabs (*Upcoming*, *Past Sessions*, *Cancelled*).
   - Atomic concurrency protection (`FOR UPDATE` row locking) preventing overbooked sessions.
   - Meeting dates consistently formatted and labelled in **Asia/Baghdad** time.
   - Participant list privacy (attendee names visible only to joined members and organizers) and organizer participant-removal controls (`US-10`).
4. **Dashboards (`US-12`, `US-13`)**:
   - **Student Dashboard**: Welcome banner, quick actions, recent announcements feed from joined clubs, and upcoming study sessions.
   - **Leader Dashboard**: Workspace for students assigned to lead campus clubs.
   - **Administrator Console**: Real database counts, club creation, archiving/restoration, and leader assignment.

---

## Running the integrated frontend

Use Node 24 and npm. React, TypeScript, Vite, Tailwind CSS, React Router, Framer Motion and the WebGL campus stage remain in this directory. The frontend uses same-origin REST requests, a server-side session cookie and a CSRF header. Spring owns database access, profile privacy, roles and recovery. The frontend requires no database or identity-provider credentials.

Follow the Fedora startup, build and verification steps in [the project README](../README.md). The current acceptance results are in [PROGRESS.md](../PROGRESS.md). The original visual references and disclosures are preserved in [ATTRIBUTION.md](docs/ATTRIBUTION.md) and [AI_USAGE.md](AI_USAGE.md).
