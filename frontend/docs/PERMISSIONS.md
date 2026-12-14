# Portal permissions

| Actor | Accessible operations |
|---|---|
| Guest | Public campus, about, registration, login, recovery and password reset. |
| Signed-in student | Edit own profile, view permitted peer fields, browse active clubs, join/leave eligible clubs and groups, create future study sessions and view a personal dashboard. Only the owner sees private account email. |
| Club member | Read visible announcements for the club. Archived membership history remains available. An assigned leader must relinquish leadership before leaving. |
| Assigned club leader | Edit descriptions and manage announcements in the assigned active club. Ordinary club roster management is deferred under US-11. |
| Group organizer | Manage the session, remove participants and cancel it. The organizer occupies a seat. Capacity cannot drop below occupancy. |
| Administrator | Create, edit, archive and restore clubs, assign and remove leaders, and moderate announcements and groups with recorded reasons. |

The browser sends an HTTP-only session cookie and obtains a CSRF token for writes. Services derive the actor from that session. Peer responses omit private email, passwords and recovery data. See the [authorization test mapping](../../docs/requirements/hosted-policy-coverage.md).
