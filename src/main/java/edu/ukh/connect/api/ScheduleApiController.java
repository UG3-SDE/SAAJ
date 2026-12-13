package edu.ukh.connect.api;

import edu.ukh.connect.api.PortalReads.Page;
import edu.ukh.connect.api.SchedulePreferenceService.TimetablePreferenceView;
import edu.ukh.connect.api.ScheduleReads.FreeRoomsResponse;
import edu.ukh.connect.api.ScheduleReads.LectureSessionView;
import edu.ukh.connect.api.ScheduleReads.ScheduleMeta;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * REST endpoints for browsing university-wide UKH lecture timetables and managing
 * account-scoped personal timetable preferences.
 */
@RestController
@RequestMapping("/api/schedules")
public class ScheduleApiController {

    /** Request body for updating a student's saved primary cohort and pinned sessions. */
    public record SavePreferencesRequest(
            String department,
            String level,
            String major,
            List<Long> pinnedSessionIds) {
    }

    private final ScheduleReads reads;
    private final SchedulePreferenceService preferences;
    private final AuthenticatedAccountResolver accounts;

    /** Creates the timetable controller backed by schedule reads and preference persistence. */
    public ScheduleApiController(ScheduleReads reads, SchedulePreferenceService preferences,
            AuthenticatedAccountResolver accounts) {
        this.reads = reads;
        this.preferences = preferences;
        this.accounts = accounts;
    }

    /** Returns university-wide timetable hierarchy and active academic term metadata. */
    @GetMapping("/meta")
    @Transactional(readOnly = true)
    public ScheduleMeta meta() {
        return reads.meta();
    }

    /** Returns a bounded page of lecture sessions for unrestricted browsing or personal courses. */
    @GetMapping
    @Transactional(readOnly = true)
    public Page<LectureSessionView> list(
            Authentication authentication,
            @RequestParam(defaultValue = "false") boolean mine,
            @RequestParam(defaultValue = "") String department,
            @RequestParam(defaultValue = "") String level,
            @RequestParam(defaultValue = "") String major,
            @RequestParam(defaultValue = "") String day,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "200") int size) {
        return reads.sessions(requireActorId(authentication), mine, department, level, major, day, search, page, size);
    }

    /** Returns university-wide classroom availability for a given UKH day and time. */
    @GetMapping("/rooms/free")
    @Transactional(readOnly = true)
    public FreeRoomsResponse freeRooms(
            @RequestParam(defaultValue = "") String day,
            @RequestParam(defaultValue = "") String time) {
        return reads.freeRooms(day, time);
    }

    /** Returns the authenticated student's saved primary timetable cohort and pinned sessions. */
    @GetMapping("/preferences")
    public TimetablePreferenceView getPreferences(Authentication authentication) {
        return preferences.getPreferences(requireActorId(authentication));
    }

    /** Saves or updates the authenticated student's primary timetable cohort and pinned sessions. */
    @PutMapping("/preferences")
    public TimetablePreferenceView savePreferences(
            Authentication authentication,
            @RequestBody SavePreferencesRequest request) {
        return preferences.savePreferences(
                requireActorId(authentication),
                request.department(),
                request.level(),
                request.major(),
                request.pinnedSessionIds());
    }

    /** Clears the authenticated student's saved timetable cohort and pinned sessions. */
    @DeleteMapping("/preferences")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearPreferences(Authentication authentication) {
        preferences.clearPreferences(requireActorId(authentication));
    }

    private Long requireActorId(Authentication authentication) {
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        return user.getUserId();
    }
}
