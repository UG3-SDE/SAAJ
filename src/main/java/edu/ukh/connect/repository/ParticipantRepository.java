package edu.ukh.connect.repository;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Accesses the unique participant rows while GroupService owns the group lock. */
@Repository
public class ParticipantRepository {
    private static final String VISIBLE_ROSTER = """
            from study_groups g
            join group_participants p on p.group_id = g.id
            join accounts a on a.user_id = p.student_id
            where g.id = ? and (g.organizer_id = ?
                or exists (select 1 from group_participants viewer
                           where viewer.group_id = g.id and viewer.student_id = ?)
                or exists (select 1 from administrators where user_id = ?))
            order by a.display_name, a.user_id
            """;
    private final JdbcTemplate sql;

    public ParticipantRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /** Counts seats including the organizer. */
    public int count(Long groupId) {
        return sql.queryForObject("select count(*) from group_participants where group_id = ?", Integer.class, groupId);
    }

    /** Reads roster names only when the requester organizes or participates in this group, or is an admin. */
    public List<String> findVisibleRoster(Long groupId, Long requesterId) {
        return sql.queryForList("select a.display_name\n" + VISIBLE_ROSTER,
                String.class, groupId, requesterId, requesterId, requesterId);
    }

    /** Contains only the display name, viewer marker, and an ID when the viewer may remove this participant. */
    public record VisibleParticipant(String name, boolean viewer, Long removableId) {
    }

    /** Reuses the roster authorization and supplies removal IDs only to the active group's organizer. */
    public List<VisibleParticipant> findVisibleParticipants(Long groupId, Long requesterId, LocalDateTime now) {
        return sql.query("""
                select a.display_name, p.student_id = ? as viewer,
                       case when g.organizer_id = ? and p.student_id <> g.organizer_id
                                 and g.status = 'OPEN' and g.meeting_date_time > ?
                            then p.student_id end as removable_id
                """ + VISIBLE_ROSTER, (row, index) -> new VisibleParticipant(row.getString("display_name"),
                        row.getBoolean("viewer"), row.getObject("removable_id", Long.class)),
                requesterId, requesterId, now, groupId, requesterId, requesterId, requesterId);
    }

    /** Returns false for an existing participant. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean add(Long groupId, Long studentId) {
        return sql.update("insert into group_participants values (?, ?) on conflict do nothing", groupId, studentId) == 1;
    }

    /** Returns whether a participant row was removed. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean remove(Long groupId, Long studentId) {
        return sql.update("delete from group_participants where group_id = ? and student_id = ?", groupId, studentId) == 1;
    }
}
