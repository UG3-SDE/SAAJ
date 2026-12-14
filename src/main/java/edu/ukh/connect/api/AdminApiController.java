package edu.ukh.connect.api;

import static edu.ukh.connect.service.AdminService.BAGHDAD_ZONE;

import edu.ukh.connect.api.PortalReads.ClubView;
import edu.ukh.connect.api.PortalReads.Counts;
import edu.ukh.connect.api.PortalReads.GroupView;
import edu.ukh.connect.api.PortalReads.ModerationEntryView;
import edu.ukh.connect.api.PortalReads.Notice;
import edu.ukh.connect.api.PortalReads.Page;
import edu.ukh.connect.api.PortalReads.Person;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST adapter for administrator governance and direct content moderation (US-13, US-14). */
@RestController
@RequestMapping("/api/admin")
public class AdminApiController {

    public record ClubInput(String name, String category, String shortDescription, String description) {}
    public record LeaderInput(String studentId) {}
    public record ModerationInput(String reason) {}
    public record ModerationStatus(String action, String targetId) {}

    private final PortalReads reads;
    private final AdminService admins;
    private final AuthenticatedAccountResolver accounts;

    public AdminApiController(PortalReads reads, AdminService admins, AuthenticatedAccountResolver accounts) {
        this.reads = reads;
        this.admins = admins;
        this.accounts = accounts;
    }

    @GetMapping("/counts")
    @Transactional(readOnly = true)
    public Counts counts(Authentication authentication) {
        requireAdminId(authentication);
        return reads.counts();
    }

    @GetMapping("/students")
    @Transactional(readOnly = true)
    public Page<Person> students(
            Authentication authentication,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        requireAdminId(authentication);
        return reads.students(search, page, size);
    }

    @GetMapping("/clubs")
    @Transactional(readOnly = true)
    public Page<ClubView> clubs(
            Authentication authentication,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        Long adminId = requireAdminId(authentication);
        return reads.clubs(adminId, true, "all", search, category, page, size);
    }

    @PostMapping("/clubs")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ClubView createClub(Authentication authentication, @RequestBody ClubInput input) {
        Long adminId = requireAdminId(authentication);
        Club created = admins.createClub(adminId, input.name(), input.category(), input.description());
        reads.updateClubShortDescription(created.getClubId(), input.shortDescription(), input.description());
        return reads.club(adminId, created.getClubId(), true);
    }

    @PutMapping("/clubs/{id}")
    @Transactional
    public ClubView editClub(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody ClubInput input) {
        Long adminId = requireAdminId(authentication);
        admins.editClub(adminId, id, input.name(), input.category(), input.description());
        reads.updateClubShortDescription(id, input.shortDescription(), input.description());
        return reads.club(adminId, id, true);
    }

    @PostMapping("/clubs/{id}/archive")
    public ClubView archiveClub(Authentication authentication, @PathVariable Long id) {
        Long adminId = requireAdminId(authentication);
        if (!admins.archiveClub(adminId, id)) {
            throw new IllegalStateException("Club is already archived.");
        }
        return reads.club(adminId, id, true);
    }

    @PostMapping("/clubs/{id}/restore")
    @Transactional
    public ClubView restoreClub(Authentication authentication, @PathVariable Long id) {
        Long adminId = requireAdminId(authentication);
        if (!reads.restoreClub(id)) {
            throw new IllegalStateException("Club is already active.");
        }
        return reads.club(adminId, id, true);
    }

    @PostMapping("/clubs/{id}/leaders")
    public List<Person> assignLeader(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody LeaderInput input) {
        Long adminId = requireAdminId(authentication);
        Long studentId = PortalReads.parsePositiveId(input.studentId(), "Student ID");
        admins.assignClubLeader(adminId, id, studentId);
        return reads.leaders(id);
    }

    @DeleteMapping("/clubs/{id}/leaders/{studentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeLeader(
            Authentication authentication,
            @PathVariable Long id,
            @PathVariable Long studentId) {
        Long adminId = requireAdminId(authentication);
        if (!admins.removeClubLeader(adminId, id, studentId)) {
            throw new NoSuchElementException("Student is not an assigned leader of this club.");
        }
    }

    @GetMapping("/announcements")
    @Transactional(readOnly = true)
    public Page<Notice> announcements(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        requireAdminId(authentication);
        return reads.allVisibleAnnouncements(page, size);
    }

    @PostMapping("/announcements/{id}/hide")
    public ModerationStatus hideAnnouncement(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody ModerationInput input) {
        Long adminId = requireAdminId(authentication);
        if (!admins.hideAnnouncement(adminId, id, input.reason())) {
            throw new IllegalStateException("Announcement has already been hidden.");
        }
        return new ModerationStatus(AdminService.ModerationAction.HIDE_ANNOUNCEMENT.name(), id.toString());
    }

    @GetMapping("/study-groups")
    @Transactional(readOnly = true)
    public Page<GroupView> studyGroups(
            Authentication authentication,
            @RequestParam(defaultValue = "all") String state,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        Long adminId = requireAdminId(authentication);
        return reads.groups(adminId, true, "all", state, search, "", "", page, size);
    }

    @PostMapping("/study-groups/{id}/cancel")
    public GroupView cancelStudyGroup(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody ModerationInput input) {
        Long adminId = requireAdminId(authentication);
        if (!admins.cancelStudyGroup(adminId, id, input.reason())) {
            throw new IllegalStateException("Study group is already cancelled.");
        }
        return reads.group(adminId, id, true);
    }

    @PostMapping("/study-groups/{id}/archive")
    public GroupView archiveStudyGroup(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody ModerationInput input) {
        Long adminId = requireAdminId(authentication);
        if (!admins.archiveStudyGroup(adminId, id, input.reason())) {
            throw new IllegalStateException("Study group is already archived.");
        }
        return reads.group(adminId, id, true);
    }

    @GetMapping("/moderation")
    @Transactional(readOnly = true)
    public List<ModerationEntryView> moderationLog(Authentication authentication) {
        Long adminId = requireAdminId(authentication);
        return admins.getModerationLog(adminId).stream()
                .map(entry -> new ModerationEntryView(
                        entry.getAction().name(),
                        entry.getTargetId().toString(),
                        entry.getAdminId().toString(),
                        entry.getReason(),
                        entry.getTimestamp().atZone(BAGHDAD_ZONE).toOffsetDateTime()))
                .toList();
    }

    private Long requireAdminId(Authentication authentication) {
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        Long id = user.getUserId();
        if (!admins.isAdmin(id)) {
            throw new SecurityException("Administrator privileges are required for this action.");
        }
        return id;
    }
}
