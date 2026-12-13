# CSE301 P9 testing evidence — Aland Seerwan

UKH Connect, Team SAAJ. Acceptance criteria come from corrected P2 Task 3. The table follows Part B Task 3, Template C. The unit tests use the Setup, Call and Assertion structure from Lecture 10.2.

Tested baseline `6d2212d59a209718a902cc4987bc1038ab740c97` on 11 December 2026 (Asia/Baghdad), with the five added unit methods. See the results summary below and the [defect reports](bug-report.md).

## US-06 acceptance criteria

- **AC1.** An assigned leader submits a title and body. The announcement appears on the club page and joined members' dashboards within two seconds.
- **AC2.** The leader selects **Delete** and confirms the dialog. The announcement is permanently removed.
- **AC3.** The backend denies publication by students without leadership of that club and prevents nonmembers from reading its restricted announcements.
- **Story behavior.** An assigned leader can also edit announcements for their club.

## System acceptance test cases

Use the isolated demo application with the synthetic Engineering Club. Select **Demo participant** for its assigned leader and **Demo organizer** for an ordinary joined member. For the nonmember read case, leave the Engineering Club as Demo organizer before opening a fresh session.

| Test ID | User story ID | Test level | Testing technique | Input or preconditions | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BB-06-01 | US-06 AC1 | System | Equivalence partitioning | Assigned leader, normal title and body | A publish action stores the post and makes it visible to a joined member within two seconds on the club page. | No publish action. Submission and timing could not be exercised. | Fail |
| BB-06-02 | US-06 AC1 | System | Guideline, single item | Ordinary joined member opens a club page with one existing announcement. | The page shows the title and body once. | HTTP 200. The title and body each appeared once in Club Announcements. | Pass |
| BB-06-03 | US-06 AC3 | System | Equivalence partitioning | Nonmember requests the same restricted club feed. | The response contains neither the restricted title nor body. | HTTP 200 showed the join prompt. The restricted title and body were absent from the response. | Pass |
| BB-06-04 | US-06 AC3 | System | Equivalence partitioning | Ordinary joined member looks for a publish action. | No publish action is offered to the ordinary member. | No announcement publish action was rendered for the ordinary member. | Pass (UI only) |
| BB-06-05 | US-06 story | System | Equivalence partitioning | Assigned leader opens an existing post and attempts to change its title and body. | The leader can edit the post and the revised content appears. | The page offered club-details editing. The announcement itself had no Edit action. | Fail |
| BB-06-06 | US-06 AC2 | System | Guideline, delete the single item | Assigned leader opens an existing post and attempts to select **Delete** and confirm. | The confirmation is available, the post disappears on refresh, and its row is removed. | No Delete action or confirmation on the first view or two refreshes. The post stayed visible and its database row count stayed at 1. | Fail |
| BB-06-07 | US-06 AC1 | System | Boundary value, minimum content | Joined member opens a feed containing a seeded title `A` and body `B`. | Both one-character values are rendered as supplied. | The feed rendered `A` and `B` exactly. | Pass |
| BB-06-08 | US-06 AC1 validation | System | Boundary value and guideline, empty input | Assigned leader attempts to submit a valid title with an empty body. | The submission is rejected and no row is created. | There was no publish form to submit. | Blocked |
| BB-06-09 | US-06 AC1 validation | System | Equivalence partitioning, missing input | Omit the body field from a publish request. | The application rejects the missing body and creates no row. | There was no supported HTTP publish entry point. | Blocked |
| BB-06-10 | US-06 AC1 | System | Guideline, large input | Joined member opens a feed with a 1,024-character title and 10,001-character body. | The page serves both complete values. | Both values rendered in full. They were prepared via the application service. | Pass |
| BB-06-11 | US-06 AC2 | System | Guideline, repeat an operation | Repeat deletion of a post already removed in BB-06-06. | The post stays absent and no unrelated post is removed. | The initial confirmed deletion could not be completed. | Blocked |
| BB-06-12 | US-06 AC1 | System | Equivalence partitioning | Joined member looks for their dashboard and the existing synthetic post. | The dashboard can be opened and lists the announcement. | Home and club navigation offered no member dashboard. `GET /dashboard` returned HTTP 404. | Fail |

The live checks used distinct demo sessions and inspected HTTP responses from the packaged Spring Boot application. BB-06-02 and BB-06-07 used SQL fixtures. BB-06-10 used `AnnouncementService.publish` to prepare the long post. These three cases verify rendering. The AC1 publication-to-display timing and HTTP write authorization remain unverified. BB-06-03 verified the response in the demo nonmember session. Authentication with real credentials was outside the demo setup.

The full run passed all 25 existing `AnnouncementServiceTest` cases. They cover rejecting empty, whitespace-only and null content on publish and edit, preserving both values after an invalid edit, denying writes by ordinary members and wrong-club leaders, and permanently deleting an ordinary post. The existing delete test confirms a second service delete rejects the missing target. A separate service check saved and read the full long values through PostgreSQL. The specification supplies no numeric maximum for announcement content, so accepting the exploratory lengths is consistent with the documented rules.

## Automated unit tests

| Test ID | User story ID | Test level | Testing technique | Input or preconditions | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UT-06-01 | US-06 story | Unit | Equivalence partitioning, valid content | Update both fields of an announcement. | New fields are stored. Club ID and creation time stay the same. | Both new values and both original metadata values matched. | Pass |
| UT-06-02 | US-06 model validation | Unit | Equivalence partitioning and boundary value | Construct with club IDs `0`, `-1` and `-10` in separate invocations. | Each throws `IllegalArgumentException`. | All three IDs threw the expected exception. | Pass (3 cases) |
| UT-06-03 | US-06 model validation | Unit | Boundary value and guideline, empty input | Change the title and pass an empty body. | Throws `IllegalArgumentException`. Both original fields remain. | The expected exception was thrown and both original values matched. | Pass |
| UT-06-04 | US-06 model validation | Unit | Boundary value | Construct with club ID `1`, title `A` and body `B`. | All three values are preserved. | The club ID, title and body matched the supplied values. | Pass |
| UT-05-01 | US-05 AC1 | Unit | Boundary value | Assigned leader edits Ahmed Jawdat's `Club` model with a 500-character description. | The entire description is saved in the model. | All 500 characters matched the supplied description. | Pass |

## Partitions and boundaries

- **Club ID.** The model accepts positive IDs and rejects zero and negative IDs. The lower boundary is `1`, with `0` immediately below it. The negative partition has representatives `-1` and `-10`. A positive model ID alone does not establish that a club exists.
- **Content.** Nonblank title and body are valid. Empty, whitespace-only and null content are invalid. The lower length boundary is `0` versus `1` for a nonblank value. Corrected P2 and the announcement model provide no numeric maximum, so `1,024` and `10,001` are exploratory lengths with no asserted upper-bound rule.
- **Actor.** An assigned leader can manage posts in their assigned club. A joined ordinary member can read. A nonmember cannot read the restricted feed. Another club's leader is outside the write authorization scope.
- **Club description.** The `Club` model sets a 500-character maximum after trimming. The test uses exactly `500` nonwhitespace characters. US-05 AC1's web display and timing requirements are outside this unit test.

## Results summary

| Run | Cases designed or in suite | Executed | Passed | Failed | Errors | Blocked | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Focused JUnit run (5 methods) | 7 | 7 | 7 | 0 | 0 | 0 | 0 |
| Full Maven verification (includes focused cases) | 161 | 161 | 161 | 0 | 0 | 0 | 0 |
| US-06 live system acceptance | 12 | 9 | 5 | 4 | 0 | 3 | 0 |

The original baseline had two open web defects. The blocked cases depended on an available publish or delete workflow. The original automated run used a fresh PostgreSQL 16.14 cluster with the existing `TestDatabase` guard enabled.

## Merged-main retest on 13 December 2026

On official main `b6b7ea3`, 45 focused announcement and dashboard tests and 225 tests in `mvn clean verify` passed on Java 21 with isolated PostgreSQL. Both runs had zero failures, errors or skips. The original acceptance table records the results from 11 December.

| Defect | Requirement | Retest result |
| --- | --- | --- |
| D-06-01 | US-06 AC2 | The leader's page rendered confirmation controls. The authorized delete POST removed the database row, and the member's club feed no longer showed it. |
| D-06-02 | US-06 AC1 | A published announcement appeared on the signed-in member's dashboard and stayed hidden from a nonmember. |

Both defects passed their HTTP regression checks. Browser dialog clicks and publication timing were outside this retest.

## Signed-in club membership retest (US-04 AC1 and AC2)

On official main `97c2b23`, Chromium 141 exercised the packaged application with a newly registered synthetic student and an isolated PostgreSQL database. The starting Engineering Club count was 2.

| Criterion | Observed result |
| --- | --- |
| US-04 AC1 | Join created one membership row and increased the on-page and database count from 2 to 3. The result persisted after refresh. One loopback sample took 200.0 ms from click to the updated count. |
| US-04 AC2 | Leave removed that membership row and reduced both counts from 3 to 2. The result persisted after refresh. |

The three targeted club test classes passed 15 tests. The full Java 21 Maven verification passed 225. Both runs used isolated PostgreSQL and had zero failures, errors or skips. The browser sample covers one local run. Duplicate joins, archived clubs and leader edit were outside this browser retest.

## Signed-in club editing retest (US-05 AC1 and AC2)

On official main `97c2b23`, Chromium 141 exercised a fresh disposable PostgreSQL database with synthetic students. An assigned Engineering Club leader saved a new description. It was visible after reload and matched the stored PostgreSQL value. One loopback Save-to-display sample took 143.2 ms.

An ordinary student and a leader assigned only to the Movie Club each received HTTP 403 when submitting a club edit with a valid CSRF token. Neither saw edit controls, and the Engineering Club description stayed unchanged. The previous 15 targeted club tests and 225 full Maven passes apply to the same application source.

## Capture the Part B screenshot

1. Open a terminal at the repository root and use `mvn -version` to confirm Java 21. Configure the dedicated PostgreSQL test database as described in the repository README. Enter the test password privately.
2. Run `mvn -B -ntp -Dstyle.color=never clean verify`. Widen the terminal and scroll to the final `Results` section once Maven finishes.
3. Capture the final `Tests run` line and `BUILD SUCCESS` in the same screenshot. At `b6b7ea3` the recorded result was 225 tests with zero failures, errors or skips. Keep credentials and test setup prompts outside the frame. Record the actual revision and date alongside the screenshot.

To demonstrate the fixes on merged main, publish as an assigned leader, show the announcement on a joined student's dashboard, then confirm deletion and refresh the member's feed. Use an isolated demo database with synthetic accounts.

## Contribution record

Aland Seerwan assigned the testing scope. An AI coding assistant helped draft and run the tests, check the live demo, and document the evidence. Peer review and GitHub issue publication are pending. Include the actual assistance in Part B's AI-use disclosure after the references.
