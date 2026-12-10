package edu.ukh.connect.model;

import java.util.List;

/** Club activity and upcoming study groups for one student's dashboard. */
public record DashboardDetails(DashboardClubFeed clubFeed, List<GroupSummary> upcomingGroups) {

    /** Copies the upcoming summaries for use by the dashboard. */
    public DashboardDetails {
        upcomingGroups = List.copyOf(upcomingGroups);
    }
}
