# D-06-01 — Assigned club leader cannot delete an announcement from the club page

| Field | Value |
| --- | --- |
| Found by | BB-06-06, live system acceptance testing |
| Related requirement | US-06 AC2, confirmed permanent deletion |
| Version | `6d2212d59a209718a902cc4987bc1038ab740c97` |
| Environment | Java 21, Spring Boot 3.4.5, PostgreSQL 16.14, local `dev` profile with a disposable synthetic database |
| Severity | Major |
| Priority | High |
| Status | Fixed on `b6b7ea3`, verified by HTTP regression |

## Steps to reproduce

1. Start the application with the `dev` profile against a fresh, disposable PostgreSQL database. Open **Clubs → UKH Engineering Club** after Flyway finishes.
2. In that test database, use the following SQL to prepare one ordinary announcement. The standard demo fixture supplies the club and its leader.

   ```sql
   insert into announcements (club_id, title, body, created_at)
   select club_id, 'P9 fixture workshop', 'P9 fixture room 201.',
          now() at time zone 'Asia/Baghdad'
   from clubs
   where name = 'UKH Engineering Club';
   ```

3. Select **Demo participant** in **Viewing as student** and choose **Switch Student**. Verify the **Club Leader** badge.
4. Find **P9 fixture workshop** under **Club Announcements**. Look for **Delete** and the confirmation step. Refresh the club page twice and check the post again.
5. Verify persistence on the disposable database with `select count(*) from announcements where title = 'P9 fixture workshop';`.

## Expected result

The assigned leader can choose **Delete** and confirm the dialog. The announcement disappears after confirmation, stays absent on refresh and has no remaining announcement row.

## Actual result

The club page returned HTTP 200, rendered the **Club Leader** badge and showed the post. The announcement section had no buttons, forms or links. No Delete action or confirmation was available. The post remained visible after both refreshes, with a database row count of `1` before and `1` after.

BB-06-01 and BB-06-05 found the related missing Publish and Edit actions on the same leader page. The existing `assignedLeaderPermanentlyDeletesAnOrdinaryAnnouncement` service test passed, so the reproduced deletion defect is in the available web workflow. Priority is high because AC2 is a Must-story criterion and the assigned leader has no available completion path in the app.

## Supporting evidence

The [acceptance table](part-b.md#system-acceptance-test-cases) records BB-06-01, BB-06-05 and BB-06-06 separately, including the live HTTP result and the unchanged row count.

# D-06-02 — Joined member dashboard does not display club announcements

| Field | Value |
| --- | --- |
| Found by | BB-06-12, live system acceptance testing |
| Related requirement | US-06 AC1, joined members' dashboard |
| Version | `6d2212d59a209718a902cc4987bc1038ab740c97` |
| Environment | Same packaged application and isolated demo fixture as D-06-01 |
| Severity | Major |
| Priority | High |
| Status | Fixed on `b6b7ea3`, verified by HTTP regression |

## Steps to reproduce

1. Use the same baseline and fresh Engineering Club fixture from D-06-01.
2. Select **Demo organizer**, an ordinary joined member in the fresh demo fixture. Open the club page and verify that **P9 fixture workshop** appears there.
3. Look for a member dashboard in the club and home navigation. Request `/dashboard` in the same session.

## Expected result

The member can open their dashboard and see the Engineering Club announcement. For a live publication, AC1 requires it to appear within two seconds.

## Actual result

The club feed showed the announcement. The club and home navigation exposed no member dashboard, and `GET /dashboard` returned HTTP 404. Publication-to-dashboard timing could not be measured.

## Supporting evidence

See BB-06-02 and BB-06-12 in the [acceptance table](part-b.md#system-acceptance-test-cases).

## Retest on merged main

On `b6b7ea3`, the announcement controller tests verified that the assigned leader receives a confirmation form, an authorized POST removes the announcement row, and the member's club feed no longer shows it. The dashboard controller test verified that an announcement published by the leader appears in the signed-in member's dashboard and is absent from a nonmember's feed. These checks used MockMvc and disposable PostgreSQL. Browser confirmation clicks and publication-to-dashboard timing were measured in earlier feature checks and were not repeated on this revision.
