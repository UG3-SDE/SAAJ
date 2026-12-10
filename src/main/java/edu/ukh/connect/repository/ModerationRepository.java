package edu.ukh.connect.repository;

import edu.ukh.connect.service.AdminService.ModerationAction;
import edu.ukh.connect.service.AdminService.ModerationRecord;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Stores moderation history and resolves administrator assignments. */
@Repository
public class ModerationRepository {
    private final JdbcTemplate sql;

    public ModerationRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /** Tests the server-side administrator assignment. */
    public boolean isAdmin(Long id) {
        return sql.queryForObject("select exists(select 1 from administrators where user_id = ?)", Boolean.class, id);
    }

    /** Checks that the announcement exists and prevents deletion until the caller's transaction ends. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean lockAnnouncementForModeration(Long announcementId) {
        return sql.queryForObject("""
                select exists(select 1 from announcements where announcement_id = ? for key share)
                """, Boolean.class, announcementId);
    }

    /** Records a hide exactly once per live announcement and remembers the original target ID. */
    public boolean hide(ModerationRecord entry) {
        Long targetId = entry.getTargetId();
        return sql.update("""
                insert into moderation_records(action, announcement_id, historical_announcement_id,
                    admin_id, reason, recorded_at)
                values (?, ?, ?, ?, ?, ?) on conflict (announcement_id) do nothing
                """, entry.getAction().name(), targetId, targetId, entry.getAdminId(),
                entry.getReason(), entry.getTimestamp()) == 1;
    }

    /** Tests the visibility of one announcement. */
    public boolean isHidden(Long id) {
        return sql.queryForObject("select exists(select 1 from moderation_records where announcement_id = ?)",
                Boolean.class, id);
    }

    /** Retrieves the IDs hidden by direct moderation. */
    public Set<Long> hiddenIds() {
        return Set.copyOf(sql.queryForList("select announcement_id from moderation_records where announcement_id is not null",
                Long.class));
    }

    /** Appends a group action within the same transaction as the status change. */
    public void recordGroupAction(ModerationRecord entry) {
        sql.update("""
                insert into moderation_records(action, group_id, admin_id, reason, recorded_at)
                values (?, ?, ?, ?, ?)
                """, entry.getAction().name(), entry.getTargetId(), entry.getAdminId(),
                entry.getReason(), entry.getTimestamp());
    }

    /** Retrieves actions in insertion order, including the original ID of a deleted announcement. */
    public List<ModerationRecord> history() {
        return sql.query("""
                select action, coalesce(historical_announcement_id, group_id), admin_id, reason, recorded_at
                from moderation_records order by id
                """, (row, index) -> new ModerationRecord(ModerationAction.valueOf(row.getString(1)),
                row.getLong(2), row.getLong(3), row.getString(4), row.getObject(5, LocalDateTime.class)));
    }
}
