package edu.ukh.connect.model;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests the club membership behavior used by US-04. */
class ClubTest {
    private static final long STUDENT_ID = 2L;
    private static final int EXPECTED_MEMBER_COUNT = 1;

    @Test
    void transientClubsWithIdenticalDetailsHaveDistinctIdentities() {
        Club first = new Club("Chess", "Games", "Practice");
        Club second = new Club("Chess", "Games", "Practice");
        assertTrue(first.equals(first));
        assertFalse(first.equals(second));
        assertEquals(2, java.util.Set.of(first, second).size());
    }

    @Test
    void add_member_does_not_count_duplicate_memberships() {
        Club club = new Club("Robotics Club", "Technology", "Campus robotics projects");

        assertTrue(club.addMember(STUDENT_ID));
        assertFalse(club.addMember(STUDENT_ID));
        assertTrue(club.isMember(STUDENT_ID));
        assertEquals(EXPECTED_MEMBER_COUNT, club.getMemberCount());
    }
}
