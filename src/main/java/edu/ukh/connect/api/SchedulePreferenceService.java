package edu.ukh.connect.api;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Manages account-scoped personal timetable preferences and explicitly pinned lecture sessions.
 * Accepts plain {@code Long} user IDs so this service stays portable across authentication mechanisms.
 */
@Service
public class SchedulePreferenceService {

    /** Maximum number of individual lecture sessions a student may explicitly pin. */
    public static final int MAX_PINNED_SESSIONS = 40;

    /**
     * Read projection of a student's saved personal timetable preferences.
     *
     * @param department saved department code, or empty string if unset
     * @param level saved academic level, or empty string if unset
     * @param major saved major/section, or empty string if unset
     * @param pinnedSessionIds decimal string IDs of explicitly pinned sessions
     * @param outdated true if the saved cohort no longer exists in the active timetable
     */
    public record TimetablePreferenceView(
            String department,
            String level,
            String major,
            List<String> pinnedSessionIds,
            boolean outdated) {
    }

    private final JdbcTemplate sql;

    /** Creates the preference service backed by the relational database. */
    public SchedulePreferenceService(JdbcTemplate sql) {
        this.sql = sql;
    }

    /**
     * Returns the saved timetable preferences for the given student account.
     *
     * @param actorId authenticated account ID
     * @return saved cohort, pinned session IDs, and whether the cohort is outdated
     * @throws IllegalArgumentException if {@code actorId} is null or non-positive
     */
    @Transactional(readOnly = true)
    public TimetablePreferenceView getPreferences(Long actorId) {
        requireActor(actorId);
        record Row(String dept, String level, String major) {}
        List<Row> rows = sql.query("""
                select department_code, academic_level, major_section
                from student_timetable_preferences
                where user_id = ?
                """, (rs, idx) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3)), actorId);

        List<String> pinned = sql.queryForList("""
                select sp.session_id::text
                from student_timetable_pinned_sessions sp
                join lecture_sessions ls on ls.id = sp.session_id
                where sp.user_id = ?
                order by sp.session_id
                """, String.class, actorId);

        if (rows.isEmpty()) {
            return new TimetablePreferenceView("", "", "", List.copyOf(pinned), false);
        }

        Row row = rows.getFirst();
        boolean outdated = !row.dept().isEmpty() && !cohortExists(row.dept(), row.level(), row.major());
        return new TimetablePreferenceView(row.dept(), row.level(), row.major(), List.copyOf(pinned), outdated);
    }

    /**
     * Validates and persists a student's primary timetable cohort and explicitly pinned sessions.
     *
     * @param actorId authenticated account ID
     * @param department department code (may be blank to clear cohort)
     * @param level academic level (requires non-blank department)
     * @param major major/section (requires non-blank level)
     * @param pinnedSessionIds optional list of lecture session IDs to pin
     * @return the persisted preferences view
     * @throws IllegalArgumentException if the cohort or pinned session IDs are invalid or exceed limits
     */
    @Transactional
    public TimetablePreferenceView savePreferences(
            Long actorId,
            String department,
            String level,
            String major,
            List<Long> pinnedSessionIds) {
        requireActor(actorId);
        String dept = clean(department);
        String lvl = clean(level);
        String maj = clean(major);

        if (dept.isEmpty() && (!lvl.isEmpty() || !maj.isEmpty())) {
            throw new IllegalArgumentException("Department must be selected before academic level or major.");
        }
        if (lvl.isEmpty() && !maj.isEmpty()) {
            throw new IllegalArgumentException("Academic level must be selected before major or section.");
        }
        if (!dept.isEmpty() && !cohortExists(dept, lvl, maj)) {
            throw new IllegalArgumentException("Selected department, level, or section does not exist in the current timetable.");
        }

        Set<Long> uniquePins = new LinkedHashSet<>();
        if (pinnedSessionIds != null) {
            for (Long id : pinnedSessionIds) {
                if (id == null || id <= 0) {
                    throw new IllegalArgumentException("Pinned session IDs must be positive integers.");
                }
                uniquePins.add(id);
            }
        }
        if (uniquePins.size() > MAX_PINNED_SESSIONS) {
            throw new IllegalArgumentException("You can pin at most " + MAX_PINNED_SESSIONS + " lecture sessions.");
        }
        if (!uniquePins.isEmpty()) {
            validateSessionsExist(uniquePins);
        }

        if (dept.isEmpty()) {
            sql.update("delete from student_timetable_preferences where user_id = ?", actorId);
        } else {
            sql.update("""
                    insert into student_timetable_preferences (user_id, department_code, academic_level, major_section, updated_at)
                    values (?, ?, ?, ?, now())
                    on conflict (user_id) do update
                        set department_code = excluded.department_code,
                            academic_level = excluded.academic_level,
                            major_section = excluded.major_section,
                            updated_at = now()
                    """, actorId, dept, lvl, maj);
        }

        if (pinnedSessionIds != null) {
            sql.update("delete from student_timetable_pinned_sessions where user_id = ?", actorId);
            if (!uniquePins.isEmpty()) {
                List<Object[]> batch = new ArrayList<>(uniquePins.size());
                for (Long sid : uniquePins) {
                    batch.add(new Object[]{actorId, sid});
                }
                sql.batchUpdate(
                        "insert into student_timetable_pinned_sessions (user_id, session_id) values (?, ?)",
                        batch);
            }
        }

        return getPreferences(actorId);
    }

    /**
     * Clears both the saved personal cohort and pinned sessions for the given student account.
     *
     * @param actorId authenticated account ID
     * @throws IllegalArgumentException if {@code actorId} is null or non-positive
     */
    @Transactional
    public void clearPreferences(Long actorId) {
        requireActor(actorId);
        sql.update("delete from student_timetable_preferences where user_id = ?", actorId);
        sql.update("delete from student_timetable_pinned_sessions where user_id = ?", actorId);
    }

    private boolean cohortExists(String dept, String level, String major) {
        Integer count = sql.queryForObject("""
                select count(*) from lecture_sessions
                where lower(department_code) = lower(?)
                  and (? = '' or lower(academic_level) = lower(?))
                  and (? = '' or lower(major_section) = lower(?))
                """, Integer.class, dept, level, level, major, major);
        return count != null && count > 0;
    }

    private void validateSessionsExist(Set<Long> sessionIds) {
        String placeholders = String.join(",", sessionIds.stream().map(id -> "?").toList());
        Integer existing = sql.queryForObject(
                "select count(*) from lecture_sessions where id in (" + placeholders + ")",
                Integer.class,
                sessionIds.toArray());
        if (existing == null || existing != sessionIds.size()) {
            throw new IllegalArgumentException("One or more pinned lecture sessions do not exist.");
        }
    }

    private static void requireActor(Long actorId) {
        if (actorId == null || actorId <= 0) {
            throw new IllegalArgumentException("Authenticated account ID is required.");
        }
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
