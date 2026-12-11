package edu.ukh.connect.model;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Tests the club model's description boundary for US-05 AC1. */
class ClubDescriptionBoundaryTest {
    private static final int MAX_DESCRIPTION_LENGTH = 500;

    @Test
    void assignedLeaderCanSaveDescriptionAtMaximumLength() {
        // Setup
        long leaderId = 2L;
        String clubName = "UKH Engineering Club";
        Club club = new Club(clubName, "Engineering", "Weekly workshops.");
        club.assignLeader(leaderId);
        String description = "A".repeat(MAX_DESCRIPTION_LENGTH);

        // Call
        club.updateDetails(leaderId, clubName, description);

        // Assertion
        assertEquals(description, club.getDescription());
    }
}
