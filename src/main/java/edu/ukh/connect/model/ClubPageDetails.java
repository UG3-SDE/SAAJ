package edu.ukh.connect.model;

import java.util.List;

/** Club display details and related content visible to the requester. */
public record ClubPageDetails(ClubDetails club, List<Announcement> announcements, List<GroupSummary> upcomingGroups) {

    /** Copies both lists for use by the club page. */
    public ClubPageDetails {
        announcements = List.copyOf(announcements);
        upcomingGroups = List.copyOf(upcomingGroups);
    }
}
