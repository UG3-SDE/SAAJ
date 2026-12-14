package edu.ukh.connect.api;

import edu.ukh.connect.api.PortalReads.ClubView;
import edu.ukh.connect.api.PortalReads.GroupView;
import edu.ukh.connect.api.PortalReads.Notice;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST adapter aggregating the personalized student dashboard (US-12). */
@RestController
@RequestMapping("/api/dashboard")
public class DashboardApiController {

    public record DashboardView(List<ClubView> joinedClubs,
                                List<GroupView> upcomingGroups,
                                List<Notice> recentAnnouncements) {}

    private final PortalReads reads;
    private final AdminService admins;
    private final AuthenticatedAccountResolver accounts;

    public DashboardApiController(PortalReads reads, AdminService admins, AuthenticatedAccountResolver accounts) {
        this.reads = reads;
        this.admins = admins;
        this.accounts = accounts;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public DashboardView overview(
            Authentication authentication,
            @RequestParam(defaultValue = "4") int announcementLimit) {
        if (announcementLimit < 1 || announcementLimit > 20) {
            throw new IllegalArgumentException("Announcement limit must be between 1 and 20.");
        }
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        Long actorId = user.getUserId();
        boolean admin = admins.isAdmin(actorId);
        List<ClubView> joinedClubs = reads.clubs(actorId, admin, "joined", "", "", 0, 50).items();
        List<GroupView> upcomingGroups = reads.groups(actorId, admin, "mine", "upcoming", "", "", "", 0, 50).items();
        List<Notice> announcements = reads.joinedClubAnnouncements(actorId, 0, announcementLimit).items();
        return new DashboardView(joinedClubs, upcomingGroups, announcements);
    }
}
