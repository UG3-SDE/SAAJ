package edu.ukh.connect.api;

import edu.ukh.connect.api.ClubApiController.AnnouncementInput;
import edu.ukh.connect.api.PortalReads.Notice;
import edu.ukh.connect.api.PortalReads.Page;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AnnouncementService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST adapter for reading joined-club announcements and leader edits/deletions (US-06, US-12). */
@RestController
@RequestMapping("/api/announcements")
public class AnnouncementApiController {

    private final PortalReads reads;
    private final AnnouncementService announcements;
    private final AdminService admins;
    private final AuthenticatedAccountResolver accounts;

    public AnnouncementApiController(PortalReads reads, AnnouncementService announcements,
            AdminService admins, AuthenticatedAccountResolver accounts) {
        this.reads = reads;
        this.announcements = announcements;
        this.admins = admins;
        this.accounts = accounts;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Page<Notice> listJoined(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return reads.joinedClubAnnouncements(requireActorId(authentication), page, size);
    }

    @PutMapping("/{id}")
    @Transactional
    public Notice edit(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody AnnouncementInput input) {
        Long actorId = requireActorId(authentication);
        if (admins.isAnnouncementHidden(id)) {
            throw new IllegalStateException("Moderated announcements cannot be edited.");
        }
        Long clubId = reads.announcementClubId(id);
        announcements.edit(clubId, id, actorId, input.title(), input.body());
        reads.touchAnnouncementUpdatedAt(id);
        return reads.notice(id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        if (admins.isAnnouncementHidden(id)) {
            throw new IllegalStateException("Moderated announcements cannot be deleted.");
        }
        Long clubId = reads.announcementClubId(id);
        announcements.delete(clubId, id, actorId);
    }

    private Long requireActorId(Authentication authentication) {
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        return user.getUserId();
    }
}
