package edu.ukh.connect.api;

import edu.ukh.connect.api.PortalReads.Page;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Bounded, indexed SQL read projections for UKH lecture schedules.
 * Accepts plain {@code Long} user IDs so read logic stays decoupled from any specific security wrapper.
 */
@Repository
public class ScheduleReads {

    /** Maximum allowed page size for a single timetable request. */
    public static final int MAX_PAGE_SIZE = 300;
    /** Maximum allowed page index to guard against abusive offsets. */
    public static final int MAX_PAGE_INDEX = 100_000;

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final ZoneId BAGHDAD_ZONE = ZoneId.of("Asia/Baghdad");
    private static final Pattern ROOM_NUMBER_PATTERN = Pattern.compile("^([A-Za-z]+)(\\d+)(.*)$");
    private static final List<String> ACADEMIC_DAYS = List.of("Sat", "Sun", "Mon", "Tue", "Wed", "Thu");
    private static final Map<String, Integer> LEVEL_RANK = Map.ofEntries(
            Map.entry("FND", 1),
            Map.entry("UGI", 2),
            Map.entry("UGII", 3),
            Map.entry("UGIII", 4),
            Map.entry("UGIV", 5),
            Map.entry("UGV", 6),
            Map.entry("HD", 7),
            Map.entry("PGI", 8),
            Map.entry("PGII", 9),
            Map.entry("PhD", 10),
            Map.entry("PhD-PGI", 11),
            Map.entry("PhD Mid-Year Intake", 12)
    );

    /** Academic term metadata exposed to clients for semester-aware calendar export and planning. */
    public record TermConfig(
            String code,
            String label,
            String academicYear,
            String semester,
            String version,
            String startsOn,
            String endsOn,
            List<String> holidays,
            boolean datesConfigured) {
    }

    /** Available majors/sections within an academic level. */
    public record LevelOption(String level, List<String> majors) {}

    /** Available academic levels within a university department. */
    public record DepartmentOption(String code, String name, List<LevelOption> levels) {}

    /** University-wide timetable hierarchy and active academic term metadata. */
    public record ScheduleMeta(
            String termLabel,
            TermConfig term,
            List<String> days,
            List<DepartmentOption> departments,
            long totalSessions) {
    }

    /** Read projection for a single lecture session. */
    public record LectureSessionView(
            String id,
            String departmentCode,
            String departmentName,
            String level,
            String major,
            String moduleCode,
            String moduleName,
            String credits,
            String day,
            String startTime,
            String endTime,
            String room,
            String moduleLeader,
            boolean byAppointment) {
    }

    /** Availability status for a single campus classroom at a requested day and time. */
    public record RoomAvailability(
            String room,
            String building,
            boolean freeNow,
            String freeUntil,
            Integer freeMinutes,
            String nextModule,
            String occupiedUntil,
            String currentModule) {
    }

    /** Response payload for the Empty Classroom Finder endpoint. */
    public record FreeRoomsResponse(
            String day,
            String time,
            String termLabel,
            String todayDate,
            boolean inActiveTerm,
            boolean holidayToday,
            int freeCount,
            int occupiedCount,
            List<String> buildings,
            List<RoomAvailability> rooms) {
    }

    private final JdbcTemplate sql;
    private final LocalDate configuredStartDate;
    private final LocalDate configuredEndDate;
    private final List<String> configuredHolidays;

    ScheduleReads(
            JdbcTemplate sql,
            @Value("${ukh.timetable.term-start-date:}") String configuredStartDate,
            @Value("${ukh.timetable.term-end-date:}") String configuredEndDate,
            @Value("${ukh.timetable.holidays:}") String configuredHolidays) {
        this.sql = sql;
        this.configuredStartDate = parseOptionalConfigDate("ukh.timetable.term-start-date", configuredStartDate);
        this.configuredEndDate = parseOptionalConfigDate("ukh.timetable.term-end-date", configuredEndDate);
        if (this.configuredStartDate != null && this.configuredEndDate != null
                && this.configuredStartDate.isAfter(this.configuredEndDate)) {
            throw new IllegalArgumentException(
                    "Invalid semester configuration: ukh.timetable.term-start-date must not be after ukh.timetable.term-end-date.");
        }
        this.configuredHolidays = parseHolidayDates(configuredHolidays);
    }

    /**
     * Returns the full university department → level → major hierarchy and active academic term metadata.
     */
    public ScheduleMeta meta() {
        record HierarchyRow(String deptCode, String deptName, String level, String major) {}
        List<HierarchyRow> rows = sql.query("""
                select distinct department_code, department_name, academic_level, major_section
                from lecture_sessions
                order by department_code, academic_level, major_section
                """, (rs, row) -> new HierarchyRow(
                rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4)));

        Long total = sql.queryForObject("select count(*) from lecture_sessions", Long.class);
        TermConfig term = loadActiveTerm();

        Map<String, String> deptNames = new LinkedHashMap<>();
        Map<String, Map<String, Set<String>>> tree = new LinkedHashMap<>();
        for (HierarchyRow row : rows) {
            deptNames.putIfAbsent(row.deptCode(), row.deptName());
            tree.computeIfAbsent(row.deptCode(), k -> new LinkedHashMap<>())
                    .computeIfAbsent(row.level(), k -> new LinkedHashSet<>())
                    .add(row.major());
        }

        List<DepartmentOption> departments = new ArrayList<>();
        for (var entry : tree.entrySet()) {
            String code = entry.getKey();
            List<LevelOption> levels = entry.getValue().entrySet().stream()
                    .sorted(Comparator.comparingInt((Map.Entry<String, Set<String>> e) ->
                            LEVEL_RANK.getOrDefault(e.getKey(), 99))
                            .thenComparing(Map.Entry::getKey))
                    .map(e -> new LevelOption(e.getKey(), List.copyOf(e.getValue())))
                    .toList();
            departments.add(new DepartmentOption(code, deptNames.get(code), levels));
        }

        return new ScheduleMeta(
                term.label(),
                term,
                ACADEMIC_DAYS,
                List.copyOf(departments),
                total == null ? 0L : total);
    }

    /**
     * Queries bounded pages of lecture sessions. When {@code mine} is {@code false}, browsing is
     * unrestricted across all university departments and cohorts. When {@code mine} is {@code true},
     * sessions are matched using the student's explicitly pinned sessions and enrolled profile courses
     * scoped to their saved personal cohort (with cross-department elective fallback).
     *
     * @throws IllegalArgumentException if pagination bounds or the {@code day} filter are invalid
     */
    public Page<LectureSessionView> sessions(
            Long actorId,
            boolean mine,
            String department,
            String level,
            String major,
            String day,
            String search,
            int page,
            int size) {
        if (page < 0 || page > MAX_PAGE_INDEX || size < 1 || size > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException(
                    "Page must be nonnegative and size must be between 1 and " + MAX_PAGE_SIZE + ".");
        }
        String safeDept = clean(department);
        String safeLevel = clean(level);
        String safeMajor = clean(major);
        String safeDay = clean(day);
        String safeSearch = clean(search);

        String dayClause = "";
        List<Object> params = new ArrayList<>();
        if (mine) {
            // Parameter positions for pinned sessions, course matches, pin overrides, and cohort scoping
            params.add(actorId);
            params.add(actorId);
            params.add(actorId);
            params.add(actorId);
            params.add(actorId);
        }
        params.add(safeDept);
        params.add(safeDept);
        params.add(safeLevel);
        params.add(safeLevel);
        params.add(safeMajor);
        params.add(safeMajor);

        if (!safeDay.isEmpty()) {
            if ("appointment".equalsIgnoreCase(safeDay)) {
                dayClause = " and s.by_appointment = true";
            } else {
                String canonicalDay = ACADEMIC_DAYS.stream()
                        .filter(d -> d.equalsIgnoreCase(safeDay))
                        .findFirst()
                        .orElseThrow(() -> new IllegalArgumentException("Invalid day filter."));
                dayClause = " and s.day_of_week = ?";
                params.add(canonicalDay);
            }
        }

        params.add(safeSearch);
        params.add(safeSearch);
        params.add(safeSearch);
        params.add(safeSearch);
        params.add(safeSearch);

        String mineClause = mine ? """
                and (
                    exists (
                        select 1 from student_timetable_pinned_sessions sp
                        where sp.user_id = ? and sp.session_id = s.id
                    )
                    or (
                        exists (
                            select 1 from student_courses sc
                            where sc.user_id = ?
                              and (
                                  (s.module_code <> '' and lower(s.module_code) <> 'tba'
                                      and (lower(trim(sc.value)) = lower(s.module_code)
                                           or lower(trim(sc.value)) like lower(s.module_code) || ' %'
                                           or lower(trim(sc.value)) like lower(s.module_code) || '-%'
                                           or lower(trim(sc.value)) like lower(s.module_code) || ':%'))
                                  or (length(trim(sc.value)) >= 5
                                      and strpos(lower(s.module_name), lower(trim(sc.value))) > 0)
                              )
                        )
                        and not exists (
                            select 1
                            from student_timetable_pinned_sessions sp2
                            join lecture_sessions pinned_ls on pinned_ls.id = sp2.session_id
                            where sp2.user_id = ?
                              and s.module_code <> ''
                              and lower(pinned_ls.module_code) = lower(s.module_code)
                              and sp2.session_id <> s.id
                        )
                        and (
                            not exists (
                                select 1 from student_timetable_preferences pref
                                where pref.user_id = ? and pref.department_code <> ''
                            )
                            or exists (
                                select 1 from student_timetable_preferences pref
                                where pref.user_id = ?
                                  and (
                                      (lower(s.department_code) = lower(pref.department_code)
                                       and (pref.academic_level = '' or lower(s.academic_level) = lower(pref.academic_level))
                                       and (pref.major_section = '' or lower(s.major_section) = lower(pref.major_section)))
                                      or not exists (
                                          select 1 from lecture_sessions cohort_ls
                                          where lower(cohort_ls.department_code) = lower(pref.department_code)
                                            and (pref.academic_level = '' or lower(cohort_ls.academic_level) = lower(pref.academic_level))
                                            and (pref.major_section = '' or lower(cohort_ls.major_section) = lower(pref.major_section))
                                            and (
                                                (s.module_code <> '' and lower(cohort_ls.module_code) = lower(s.module_code))
                                                or (s.module_code = '' and lower(cohort_ls.module_name) = lower(s.module_name))
                                            )
                                      )
                                  )
                            )
                        )
                    )
                )
                """ : "";

        String query = """
                select s.id, s.department_code, s.department_name, s.academic_level, s.major_section,
                       s.module_code, s.module_name, s.credits, s.day_of_week, s.start_time, s.end_time,
                       s.room, s.module_leader, s.by_appointment
                from lecture_sessions s
                where 1 = 1
                """ + mineClause + """
                  and (? = '' or lower(s.department_code) = lower(?))
                  and (? = '' or lower(s.academic_level) = lower(?))
                  and (? = '' or lower(s.major_section) = lower(?))
                """ + dayClause + """
                  and (? = ''
                       or strpos(lower(s.module_code), lower(?)) > 0
                       or strpos(lower(s.module_name), lower(?)) > 0
                       or strpos(lower(s.room), lower(?)) > 0
                       or strpos(lower(s.module_leader), lower(?)) > 0)
                order by case s.day_of_week
                             when 'Sat' then 1
                             when 'Sun' then 2
                             when 'Mon' then 3
                             when 'Tue' then 4
                             when 'Wed' then 5
                             when 'Thu' then 6
                             else 7
                         end,
                         s.start_time nulls last,
                         s.module_code,
                         s.id
                limit ? offset ?
                """;

        Object[] args = Arrays.copyOf(params.toArray(), params.size() + 2);
        args[params.size()] = size + 1;
        args[params.size() + 1] = (long) page * size;

        List<LectureSessionView> rows = sql.query(query, ScheduleReads::mapSession, args);
        return new Page<>(List.copyOf(rows.subList(0, Math.min(size, rows.size()))), rows.size() > size);
    }

    /**
     * Computes classroom availability across all known campus rooms for a given UKH academic day
     * and time (defaulting to current Asia/Baghdad day/time, or Saturday 09:00 on Fridays).
     *
     * @param day optional UKH academic day ({@code Sat}–{@code Thu})
     * @param time optional wall-clock time in {@code HH:mm} format
     * @return sorted room availability (free rooms first by longest window, then occupied rooms)
     * @throws IllegalArgumentException if {@code day} or {@code time} is invalid
     */
    public FreeRoomsResponse freeRooms(String day, String time) {
        ZonedDateTime nowBaghdad = ZonedDateTime.now(BAGHDAD_ZONE);
        String safeDay = clean(day);
        String safeTime = clean(time);

        String canonicalDay;
        boolean defaultedFromFriday = false;
        if (safeDay.isEmpty()) {
            String todayShort = nowBaghdad.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH);
            if (ACADEMIC_DAYS.contains(todayShort)) {
                canonicalDay = todayShort;
            } else {
                canonicalDay = "Sat";
                defaultedFromFriday = true;
            }
        } else {
            canonicalDay = ACADEMIC_DAYS.stream()
                    .filter(d -> d.equalsIgnoreCase(safeDay))
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Invalid day filter. Use Sat through Thu."));
        }

        LocalTime queryTime;
        if (safeTime.isEmpty()) {
            queryTime = defaultedFromFriday
                    ? LocalTime.of(9, 0)
                    : nowBaghdad.toLocalTime().withSecond(0).withNano(0);
        } else {
            try {
                queryTime = LocalTime.parse(safeTime, HH_MM);
            } catch (DateTimeParseException ex) {
                throw new IllegalArgumentException("Invalid time format. Expected HH:mm (24-hour).", ex);
            }
        }

        List<String> allRooms = sql.queryForList("""
                select distinct trim(room) as room
                from lecture_sessions
                where trim(room) <> '' and lower(trim(room)) <> 'tba'
                """, String.class);

        record Slot(String room, LocalTime start, LocalTime end, String moduleLabel) {}
        List<Slot> daySlots = sql.query("""
                select trim(room) as room, start_time, end_time,
                       case when trim(module_code) <> '' and lower(trim(module_code)) <> 'tba'
                            then trim(module_code) || ' · ' || trim(module_name)
                            else trim(module_name)
                       end as module_label
                from lecture_sessions
                where by_appointment = false
                  and day_of_week = ?
                  and trim(room) <> ''
                  and lower(trim(room)) <> 'tba'
                  and start_time is not null
                  and end_time is not null
                order by room, start_time, end_time
                """, (rs, idx) -> new Slot(
                rs.getString("room"),
                rs.getObject("start_time", LocalTime.class),
                rs.getObject("end_time", LocalTime.class),
                rs.getString("module_label")), canonicalDay);

        Map<String, List<Slot>> slotsByRoom = new LinkedHashMap<>();
        for (Slot slot : daySlots) {
            slotsByRoom.computeIfAbsent(slot.room(), k -> new ArrayList<>()).add(slot);
        }

        Set<String> buildingSet = new LinkedHashSet<>();
        List<RoomAvailability> availabilities = new ArrayList<>(allRooms.size());
        int freeCount = 0;
        int occupiedCount = 0;

        for (String room : allRooms) {
            String building = extractBuilding(room);
            buildingSet.add(building);
            List<Slot> roomSlots = slotsByRoom.getOrDefault(room, List.of());

            Slot active = null;
            LocalTime busyUntil = null;
            for (Slot s : roomSlots) {
                if (!queryTime.isBefore(s.start()) && queryTime.isBefore(s.end())) {
                    if (active == null) {
                        active = s;
                    }
                    if (busyUntil == null || s.end().isAfter(busyUntil)) {
                        busyUntil = s.end();
                    }
                } else if (busyUntil != null && !s.start().isAfter(busyUntil) && s.end().isAfter(busyUntil)) {
                    // Extend busy window through back-to-back lectures with zero gap
                    busyUntil = s.end();
                }
            }

            if (active != null && busyUntil != null) {
                occupiedCount++;
                availabilities.add(new RoomAvailability(
                        room,
                        building,
                        false,
                        null,
                        null,
                        null,
                        busyUntil.format(HH_MM),
                        active.moduleLabel()));
            } else {
                freeCount++;
                Slot next = null;
                for (Slot s : roomSlots) {
                    if (s.start().isAfter(queryTime)) {
                        next = s;
                        break;
                    }
                }
                String freeUntil = next == null ? null : next.start().format(HH_MM);
                Integer freeMinutes = next == null ? null : (int) Duration.between(queryTime, next.start()).toMinutes();
                String nextModule = next == null ? null : next.moduleLabel();
                availabilities.add(new RoomAvailability(
                        room,
                        building,
                        true,
                        freeUntil,
                        freeMinutes,
                        nextModule,
                        null,
                        null));
            }
        }

        availabilities.sort(Comparator
                .comparing(RoomAvailability::freeNow).reversed()
                .thenComparing((RoomAvailability r) -> {
                    if (r.freeNow()) {
                        return r.freeMinutes() == null ? Integer.MIN_VALUE : -r.freeMinutes();
                    }
                    return r.occupiedUntil() == null ? Integer.MAX_VALUE : LocalTime.parse(r.occupiedUntil(), HH_MM).toSecondOfDay();
                })
                .thenComparing(RoomAvailability::room, ScheduleReads::compareRoomNames));

        List<String> sortedBuildings = buildingSet.stream().sorted().toList();
        TermConfig term = loadActiveTerm();
        LocalDate todayBaghdad = nowBaghdad.toLocalDate();
        String todayIso = todayBaghdad.toString();
        boolean holidayToday = term.holidays() != null && term.holidays().contains(todayIso);
        boolean inActiveTerm = !term.datesConfigured()
                || ((term.startsOn() == null || todayIso.compareTo(term.startsOn()) >= 0)
                    && (term.endsOn() == null || todayIso.compareTo(term.endsOn()) <= 0));
        return new FreeRoomsResponse(
                canonicalDay,
                queryTime.format(HH_MM),
                term.label(),
                todayIso,
                inActiveTerm,
                holidayToday,
                freeCount,
                occupiedCount,
                sortedBuildings,
                List.copyOf(availabilities));
    }

    private static String extractBuilding(String room) {
        if (room == null || room.isEmpty()) {
            return "Other";
        }
        char first = Character.toUpperCase(room.charAt(0));
        return Character.isLetter(first) ? String.valueOf(first) : "Other";
    }

    private static int compareRoomNames(String a, String b) {
        Matcher ma = ROOM_NUMBER_PATTERN.matcher(a);
        Matcher mb = ROOM_NUMBER_PATTERN.matcher(b);
        if (ma.matches() && mb.matches()) {
            int prefixCmp = ma.group(1).compareToIgnoreCase(mb.group(1));
            if (prefixCmp != 0) {
                return prefixCmp;
            }
            int numCmp = Integer.compare(Integer.parseInt(ma.group(2)), Integer.parseInt(mb.group(2)));
            if (numCmp != 0) {
                return numCmp;
            }
        }
        return a.compareToIgnoreCase(b);
    }

    private TermConfig loadActiveTerm() {
        List<TermConfig> terms = sql.query("""
                select term_code, term_label, academic_year, semester, timetable_version, starts_on, ends_on
                from academic_terms
                where active = true
                order by term_code
                limit 1
                """, (rs, idx) -> {
            Date dbStart = rs.getDate("starts_on");
            Date dbEnd = rs.getDate("ends_on");
            LocalDate start = configuredStartDate != null
                    ? configuredStartDate
                    : (dbStart == null ? null : dbStart.toLocalDate());
            LocalDate end = configuredEndDate != null
                    ? configuredEndDate
                    : (dbEnd == null ? null : dbEnd.toLocalDate());
            if (start != null && end != null && start.isAfter(end)) {
                throw new IllegalArgumentException(
                        "Invalid academic term date range: starts_on must not be after ends_on.");
            }
            return new TermConfig(
                    rs.getString("term_code"),
                    rs.getString("term_label"),
                    rs.getString("academic_year"),
                    rs.getString("semester"),
                    rs.getString("timetable_version"),
                    start == null ? null : start.toString(),
                    end == null ? null : end.toString(),
                    configuredHolidays,
                    start != null && end != null);
        });

        if (!terms.isEmpty()) {
            return terms.getFirst();
        }
        return new TermConfig(
                "AY26-27-S1-V08",
                "AY26-27 Semester I (V-08)",
                "2026-2027",
                "Semester I",
                "V-08",
                configuredStartDate == null ? null : configuredStartDate.toString(),
                configuredEndDate == null ? null : configuredEndDate.toString(),
                configuredHolidays,
                configuredStartDate != null && configuredEndDate != null);
    }

    private static LocalDate parseOptionalConfigDate(String propertyName, String raw) {
        String trimmed = clean(raw);
        if (trimmed.isEmpty()) {
            return null;
        }
        try {
            return LocalDate.parse(trimmed);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Invalid ISO date for " + propertyName + ": '" + trimmed + "'. Expected YYYY-MM-DD.", ex);
        }
    }

    private static List<String> parseHolidayDates(String raw) {
        String cleaned = clean(raw);
        if (cleaned.isEmpty()) {
            return List.of();
        }
        List<String> dates = new ArrayList<>();
        for (String part : cleaned.split(",")) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            try {
                dates.add(LocalDate.parse(trimmed).toString());
            } catch (DateTimeParseException ex) {
                throw new IllegalArgumentException(
                        "Invalid ISO holiday date in ukh.timetable.holidays: '" + trimmed + "'. Expected YYYY-MM-DD.", ex);
            }
        }
        return List.copyOf(dates);
    }

    private static LectureSessionView mapSession(ResultSet rs, int row) throws SQLException {
        LocalTime start = rs.getObject("start_time", LocalTime.class);
        LocalTime end = rs.getObject("end_time", LocalTime.class);
        return new LectureSessionView(
                rs.getString("id"),
                rs.getString("department_code"),
                rs.getString("department_name"),
                rs.getString("academic_level"),
                rs.getString("major_section"),
                rs.getString("module_code"),
                rs.getString("module_name"),
                rs.getString("credits"),
                rs.getString("day_of_week"),
                start == null ? null : start.format(HH_MM),
                end == null ? null : end.format(HH_MM),
                rs.getString("room"),
                rs.getString("module_leader"),
                rs.getBoolean("by_appointment"));
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
