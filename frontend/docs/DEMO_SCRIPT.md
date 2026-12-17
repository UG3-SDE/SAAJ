# UKH Connect — Project Demonstration Script

This walkthrough guides evaluators through demonstrating UKH Connect locally.

---

## 1. Setup & Arrival
1. Use the initialized synthetic demo and start Spring with the [Fedora run instructions](../../README.md). Database initialization requires explicit approval.
2. Start the Vite dev server (`npm run dev`) and open `http://localhost:5173`.
3. Highlight the photorealistic UKH campus arrival view, floating navigation, and prototype disclaimer on `/about` and the portal footer (`NFR-08`).

---

## 2. Authentication & Complete Student Profile (`US-01`, `US-02`)
1. **Sign In / Register**:
   - Configure a local SMTP test inbox on the backend for the demonstration. Keep synthetic mail on that test server.
   - Select **Sign up** and try a personal address. Confirm that the form requests a university email before proceeding.
   - Enter a synthetic `@ukh.edu.krd` address. Request the code, refresh the same browser tab, and paste the six digits from the test inbox. Confirm that expiry, resend and **Change email** are visible.
   - Enter a display name and password, then select **Create account**. For an existing unverified account, enter its current password instead.
2. **Edit Complete Student Profile (`/account/edit`)**:
   - Update Display Name, Department (labelled `Demo: ...`), and Academic Year (`1–6`).
   - Add **Courses** (e.g. `CSE301 Software Engineering`) via `Enter` or **Add course**, and add **Interests** (e.g. `Robotics`, `Cinematography`).
   - Save changes (saved by the session-scoped profile API).
3. **Verify Account & Peer Profile Privacy (`/account` & `/profiles/:id`)**:
   - On `/account`, note that your email is explicitly marked *private to you*.
   - Open a club or study group and click another student's name (leader, announcement author, or organizer) to open `/profiles/:id`: verify their permitted academic details, courses, and interests are shown, while their email address and **Edit profile** action are absent (`US-02 AC2`, `NFR-07`).

---

## 3. Active Club Directory & Scoped Leadership (`US-03`–`US-06`, `US-11` Deferred)
1. **Browse & Filter Active Clubs (`/clubs`)**:
   - Search by name or category (e.g. `Movie`, `Engineering`, `Sports`, `Medical`) and filter with the Category selector.
   - Confirm archived clubs are excluded from normal discovery (`US-03 AC2`).
   - Enter a non-matching query to show `"No clubs match your search."` and click **Reset filters** to restore the active directory (`US-03 AC3`).
2. **Join / Leave & Announcements (`/clubs/:id`)**:
   - Join an active club (`US-04`) to unlock member-only announcements (`US-06`).
   - As an assigned club leader, edit the club description (`US-05`) and publish/edit an announcement (`US-06`). Note that ordinary club-member roster removal (`US-11`) is intentionally excluded per the approved scope.

---

## 4. Study Groups & Dashboards (`US-07`–`US-10`, `US-12`, `US-13`)
1. **Study Groups (`/study-groups`)**:
   - Filter upcoming sessions, create a future session in **Asia/Baghdad** time, and inspect `/study-groups/:id` where participant names and `US-10` organizer removal controls are restricted to authorized members/organizers.
2. **Dashboards (`/dashboard`, `/leader`, `/admin`)**:
   - Review upcoming personal sessions, joined clubs, and recent announcements on `/dashboard`, and club governance controls on `/admin`.
