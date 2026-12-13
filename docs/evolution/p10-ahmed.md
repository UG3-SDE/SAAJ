# CSE301 P10 Evolution and Maintenance Plan - Ahmed Jawdat

UKH Connect, Team SAAJ. Prepared for Part B Task 4 (optional bonus) following Templates E and F and Sommerville (10th ed., Section 9.3).

## Technical Debt Register (Template E)

| ID | Debt item | Location | Why it happened | Cost if left | Action | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| TD-01 | N+1 `ClubService` lookups inside `buildClubViews`, redundant unlocked `announcementRepository.findById` pre-check in `hideAnnouncement`, and duplicated flash/error-handling blocks across 6 POST endpoints | `src/main/java/edu/ukh/connect/controller/AdminController.java` | `AdminController` was written before PR #76 added transactional `FOR KEY SHARE` announcement locking in `AdminService`; POST handlers were added quickly to finish Issue #41 | Every `GET /admin` request runs `O(clubs * students)` extra lookups; `hideAnnouncement` performs an unlocked pre-read outside the moderation transaction; changing flash or error handling requires editing 6 methods | Refactor now (`feature/p10-admin-refactoring`, commit `f8e820b`) | Ahmed Jawdat |
| TD-02 | Missing upper length limits on `Group` (`courseTopic`, `venue`, `description`) and `Announcement` (`title`, `body`), and no upper cap on `maxCapacity` | `src/main/java/edu/ukh/connect/model/Group.java`, `src/main/java/edu/ukh/connect/model/Announcement.java`, `src/main/resources/db/migration/V1__campus_schema.sql` | Initial domain classes validated required non-blank fields and `MIN_CAPACITY = 2` against unbounded PostgreSQL `text` columns to deliver US-06 and US-07 on schedule | Oversized text inputs or unrealistic capacities can bloat storage and break responsive card layouts on 375px mobile viewports (NFR-09) | Plan for later | Sina Ahmed / Ahmed Jawdat |
| TD-03 | Minimal `.gitignore` ignoring only `/target/` and `*.class` with no local properties example | `.gitignore`, `src/main/resources/application.properties` | Initial repository setup added only build-artifact ignores to keep CI simple | Contributors risk committing local `.env` secrets, database credentials, or IDE configs (`.vscode` settings already had to be removed in commit `d1cece2`) | Plan for later | Ahmed Jawdat |
| TD-04 | `moderation_records.admin_id` foreign key references `accounts(user_id)` instead of `administrators(user_id)` | `src/main/resources/db/migration/V1__campus_schema.sql` | Early schema kept one generic account reference while authorization checks lived in `AdminService` | Database constraints do not independently reject non-admin audit rows if `AdminService` is bypassed | Plan for later | Jenyar Saman / Ahmed Jawdat |

## Refactoring Evidence (TD-01)

Baseline before refactoring: `b924a01` (`main`). Refactored in commit `f8e820b` on `feature/p10-admin-refactoring`.

### Before (`AdminController.java` @ `b924a01`)

1. `buildClubViews` called `clubService.isLeader` inside a nested loop over every student and called `clubService.getMemberCount` per club, requiring an otherwise unused `ClubService` dependency:

~~~java
private List<AdminClubView> buildClubViews(List<Club> clubs, List<Student> students) {
    List<AdminClubView> views = new ArrayList<>();
    for (Club club : clubs) {
        List<Student> leaders = students.stream()
                .filter(s -> clubService.isLeader(s.getUserId(), club.getClubId()))
                .toList();
        views.add(new AdminClubView(
                club.getClubId(), club.getName(), club.getCategory(), club.getDescription(),
                club.isArchived(), clubService.getMemberCount(club.getClubId()), leaders));
    }
    return views;
}
~~~

2. `hideAnnouncement` ran an unlocked `announcementRepository.findById` pre-check already handled transactionally inside `AdminService.hideAnnouncement` (PR #76), and 6 POST endpoints repeated identical try/catch flash logic:

~~~java
Long adminId = requireAuthenticatedAdminId(principal);
if (announcementRepository.findById(announcementId).isEmpty()) {
    throw new NoSuchElementException("Announcement not found.");
}
try {
    boolean hidden = adminService.hideAnnouncement(adminId, announcementId, reason);
    String key = hidden ? "successMessage" : "errorMessage";
    String message = hidden ? "Announcement hidden." : "Announcement is already hidden.";
    redirectAttributes.addFlashAttribute(key, message);
} catch (IllegalArgumentException ex) {
    redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
}
return "redirect:/admin";
~~~

### After (`AdminController.java` @ `f8e820b`)

1. `buildClubViews` reads directly from the eagerly loaded `Club` aggregate returned by `adminService.getAllClubs(adminId)`, removing the `ClubService` dependency and eliminating `O(clubs * students)` extra lookups:

~~~java
private List<AdminClubView> buildClubViews(List<Club> clubs, List<Student> students) {
    List<AdminClubView> views = new ArrayList<>();
    for (Club club : clubs) {
        List<Student> leaders = students.stream()
                .filter(student -> club.isLeader(student.getUserId()))
                .toList();
        views.add(new AdminClubView(
                club.getClubId(), club.getName(), club.getCategory(), club.getDescription(),
                club.isArchived(), club.getMemberCount(), leaders));
    }
    return views;
}
~~~

2. All 6 boolean governance/moderation POST handlers delegate to one `executeGovernanceAction` helper, and `hideAnnouncement` relies directly on `AdminService`'s transactional `FOR KEY SHARE` existence check:

~~~java
@PostMapping("/announcements/{announcementId}/hide")
public String hideAnnouncement(
        @PathVariable Long announcementId,
        @RequestParam String reason,
        Principal principal,
        RedirectAttributes redirectAttributes) {
    Long adminId = requireAuthenticatedAdminId(principal);
    return executeGovernanceAction(
            redirectAttributes,
            () -> adminService.hideAnnouncement(adminId, announcementId, reason),
            "Announcement hidden.",
            "Announcement is already hidden.");
}
~~~

### Verification

- Local compile check (`mvn --batch-mode --no-transfer-progress test-compile` on Java 21): `BUILD SUCCESS`.
- Full PostgreSQL 16 suite (`mvn --batch-mode --no-transfer-progress verify` via GitHub Actions CI): 199 tests run, 0 failures, 0 errors, 0 skipped (BUILD SUCCESS).

## 6-12 Month Maintenance Plan (Template F)

| Change | Maintenance type | Priority | Part of the system affected | When |
| --- | --- | --- | --- | --- |
| Enforce upper length/capacity bounds on `Group` and `Announcement`, tighten `moderation_records.admin_id` FK to `administrators(user_id)`, and harden `.gitignore` | Fault repair | High | `Group.java`, `Announcement.java`, Flyway `V4` migration, `.gitignore` | Next 1-2 months |
| Add single-use, time-limited hashed password-reset token flow (completing US-01 reset workflow) | Functionality addition | High | `AuthenticationService`, `AccountController`, mail delivery adapter, Flyway migration | Next 3 months |
| Upgrade Spring Boot 3.4.x, Spring Security, and PostgreSQL driver dependencies and configure HTTPS/HSTS headers for campus hosting | Environmental adaptation | High | `pom.xml`, `AccountSecurityConfiguration`, deployment configuration | Next 3-6 months |
| Build web pages for student profile management (US-02) and personalized student dashboard (US-12) on top of `StudentService` and `DashboardService` | Functionality addition | Medium | New `ProfileController`, `DashboardController`, Thymeleaf templates | Next 3-6 months |
| Re-evaluate deferred US-11 (club leader member removal with audit trail) using post-pilot feedback from UKH club leaders (NFR-03) | Functionality addition | Low | `ClubService`, `ClubController`, `ModerationRepository` | Next 6-12 months |
| Add automated dependency vulnerability scanning and track the next Java / Spring Boot LTS upgrade | Environmental adaptation | Medium | `.github/workflows/`, `pom.xml`, whole application | Next 6-12 months |

## Contribution Record

Ahmed Jawdat identified the technical debt items, authored the `AdminController` refactoring, and prepared this evolution and maintenance plan. An AI assistant helped review the refactoring diff and format Templates E and F against the Part B brief; include this note in Part B's AI-use disclosure after the references.