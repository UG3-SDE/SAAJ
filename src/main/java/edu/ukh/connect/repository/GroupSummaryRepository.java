package edu.ukh.connect.repository;

import edu.ukh.connect.model.GroupSummary;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads public group details and seat counts together from PostgreSQL. */
@Repository
public class GroupSummaryRepository {
    private final JdbcTemplate sql;

    /** Uses the application's transactional data source for summary reads. */
    public GroupSummaryRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /** Lists upcoming sessions for the requested club, including full sessions. */
    public List<GroupSummary> findUpcomingClubGroups(Long clubId, LocalDateTime now) {
        return findUpcoming("g.club_id = ?", now, clubId);
    }

    /** Lists upcoming groups organized by the student or containing their participant row. */
    public List<GroupSummary> findUpcomingStudentGroups(Long studentId, LocalDateTime now) {
        return findUpcoming("""
                (g.organizer_id = ? or exists (
                    select 1 from group_participants member
                    where member.group_id = g.id and member.student_id = ?))
                """, now, studentId, studentId);
    }

    private List<GroupSummary> findUpcoming(String scope, Object... parameters) {
        return sql.query("""
                select g.id, g.course_topic, g.meeting_date_time, g.venue, a.display_name,
                       count(p.student_id) as occupied, g.max_capacity
                from study_groups g
                join accounts a on a.user_id = g.organizer_id
                left join group_participants p on p.group_id = g.id
                where g.status = 'OPEN' and g.meeting_date_time > ? and %s
                group by g.id, a.display_name
                order by g.meeting_date_time, g.id
                """.formatted(scope), (row, index) -> new GroupSummary(row.getLong("id"), row.getString("course_topic"),
                        row.getObject("meeting_date_time", LocalDateTime.class), row.getString("venue"),
                        row.getString("display_name"), row.getInt("occupied"), row.getInt("max_capacity")),
                parameters);
    }
}
