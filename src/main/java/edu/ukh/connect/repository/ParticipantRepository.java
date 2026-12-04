package edu.ukh.connect.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Accesses the unique participant rows while GroupService owns the group lock. */
@Repository
public class ParticipantRepository {
    private final JdbcTemplate sql;

    public ParticipantRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /** Counts seats including the organizer. */
    public int count(Long groupId) {
        return sql.queryForObject("select count(*) from group_participants where group_id = ?", Integer.class, groupId);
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
