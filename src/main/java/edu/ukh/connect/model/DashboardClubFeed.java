package edu.ukh.connect.model;

import java.util.List;

/** Active joined clubs and visible announcements for one student's dashboard. */
public record DashboardClubFeed(List<JoinedClub> joinedClubs, List<Announcement> announcements) {

    /** Copies both lists for use by the dashboard. */
    public DashboardClubFeed {
        joinedClubs = List.copyOf(joinedClubs);
        announcements = List.copyOf(announcements);
    }

    /** Identifies a joined club for display and navigation. */
    public record JoinedClub(Long clubId, String name) {
    }
}
