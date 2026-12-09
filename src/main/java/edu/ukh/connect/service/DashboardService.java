package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.DashboardClubFeed;
import edu.ukh.connect.model.DashboardClubFeed.JoinedClub;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads member-visible club activity for the student dashboard (US-06, US-12). */
@Service
public class DashboardService {
    private final ClubService clubs;
    private final AnnouncementService announcements;

    /** Creates the dashboard service with the existing club and announcement reads. */
    public DashboardService(ClubService clubs, AnnouncementService announcements) {
        this.clubs = clubs;
        this.announcements = announcements;
    }

    /**
     * Returns the requester's active joined clubs and visible announcements, newest first.
     * The caller supplies the signed-in student's ID. An absent or invalid ID yields an empty feed.
     */
    @Transactional(readOnly = true)
    public DashboardClubFeed getClubFeed(Long requesterId) {
        if (requesterId == null || requesterId <= 0) {
            return new DashboardClubFeed(List.of(), List.of());
        }

        List<JoinedClub> joinedClubs = clubs.getJoinedClubs(requesterId).stream()
                .filter(club -> !club.isArchived())
                .map(club -> new JoinedClub(club.getClubId(), club.getName()))
                .toList();
        List<Announcement> visibleAnnouncements = joinedClubs.stream()
                .flatMap(club -> announcements.listVisibleForMember(club.clubId(), requesterId).stream())
                .sorted(Comparator.comparing(Announcement::getCreatedAt)
                        .thenComparing(Announcement::getAnnouncementId).reversed())
                .toList();
        return new DashboardClubFeed(joinedClubs, visibleAnnouncements);
    }
}
