
package edu.ukh.connect.service;

import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.repository.ClubRepository;

import java.time.LocalDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Tests US-08: joining and leaving study groups,
 * including capacity boundaries and invalid requests.
 */
class StudyGroupJoinTest {

    private static final Long ORGANIZER_ID = 1L;
    private static final Long STUDENT_ID = 2L;
    private static final Long OTHER_STUDENT_ID = 3L;
    private static final Long CLUB_ID = 1L;
    private static final int CAPACITY = 3;

    private ClubRepository clubRepository;
    private GroupService service;
    private Group group;
    private LocalDateTime meetingTime;

    @BeforeEach
    void setUp() {
        clubRepository = new ClubRepository();
        service = new GroupService(clubRepository);

        meetingTime = LocalDateTime
                .now(ZoneId.of("Asia/Baghdad"))
                .plusDays(1);

        group = service.createGroup(
                "Software Engineering",
                meetingTime,
                "UKH Library",
                CAPACITY,
                ORGANIZER_ID,
                null
        );
    }

    // Normal joining
    @Test
    void joinAvailableGroup() {
        assertTrue(service.joinGroup(
                group.getId(), STUDENT_ID));
    }

    // Last available seat
    @Test
    void joinLastAvailableSeat() {
        service.joinGroup(group.getId(), STUDENT_ID);

        assertTrue(service.joinGroup(
                group.getId(), OTHER_STUDENT_ID));
    }

    // Full capacity
    @Test
    void rejectJoinWhenGroupIsFull() {
        service.joinGroup(group.getId(), STUDENT_ID);
        service.joinGroup(group.getId(), OTHER_STUDENT_ID);

        assertFalse(service.joinGroup(
                group.getId(), 4L));
    }

    // Duplicate participation
    @Test
    void rejectDuplicateJoin() {
        assertTrue(service.joinGroup(
                group.getId(), STUDENT_ID));

        assertFalse(service.joinGroup(
                group.getId(), STUDENT_ID));

        // Duplicate request must not consume a seat.
        assertTrue(service.joinGroup(
                group.getId(), OTHER_STUDENT_ID));
    }

    // Cancelled group
    @Test
    void rejectJoinCancelledGroup() {
        assertTrue(service.cancelGroup(
                group.getId(), ORGANIZER_ID));

        assertFalse(service.joinGroup(
                group.getId(), STUDENT_ID));
    }

    // Archived group
    @Test
    void rejectJoinArchivedGroup() {
        group.archive();

        assertFalse(service.joinGroup(
                group.getId(), STUDENT_ID));
    }

    // Nonexistent group
    @Test
    void rejectNonexistentGroup() {
        assertFalse(service.joinGroup(
                999L, STUDENT_ID));
    }

    // Null student ID
    @Test
    void rejectNullStudentId() {
        assertFalse(service.joinGroup(
                group.getId(), null));
    }

    // Zero student ID
    @Test
    void rejectZeroStudentId() {
        assertFalse(service.joinGroup(
                group.getId(), 0L));
    }

    // Negative student ID
    @Test
    void rejectNegativeStudentId() {
        assertFalse(service.joinGroup(
                group.getId(), -1L));
    }

    // Normal leaving
    @Test
    void leaveJoinedGroup() {
        assertTrue(service.joinGroup(
                group.getId(), STUDENT_ID));

        assertTrue(service.leaveGroup(
                group.getId(), STUDENT_ID));

        assertFalse(service.leaveGroup(
                group.getId(), STUDENT_ID));
    }

    // Leaving without membership
    @Test
    void rejectLeaveWithoutParticipation() {
        assertFalse(service.leaveGroup(
                group.getId(), STUDENT_ID));
    }

    // Organizer cannot leave
    @Test
    void rejectOrganizerLeaving() {
        assertFalse(service.leaveGroup(
                group.getId(), ORGANIZER_ID));
    }

    // Seat becomes available again
    @Test
    void leavingGroupReleasesSeat() {
        service.joinGroup(group.getId(), STUDENT_ID);
        service.joinGroup(group.getId(), OTHER_STUDENT_ID);

        assertFalse(service.joinGroup(
                group.getId(), 4L));

        assertTrue(service.leaveGroup(
                group.getId(), STUDENT_ID));

        assertTrue(service.joinGroup(
                group.getId(), 4L));
    }

    // Meeting-time boundary
    @Test
    void rejectJoinAtOrAfterMeetingTime() {
        assertTrue(group.isJoinable(
                1, meetingTime.minusSeconds(1)));

        assertFalse(group.isJoinable(
                1, meetingTime));

        assertFalse(group.isJoinable(
                1, meetingTime.plusSeconds(1)));
    }

    // Club membership required
    @Test
    void rejectNonClubMember() {
        Club club = createClub();

        Group linkedGroup = service.createGroup(
                "Programming",
                meetingTime,
                "UKH Library",
                CAPACITY,
                ORGANIZER_ID,
                club.getClubId()
        );

        assertFalse(service.joinGroup(
                linkedGroup.getId(), STUDENT_ID));
    }

    // Eligible club member
    @Test
    void allowClubMemberToJoin() {
        Club club = createClub();
        club.addMember(STUDENT_ID);

        Group linkedGroup = service.createGroup(
                "Programming",
                meetingTime,
                "UKH Library",
                CAPACITY,
                ORGANIZER_ID,
                club.getClubId()
        );

        assertTrue(service.joinGroup(
                linkedGroup.getId(), STUDENT_ID));
    }

    // Constructor
    private Club createClub() {
        Club club = new Club(
                CLUB_ID,
                "Engineering Club",
                "Engineering",
                "Academic study sessions"
        );

        club.addMember(ORGANIZER_ID);
        clubRepository.save(club);

        return club;
    }
}
