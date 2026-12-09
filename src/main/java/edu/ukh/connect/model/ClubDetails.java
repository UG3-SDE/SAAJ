package edu.ukh.connect.model;

import java.util.List;

/** Display data for an active club, with leader names and a membership count. */
public record ClubDetails(Long clubId, String name, String category, String description,
        int memberCount, List<String> leaderNames) {

    /** Copies the leader names so callers cannot change the returned details. */
    public ClubDetails {
        leaderNames = List.copyOf(leaderNames);
    }
}
