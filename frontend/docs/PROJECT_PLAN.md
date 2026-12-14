# UKH Connect — Prototype Roadmap & Status

> Historical Loxoshi design record. For current server configuration, permissions, setup and test commands, use the [integrated project README](../../README.md) and [migration checkpoint](../../MIGRATION_PROGRESS.md). Hosted setup steps below describe the pre-migration prototype.

## Foundational Prototype Milestones (Completed)
- **Foundation & Cinematic Campus Shell**: React 19 + TypeScript + Vite + Tailwind CSS v4 scaffold, photorealistic UKH campus landing & spatial glass authentication (`/` · `/login` · `/register` · `/forgot-password` · `/update-password` · `/about`), and migration `0001_foundation.sql`.
- **Clubs, Study Groups & Dashboards Baseline**: Initial clubs/announcements (`0002_clubs.sql`), study groups with `FOR UPDATE` seat locking and `Asia/Baghdad` display (`0003_study_groups.sql`), and student/leader/admin dashboards (`0004_admin_and_dashboard.sql`).

---

## Official Scope Alignment Roadmap

### Phase 1 — Functional Scope Alignment (Completed in Code; Migration `0005` Ready)
- **`US-02` Complete Student Profile Management**:
  - Normalized `profile_courses` and `profile_interests` tables + RLS + atomic `update_my_profile` RPC (`0005_phase1_scope_alignment.sql`).
  - Controlled tag-based courses & interests editor on `/account/edit`, structured sections on `/account`, and protected peer student profile page at `/profiles/:id` with strict email privacy (`NFR-07`).
- **`US-03` Active-Only Club Discovery Directory**:
  - Dedicated `list_active_clubs` discovery path excluding archived clubs (`US-03 AC2`), official demonstration categories (*Movie*, *Engineering*, *Sports*, *Medical*) in `dev_clubs.sql`, and **Reset filters** empty-state handling (`US-03 AC3`).
- **`US-11` Removal of Deferred Club Member Management**:
  - Removed club-leader member roster and remove-member UI from `ClubDetail` and `LeaderDashboard`, and restricted `club_memberships` `SELECT` RLS and `remove_club_member` RPC in `0005_phase1_scope_alignment.sql` while keeping `US-04`, `US-05`, `US-06`, `US-10`, and `US-13` intact.

### Later Phases (Not Started — Out of Scope for Phase 1)
- **Phase 2**: Study-group lifecycle alignment (`Open`, `Full`, `Cancelled`, `Past`, `Archived`), five-way concurrent final-seat verification (`NFR-02`), and any remaining `Asia/Baghdad` edge-case audits (`NFR-04`).
- **Phase 3**: Administrator leadership removal UI (`US-13`), direct content moderation (`US-14` hide announcement / cancel inappropriate group without a student report queue), and full 100-query `NFR-01` timing benchmark.
