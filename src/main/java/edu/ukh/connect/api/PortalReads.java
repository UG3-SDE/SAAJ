package edu.ukh.connect.api;

import static edu.ukh.connect.service.AdminService.BAGHDAD_ZONE;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

/** Bounded SQL projections and portal-only column helpers used by the portal REST APIs. */
@Repository
public class PortalReads {
    public record Page<T>(List<T> items, boolean hasMore) {}
    public record Person(String id, String displayName) {}
    public record ClubView(String id, String name, String category, String shortDescription, String description,
                           boolean archived, int memberCount, boolean member, boolean leader) {}
    public record GroupView(String id, String title, String topic, String description, OffsetDateTime meetingAt,
                            String location, int capacity, String organizerId, String organizerName, String clubId,
                            String clubName, String status, int memberCount, boolean member, boolean organizer) {}
    public record Notice(String id, String clubId, String clubName, String title, String body,
                         OffsetDateTime createdAt, OffsetDateTime updatedAt, String authorId, String authorName) {}
    public record Counts(long totalStudents, long activeClubs, long archivedClubs, long scheduledStudyGroups,
                         long totalAnnouncements) {}
    public record ModerationEntryView(String action, String targetId, String adminId,
                                      String reason, OffsetDateTime recordedAt) {}

    private static final String CLUB = """
            select c.*, (select count(*) from club_memberships where club_id = c.club_id) as member_count,
               m.student_id is not null as member, l.student_id is not null as leader
            from clubs c
            left join club_memberships m on m.club_id = c.club_id and m.student_id = ?
            left join club_leaders l on l.club_id = c.club_id and l.student_id = ?
            """;
    private static final String GROUP = """
            select g.*, a.display_name as organizer_name, c.name as club_name, ? = g.organizer_id as organizer,
               exists(select from group_participants where group_id = g.id and student_id = ?) as member,
               p.member_count
            from study_groups g
            join accounts a on a.user_id = g.organizer_id
            left join clubs c on c.club_id = g.club_id
            cross join lateral (select count(*) as member_count from group_participants where group_id = g.id) p
            """;
    private static final String NOTICE = """
            select a.*, c.name as club_name, u.display_name as author_name from announcements a
            join clubs c on c.club_id = a.club_id
            left join accounts u on u.user_id = a.author_id
            where not exists(select from moderation_records r where r.announcement_id = a.announcement_id)
            """;

    private final JdbcTemplate sql;

    PortalReads(JdbcTemplate sql) {
        this.sql = sql;
    }

    Page<ClubView> clubs(Long actor, boolean admin, String scope, String search, String category, int page, int size) {
        String safeSearch = clean(search);
        String safeCategory = clean(category);
        String visibility = switch (clean(scope).isEmpty() ? "active" : clean(scope)) {
            case "active" -> "not c.archived";
            case "joined" -> "m.student_id is not null";
            case "led" -> "l.student_id is not null";
            case "all" -> admin ? "true" : "not c.archived or m.student_id is not null";
            default -> throw new IllegalArgumentException("Invalid club scope.");
        };
        return page(CLUB + " where (" + visibility + ") and (? = '' or lower(c.category) = lower(?))"
                + " and (? = '' or strpos(lower(c.name), lower(?)) > 0 or strpos(lower(c.category), lower(?)) > 0)"
                + " order by c.club_id",
                PortalReads::club, page, size,
                actor, actor, safeCategory, safeCategory, safeSearch, safeSearch, safeSearch);
    }

    ClubView club(Long actor, Long id, boolean admin) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException("Club ID must be positive.");
        }
        return one(sql.query(CLUB + " where c.club_id = ? and (? or not c.archived or m.student_id is not null)",
                PortalReads::club, actor, actor, id, admin), "Club");
    }

    List<Person> leaders(Long clubId) {
        return sql.query("""
                select a.user_id, a.display_name from club_leaders l join accounts a on a.user_id = l.student_id
                where l.club_id = ? order by lower(a.display_name), a.user_id
                """, PortalReads::person, clubId);
    }

    Page<GroupView> groups(Long actor, boolean admin, String scope, String state, String search,
                           String topic, String clubId, int page, int size) {
        String safeScope = clean(scope).isEmpty() ? "all" : clean(scope);
        String safeState = clean(state).isEmpty() ? "all" : clean(state);
        String safeSearch = clean(search);
        String safeTopic = clean(topic);
        String safeClubId = clean(clubId);

        String scopeFilter = switch (safeScope) {
            case "all" -> "true";
            case "mine" -> "(g.organizer_id = ? or exists(select from group_participants where group_id = g.id and student_id = ?))";
            default -> throw new IllegalArgumentException("Invalid group scope.");
        };
        String timeFilter = switch (safeState) {
            case "all" -> "true";
            case "upcoming" -> "g.status = 'OPEN' and g.meeting_date_time > (now() at time zone 'Asia/Baghdad')";
            case "available" -> "g.status = 'OPEN' and g.meeting_date_time > (now() at time zone 'Asia/Baghdad') and p.member_count < g.max_capacity";
            case "full" -> "g.status = 'OPEN' and g.meeting_date_time > (now() at time zone 'Asia/Baghdad') and p.member_count >= g.max_capacity";
            case "past" -> "g.status = 'OPEN' and g.meeting_date_time <= (now() at time zone 'Asia/Baghdad')";
            case "cancelled" -> "g.status = 'CANCELLED'";
            case "archived" -> {
                if (!admin) {
                    throw new SecurityException("Administrator privileges are required to view archived study groups.");
                }
                yield "g.status = 'ARCHIVED'";
            }
            default -> throw new IllegalArgumentException("Invalid group state.");
        };
        var params = new ArrayList<Object>(List.of(actor, actor, admin));
        if ("mine".equals(safeScope)) {
            params.add(actor);
            params.add(actor);
        }
        params.addAll(List.of(safeTopic, safeTopic, safeSearch, safeSearch, safeSearch, safeSearch));
        String clubFilter = "";
        if ("independent".equals(safeClubId)) {
            clubFilter = " and g.club_id is null";
        } else if (!safeClubId.isEmpty()) {
            clubFilter = " and g.club_id = ?";
            params.add(parsePositiveId(safeClubId, "Club ID"));
        }
        return page(GROUP + " where (? or g.status <> 'ARCHIVED') and " + scopeFilter + " and " + timeFilter + "\n" + """
                and (? = '' or lower(g.course_topic) = lower(?))
                and (? = '' or strpos(lower(coalesce(g.title, g.course_topic)), lower(?)) > 0
                    or strpos(lower(g.course_topic), lower(?)) > 0 or strpos(lower(g.venue), lower(?)) > 0)
                """ + clubFilter + " order by g.meeting_date_time, g.id",
                PortalReads::group, page, size, params.toArray());
    }

    GroupView group(Long actor, Long id, boolean admin) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException("Study group ID must be positive.");
        }
        return one(sql.query(GROUP + " where g.id = ? and (? or g.status <> 'ARCHIVED')",
                PortalReads::group, actor, actor, id, admin), "Study group");
    }

    Page<Person> participants(Long id, int page, int size) {
        return page("""
                select a.user_id, a.display_name from group_participants p join accounts a on a.user_id = p.student_id
                where p.group_id = ? order by lower(a.display_name), a.user_id
                """, PortalReads::person, page, size, id);
    }

    Page<Person> students(String search, int page, int size) {
        String safeSearch = clean(search);
        return page("""
                select a.user_id, a.display_name from students s join accounts a using (user_id)
                where (? = '' or strpos(lower(a.display_name), lower(?)) > 0)
                order by lower(a.display_name), a.user_id
                """, PortalReads::person, page, size, safeSearch, safeSearch);
    }

    /** Caller must verify club membership or admin access prior to invoking this method. */
    Page<Notice> clubAnnouncements(Long clubId, int page, int size) {
        return page(NOTICE + " and a.club_id = ? order by a.created_at desc, a.announcement_id desc",
                PortalReads::notice, page, size, clubId);
    }

    /** Returns recent visible announcements strictly from active clubs joined by the student. */
    Page<Notice> joinedClubAnnouncements(Long actor, int page, int size) {
        return page(NOTICE + """
                and not c.archived
                and exists (select from club_memberships m where m.student_id = ? and m.club_id = a.club_id)
                order by a.created_at desc, a.announcement_id desc
                """, PortalReads::notice, page, size, actor);
    }

    /** Returns all visible announcements across clubs for administrator moderation oversight. */
    Page<Notice> allVisibleAnnouncements(int page, int size) {
        return page(NOTICE + " order by a.created_at desc, a.announcement_id desc",
                PortalReads::notice, page, size);
    }

    Notice notice(Long announcementId) {
        return one(sql.query(NOTICE + " and a.announcement_id = ?",
                PortalReads::notice, announcementId), "Announcement");
    }

    Long announcementClubId(Long announcementId) {
        List<Long> ids = sql.query(
                "select club_id from announcements where announcement_id = ?",
                (rs, row) -> rs.getLong("club_id"),
                announcementId);
        return ids.stream().findFirst()
                .orElseThrow(() -> new NoSuchElementException("Announcement not found."));
    }

    void updateClubShortDescription(Long clubId, String shortDescription, String fallbackDescription) {
        String normalized = shortDescription == null ? "" : shortDescription.trim();
        if (normalized.length() > 160) {
            throw new IllegalArgumentException("Short description must be at most 160 characters.");
        }
        if (normalized.isEmpty() && fallbackDescription != null) {
            String fallback = fallbackDescription.trim();
            normalized = fallback.length() <= 160 ? fallback : fallback.substring(0, 160);
        }
        sql.update("update clubs set short_description = ? where club_id = ?", normalized, clubId);
    }

    boolean restoreClub(Long clubId) {
        List<Boolean> states = sql.query("select archived from clubs where club_id = ?",
                (rs, row) -> rs.getBoolean("archived"), clubId);
        if (states.isEmpty()) {
            throw new NoSuchElementException("Club not found.");
        }
        if (!states.get(0)) {
            return false;
        }
        return sql.update("update clubs set archived = false where club_id = ? and archived = true", clubId) > 0;
    }

    void updateStudyGroupTitle(Long groupId, String title, String fallbackTopic) {
        String effective = (title == null || title.isBlank()) ? fallbackTopic : title.trim();
        if (effective != null && effective.length() > 120) {
            throw new IllegalArgumentException("Study group title must be at most 120 characters.");
        }
        sql.update("update study_groups set title = ? where id = ?", effective, groupId);
    }

    void recordAnnouncementAuthor(Long announcementId, Long authorId) {
        sql.update("update announcements set author_id = ? where announcement_id = ?", authorId, announcementId);
    }

    void touchAnnouncementUpdatedAt(Long announcementId) {
        sql.update("update announcements set updated_at = ? where announcement_id = ?",
                LocalDateTime.now(BAGHDAD_ZONE), announcementId);
    }

    String accountEmail(Long userId) {
        List<String> emails = sql.query("select email from accounts where user_id = ?",
                (rs, row) -> rs.getString("email"), userId);
        return emails.stream().findFirst().orElse("");
    }

    Counts counts() {
        return sql.queryForObject("""
                select (select count(*) from students),
                       (select count(*) from clubs where not archived),
                       (select count(*) from clubs where archived),
                       (select count(*) from study_groups where status = 'OPEN'
                         and meeting_date_time > (now() at time zone 'Asia/Baghdad')),
                       (select count(*) from announcements a
                         where not exists (select 1 from moderation_records r where r.announcement_id = a.announcement_id))
                """, (rs, row) -> new Counts(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5)));
    }

    static long parsePositiveId(String raw, String label) {
        if (raw == null || !raw.trim().matches("[1-9]\\d{0,18}")) {
            throw new IllegalArgumentException(label + " must be a positive integer.");
        }
        try {
            long parsed = Long.parseLong(raw.trim());
            if (parsed <= 0) {
                throw new IllegalArgumentException(label + " must be a positive integer.");
            }
            return parsed;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(label + " must be a positive integer.");
        }
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }

    private <T> Page<T> page(String query, RowMapper<T> mapper, int page, int size, Object... parameters) {
        if (page < 0 || page > 100_000 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Page must be nonnegative and size must be between 1 and 100.");
        }
        Object[] args = Arrays.copyOf(parameters, parameters.length + 2);
        args[parameters.length] = size + 1;
        args[parameters.length + 1] = (long) page * size;
        List<T> rows = sql.query(query + " limit ? offset ?", mapper, args);
        return new Page<>(List.copyOf(rows.subList(0, Math.min(size, rows.size()))), rows.size() > size);
    }

    private static <T> T one(List<T> rows, String label) {
        return rows.stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                label + " not found."));
    }

    private static ClubView club(ResultSet r, int row) throws SQLException {
        return new ClubView(r.getString("club_id"), r.getString("name"), r.getString("category"),
                r.getString("short_description"), r.getString("description"), r.getBoolean("archived"),
                r.getInt("member_count"), r.getBoolean("member"), r.getBoolean("leader"));
    }

    private static GroupView group(ResultSet r, int row) throws SQLException {
        String topic = r.getString("course_topic");
        String title = r.getString("title");
        return new GroupView(r.getString("id"), title == null || title.isBlank() ? topic : title, topic,
                r.getString("description"), date(r, "meeting_date_time"), r.getString("venue"),
                r.getInt("max_capacity"), r.getString("organizer_id"), r.getString("organizer_name"),
                r.getString("club_id"), r.getString("club_name"), r.getString("status"),
                r.getInt("member_count"), r.getBoolean("member"), r.getBoolean("organizer"));
    }

    private static Person person(ResultSet r, int row) throws SQLException {
        return new Person(r.getString("user_id"), r.getString("display_name"));
    }

    private static Notice notice(ResultSet r, int row) throws SQLException {
        var created = date(r, "created_at");
        var updated = date(r, "updated_at");
        String authorName = r.getString("author_name");
        return new Notice(r.getString("announcement_id"), r.getString("club_id"), r.getString("club_name"),
                r.getString("title"), r.getString("body"), created, updated == null ? created : updated,
                r.getString("author_id"), authorName == null || authorName.isBlank() ? "Club Leader" : authorName);
    }

    private static OffsetDateTime date(ResultSet r, String column) throws SQLException {
        LocalDateTime value = r.getObject(column, LocalDateTime.class);
        return value == null ? null : value.atZone(BAGHDAD_ZONE).toOffsetDateTime();
    }
}
