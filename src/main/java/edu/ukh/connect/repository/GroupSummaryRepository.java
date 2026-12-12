package edu.ukh.connect.repository;

import edu.ukh.connect.model.GroupSummary;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads public group details and seat counts together from PostgreSQL. */
@Repository
public class GroupSummaryRepository {
    private static final String UPCOMING = "g.status = 'OPEN' and g.meeting_date_time > ?";
    private final JdbcTemplate sql;

    /** Uses the application's transactional data source for summary reads. */
    public GroupSummaryRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /** Lists upcoming sessions for the requested club, including full sessions. */
    public List<GroupSummary> findUpcomingClubGroups(Long clubId, LocalDateTime now) {
        return findSummaries(UPCOMING + " and g.club_id = ?", false, now, clubId);
    }

    /** Lists upcoming groups organized by the student or containing their participant row. */
    public List<GroupSummary> findUpcomingStudentGroups(Long studentId, LocalDateTime now) {
        return findSummaries(UPCOMING + """
                 and (g.organizer_id = ? or exists (
                    select 1 from group_participants member
                    where member.group_id = g.id and member.student_id = ?))
                """, false, now, studentId, studentId);
    }

    /** Filters upcoming groups by literal topic or venue text, optional club, and seat availability. */
    public List<GroupSummary> findUpcomingGroups(String keyword, Long clubId,
            boolean availableOnly, LocalDateTime now) {
        return findSummaries(UPCOMING + """
                 and (cast(? as bigint) is null or g.club_id = ?)
                 and (strpos(lower(g.course_topic), lower(?)) > 0 or strpos(lower(g.venue), lower(?)) > 0)
                """, availableOnly, now, clubId, clubId, keyword, keyword);
    }

    /** Reads the organizer name and occupied seat count for one group. */
    public Optional<GroupSummary> findGroupSummary(Long groupId) {
        return findSummaries("g.id = ?", false, groupId).stream().findFirst();
    }

    private List<GroupSummary> findSummaries(String scope, boolean availableOnly, Object... parameters) {
        String availability = availableOnly ? "having count(p.student_id) < g.max_capacity" : "";
        return sql.query("""
                select g.id, g.course_topic, g.meeting_date_time, g.venue, a.display_name,
                       count(p.student_id) as occupied, g.max_capacity
                from study_groups g
                join accounts a on a.user_id = g.organizer_id
                left join group_participants p on p.group_id = g.id
                where %s
                group by g.id, a.display_name
                %s
                order by g.meeting_date_time, g.id
                """.formatted(scope, availability), (row, index) -> new GroupSummary(row.getLong("id"),
                        row.getString("course_topic"), row.getObject("meeting_date_time", LocalDateTime.class),
                        row.getString("venue"), row.getString("display_name"), row.getInt("occupied"),
                        row.getInt("max_capacity")),
                parameters);
    }
}
