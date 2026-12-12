package edu.ukh.connect.model;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Unit tests for Club boundary validation, US-04 membership rules, and US-05 edit guards. */
class ClubRulesTest {

    private static final Long LEADER_ID = 10L;
    private static final Long MEMBER_ID = 20L;
    private static final Long OUTSIDER_ID = 30L;
    private static final Long ZERO_ID = 0L;
    private static final Long NEGATIVE_ID = -5L;
    private static final String VALID_NAME = "UKH Engineering Club";
    private static final String VALID_CATEGORY = "Engineering";
    private static final String VALID_DESCRIPTION = "Robotics, CAD, and student engineering workshops.";

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "\t\n"})
    void rejectsNullEmptyAndBlankClubNames(String invalidName) {
        assertThrows(
                IllegalArgumentException.class,
                () -> new Club(invalidName, VALID_CATEGORY, VALID_DESCRIPTION));
    }

    @Test
    void acceptsExactMaximumFieldLengthsAndRejectsOneCharacterOver() {
        String maxName = "N".repeat(Club.MAX_NAME_LENGTH);
        String maxCategory = "C".repeat(Club.MAX_CATEGORY_LENGTH);
        String maxDescription = "D".repeat(Club.MAX_DESCRIPTION_LENGTH);

        Club club = new Club(maxName, maxCategory, maxDescription);

        assertEquals(Club.MAX_NAME_LENGTH, club.getName().length());
        assertEquals(Club.MAX_CATEGORY_LENGTH, club.getCategory().length());
        assertEquals(Club.MAX_DESCRIPTION_LENGTH, club.getDescription().length());

        assertThrows(
                IllegalArgumentException.class,
                () -> new Club("N".repeat(Club.MAX_NAME_LENGTH + 1), VALID_CATEGORY, VALID_DESCRIPTION));
        assertThrows(
                IllegalArgumentException.class,
                () -> new Club(VALID_NAME, "C".repeat(Club.MAX_CATEGORY_LENGTH + 1), VALID_DESCRIPTION));
        assertThrows(
                IllegalArgumentException.class,
                () -> new Club(VALID_NAME, VALID_CATEGORY, "D".repeat(Club.MAX_DESCRIPTION_LENGTH + 1)));
    }

    @Test
    void rejectsDuplicateInvalidAndArchivedClubJoins() {
        Club club = new Club(VALID_NAME, VALID_CATEGORY, VALID_DESCRIPTION);

        assertTrue(club.addMember(MEMBER_ID));
        assertFalse(club.addMember(MEMBER_ID));
        assertFalse(club.addMember(null));
        assertFalse(club.addMember(ZERO_ID));
        assertFalse(club.addMember(NEGATIVE_ID));
        assertEquals(1, club.getMemberCount());

        club.archive();

        assertFalse(club.addMember(OUTSIDER_ID));
        assertEquals(1, club.getMemberCount());
    }

    @Test
    void blocksAssignedLeaderFromLeavingUntilLeadershipIsRemoved() {
        Club club = new Club(VALID_NAME, VALID_CATEGORY, VALID_DESCRIPTION);
        club.assignLeader(LEADER_ID);

        assertThrows(IllegalStateException.class, () -> club.removeMember(LEADER_ID));
        assertTrue(club.isMember(LEADER_ID));
        assertTrue(club.isLeader(LEADER_ID));

        assertTrue(club.removeLeader(LEADER_ID));
        assertTrue(club.removeMember(LEADER_ID));
        assertEquals(0, club.getMemberCount());
    }

    @Test
    void rejectsUnauthorizedInvalidOrArchivedLeaderEditsWithoutMutatingClub() {
        Club club = new Club(VALID_NAME, VALID_CATEGORY, VALID_DESCRIPTION);
        club.assignLeader(LEADER_ID);
        club.addMember(MEMBER_ID);

        assertThrows(
                SecurityException.class,
                () -> club.updateDetails(MEMBER_ID, "Hijacked Name", "Unauthorized update"));
        assertThrows(
                IllegalArgumentException.class,
                () -> club.updateDetails(LEADER_ID, "Updated Name", "   "));
        assertEquals(VALID_NAME, club.getName());
        assertEquals(VALID_DESCRIPTION, club.getDescription());

        club.archive();

        assertThrows(
                IllegalStateException.class,
                () -> club.updateDetails(LEADER_ID, "Post-Archive Name", "Post-archive description"));
    }
}