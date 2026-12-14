# AI Usage & Verification Log

This personal prototype (`AlandSeerwan/loxoshi`) was developed and refined with the assistance of AI coding tools (**Antigravity** and **Codex**).

AI assistance was used for:
- Initial React + TypeScript + Vite + Tailwind CSS scaffolding and cinematic photographic campus rendering (`src/campus/`).
- Designing normalized PostgreSQL schemas, Row Level Security policies, and `SECURITY DEFINER` RPCs (`supabase/migrations/0001`–`0005`).
- Implementing Phase 1 functional scope alignment (`US-02` student courses/interests & peer `/profiles/:id` view, `US-03` active-only club discovery & filter reset, and removal of deferred `US-11` club member management).
- Authoring automated unit, component, and live Supabase RLS test suites (`tests/`).

All database migrations targeting hosted data require human review prior to execution in the Supabase SQL Editor.

---

## Human Verification Log

| Component / Artifact | Human Reviewer | Date | Review Notes / Observations |
|---|---|---|---|
| Migration 0001 (Profiles & Auth RLS) | | | |
| Migration 0002 (Clubs & Announcements) | | | |
| Migration 0003 (Study Groups & Capacity) | | | |
| Migration 0004 (Admin Counts & Feeds) | | | |
| Migration 0005 (Phase 1 Scope Alignment: US-02, US-03, US-11 Cut) | | | |
| Seed `dev_clubs.sql` (Movie, Engineering, Sports, Medical) | | | |
| Mobile (`375px`) & Desktop (`>=1280px`) Responsive Check | | | |
| Two-Account Profile Privacy & Network Payload Check | | | |
