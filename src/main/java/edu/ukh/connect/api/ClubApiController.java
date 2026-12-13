package edu.ukh.connect.api;

import edu.ukh.connect.api.PortalReads.ClubView;
import edu.ukh.connect.api.PortalReads.Notice;
import edu.ukh.connect.api.PortalReads.Page;
import edu.ukh.connect.api.PortalReads.Person;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AnnouncementService;
import edu.ukh.connect.service.ClubService;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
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

/** REST adapter for club discovery, membership workflows, leader edits, and club announcements. */
@RestController
@RequestMapping("/api/clubs")
public class ClubApiController {

    public record MembershipView(String clubId, boolean member, int memberCount) {}
    public record DescriptionInput(String shortDescription, String description) {}
    public record AnnouncementInput(String title, String body) {}

    private final PortalReads reads;
    private final ClubService clubs;
    private final AnnouncementService announcements;
    private final AdminService admins;
    private final AuthenticatedAccountResolver accounts;

    public ClubApiController(PortalReads reads, ClubService clubs, AnnouncementService announcements,
            AdminService admins, AuthenticatedAccountResolver accounts) {
        this.reads = reads;
        this.clubs = clubs;
        this.announcements = announcements;
        this.admins = admins;
        this.accounts = accounts;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Page<ClubView> list(
            Authentication authentication,
            @RequestParam(defaultValue = "active") String scope,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        Long actorId = requireActorId(authentication);
        return reads.clubs(actorId, admins.isAdmin(actorId), scope, search, category, page, size);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ClubView detail(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        return reads.club(actorId, id, admins.isAdmin(actorId));
    }

    @GetMapping("/{id}/leaders")
    @Transactional(readOnly = true)
    public List<Person> leaders(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        reads.club(actorId, id, admins.isAdmin(actorId));
        return reads.leaders(id);
    }

    @PostMapping("/{id}/join")
    public MembershipView join(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        ClubService.JoinClubResult result = clubs.joinClub(actorId, id);
        if (result.isSuccess()) {
            return new MembershipView(id.toString(), true, result.getMemberCount());
        }
        if (result.getStatus() == ClubRepository.JoinStatus.NOT_FOUND) {
            throw new NoSuchElementException(result.getMessage());
        }
        throw new IllegalStateException(result.getMessage());
    }

    @PostMapping("/{id}/leave")
    public MembershipView leave(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        ClubService.LeaveClubResult result = clubs.leaveClub(actorId, id);
        if (result.isSuccess()) {
            return new MembershipView(id.toString(), false, result.getMemberCount());
        }
        if (result.getStatus() == ClubService.LeaveStatus.NOT_FOUND) {
            throw new NoSuchElementException(result.getMessage());
        }
        throw new IllegalStateException(result.getMessage());
    }

    @PutMapping("/{id}/description")
    @Transactional
    public ClubView updateDescription(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody DescriptionInput input) {
        Long actorId = requireActorId(authentication);
        Club existing = clubs.getClubById(id)
                .orElseThrow(() -> new NoSuchElementException("Club not found."));
        clubs.updateClubDetails(id, actorId, existing.getName(), input.description());
        reads.updateClubShortDescription(id, input.shortDescription(), input.description());
        return reads.club(actorId, id, admins.isAdmin(actorId));
    }

    @GetMapping("/{id}/announcements")
    @Transactional(readOnly = true)
    public Page<Notice> clubAnnouncements(
            Authentication authentication,
            @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        Long actorId = requireActorId(authentication);
        boolean admin = admins.isAdmin(actorId);
        Club club = clubs.getClubById(id)
                .orElseThrow(() -> new NoSuchElementException("Club not found."));
        if (!admin && (club.isArchived() || !club.isMember(actorId))) {
            throw new SecurityException("Only club members or administrators can view club announcements.");
        }
        return reads.clubAnnouncements(id, page, size);
    }

    @PostMapping("/{id}/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Notice publishAnnouncement(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody AnnouncementInput input) {
        Long actorId = requireActorId(authentication);
        Announcement created = announcements.publish(id, actorId, input.title(), input.body());
        reads.recordAnnouncementAuthor(created.getAnnouncementId(), actorId);
        return reads.notice(created.getAnnouncementId());
    }

    private Long requireActorId(Authentication authentication) {
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        return user.getUserId();
    }
}
