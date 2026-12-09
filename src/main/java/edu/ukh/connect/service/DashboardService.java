package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.DashboardClubFeed;
import edu.ukh.connect.model.DashboardClubFeed.JoinedClub;
import edu.ukh.connect.model.DashboardDetails;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads club activity and upcoming study groups for the student dashboard (US-06, US-12). */
@Service
public class DashboardService {
    private final ClubService clubs;
    private final AnnouncementService announcements;
    private final GroupService groups;

    /** Creates the dashboard service with the existing club, announcement and group reads. */
    public DashboardService(ClubService clubs, AnnouncementService announcements, GroupService groups) {
        this.clubs = clubs;
        this.announcements = announcements;
        this.groups = groups;
    }

    /**
     * Returns the signed-in student's club feed and upcoming joined or organized study groups.
     * The caller supplies the signed-in student's ID. An absent or invalid ID yields empty sections.
     */
    @Transactional(readOnly = true)
    public DashboardDetails getDashboard(Long requesterId) {
        return new DashboardDetails(getClubFeed(requesterId), groups.getUpcomingStudentGroups(requesterId));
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
