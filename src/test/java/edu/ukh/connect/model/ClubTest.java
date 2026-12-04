package edu.ukh.connect.model;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests the club membership behavior used by US-04. */
class ClubTest {
    private static final long CLUB_ID = 1L;
    private static final long STUDENT_ID = 2L;
    private static final int EXPECTED_MEMBER_COUNT = 1;

    @Test
    void add_member_does_not_count_duplicate_memberships() {
        Club club = new Club(CLUB_ID, "Robotics Club", "Technology", "Campus robotics projects");

        assertTrue(club.addMember(STUDENT_ID));
        assertFalse(club.addMember(STUDENT_ID));
        assertTrue(club.isMember(STUDENT_ID));
        assertEquals(EXPECTED_MEMBER_COUNT, club.getMemberCount());
    }
}
