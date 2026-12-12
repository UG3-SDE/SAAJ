package edu.ukh.connect.model;

import java.time.LocalDateTime;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Unit tests on the team's Group domain model covering US-07 and US-10 boundaries. */
class GroupModelTest {

    private static final ZoneId BAGHDAD = ZoneId.of("Asia/Baghdad");
    private static final Long ORGANIZER_ID = 11L;
    private static final Long LINKED_CLUB_ID = 4L;
    private static final int DAYS_AHEAD = 3;
    private static final int VALID_CAPACITY = 4;
    private static final int FULL_ENROLLMENT = 4;
    private static final int BELOW_ENROLLED_CAPACITY = 3;
    private static final int ONE_PARTICIPANT = 1;

    @ParameterizedTest
    @ValueSource(ints = {-2, 0, 1})
    void rejectsStudyGroupCapacitiesBelowMinimumBoundary(int invalidCapacity) {
        LocalDateTime futureMeeting = LocalDateTime.now(BAGHDAD).plusDays(DAYS_AHEAD);

        assertThrows(
                IllegalArgumentException.class,
                () -> new Group("CSE301 Revision", futureMeeting, "Room 201", invalidCapacity, ORGANIZER_ID, null));
    }

    @Test
    void acceptsMinimumCapacityBoundaryAndComputesOpenFullAndPastStates() {
        LocalDateTime now = LocalDateTime.now(BAGHDAD);
        LocalDateTime futureMeeting = now.plusDays(DAYS_AHEAD);

        Group group = new Group(
                "  CSE301 Revision  ", futureMeeting, "  Library 2F  ", Group.MIN_CAPACITY, ORGANIZER_ID, LINKED_CLUB_ID);

        assertEquals("CSE301 Revision", group.getCourseTopic());
        assertEquals("Library 2F", group.getVenue());
        assertEquals(Group.MIN_CAPACITY, group.getMaxCapacity());
        assertEquals(Group.GroupStatus.OPEN, group.getStatus(ONE_PARTICIPANT, now));
        assertTrue(group.isJoinable(ONE_PARTICIPANT, now));
        assertEquals(Group.GroupStatus.FULL, group.getStatus(Group.MIN_CAPACITY, now));
        assertFalse(group.isJoinable(Group.MIN_CAPACITY, now));
        assertEquals(Group.GroupStatus.PAST, group.getStatus(ONE_PARTICIPANT, futureMeeting));
    }

    @Test
    void rejectsCapacityBelowCurrentParticipantsAndEditsAfterCancellation() {
        LocalDateTime futureMeeting = LocalDateTime.now(BAGHDAD).plusDays(DAYS_AHEAD);
        Group group = new Group(
                "Algorithms Lab", futureMeeting, "Lab 104", VALID_CAPACITY, ORGANIZER_ID, null);

        assertThrows(
                IllegalArgumentException.class,
                () -> group.updateDetails(
                        "Algorithms Lab", futureMeeting, "Lab 104", BELOW_ENROLLED_CAPACITY, FULL_ENROLLMENT));
        assertEquals(VALID_CAPACITY, group.getMaxCapacity());

        group.cancel();

        assertEquals(Group.GroupStatus.CANCELLED, group.getStatus(ONE_PARTICIPANT, LocalDateTime.now(BAGHDAD)));
        assertThrows(
                IllegalStateException.class,
                () -> group.updateDetails(
                        "Algorithms Lab", futureMeeting, "Lab 105", VALID_CAPACITY, ONE_PARTICIPANT));
        assertThrows(IllegalStateException.class, group::cancel);
    }
}