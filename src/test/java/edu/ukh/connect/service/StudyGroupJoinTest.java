package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.GroupSummary;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ClubRepository.JoinStatus;
import edu.ukh.connect.repository.GroupRepository;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.GroupService.JoinResult;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests group participation, capacity and organizer removal against PostgreSQL. */
class StudyGroupJoinTest extends DatabaseTest {

    private static final int CAPACITY = 3;
    private static final Long MISSING_ID = Long.MAX_VALUE;
    private static final ZoneId BAGHDAD = ZoneId.of("Asia/Baghdad");

    @Autowired private ClubRepository clubRepository;
    @Autowired private GroupRepository groups;
    @Autowired private ParticipantRepository participants;
    @Autowired private UserRepository users;
    @Autowired private GroupService service;
    @Autowired private JdbcTemplate sql;

    private Long organizerId;
    private Long studentId;
    private Long otherStudentId;
    private Long extraStudentId;
    private Group group;
    private LocalDateTime meetingTime;

    @BeforeEach
    void setUp() {
        organizerId = createStudent();
        studentId = createStudent();
        otherStudentId = createStudent();
        extraStudentId = createStudent();

        meetingTime = LocalDateTime.now(BAGHDAD).plusDays(1);
        group = service.createGroup("Software Engineering", meetingTime,
                "UKH Library", CAPACITY, organizerId, null);
    }

    // TC-08-01: Normal joining
    @Test
    void joinAvailableGroup() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertEquals(2, participants.count(group.getId()));
    }

    // TC-08-02: Last available seat
    @Test
    void joinLastAvailableSeat() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertTrue(service.joinGroup(group.getId(), otherStudentId));
        assertEquals(CAPACITY, participants.count(group.getId()));
    }

    // TC-08-03: Full capacity
    @Test
    void rejectJoinWhenGroupIsFull() {
        fillGroup();
        assertFalse(service.joinGroup(group.getId(), extraStudentId));
        assertEquals(CAPACITY, participants.count(group.getId()));
    }

    // TC-08-04: Duplicate participation
    @Test
    void rejectDuplicateJoin() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertFalse(service.joinGroup(group.getId(), studentId));
        assertEquals(2, participants.count(group.getId()));
        assertTrue(service.joinGroup(group.getId(), otherStudentId));
    }

    // TC-08-05: Cancelled group
    @Test
    void rejectJoinCancelledGroup() {
        assertTrue(service.cancelGroup(group.getId(), organizerId));
        assertEquals(JoinResult.CANCELLED, service.joinGroupWithResult(group.getId(), studentId));
        assertFalse(service.joinGroup(group.getId(), studentId));
        assertEquals(1, participants.count(group.getId()));
    }

    // TC-08-06: Archived group
    @Test
    void rejectJoinArchivedGroup() {
        group.archive();
        groups.saveAndFlush(group);
        assertEquals(JoinResult.ARCHIVED, service.joinGroupWithResult(group.getId(), studentId));
        assertFalse(service.joinGroup(group.getId(), studentId));
        assertEquals(1, participants.count(group.getId()));
    }

    // TC-08-07: Nonexistent group
    @Test
    void rejectNonexistentGroup() {
        assertEquals(JoinResult.GROUP_NOT_FOUND, service.joinGroupWithResult(MISSING_ID, studentId));
        assertFalse(service.joinGroup(MISSING_ID, studentId));
    }

    // TC-08-08 to TC-08-10: Null, zero and negative student IDs
    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectInvalidStudentId(Long invalidId) {
        assertEquals(JoinResult.INVALID_STUDENT, service.joinGroupWithResult(group.getId(), invalidId));
        assertFalse(service.joinGroup(group.getId(), invalidId));
        assertEquals(1, participants.count(group.getId()));
    }

    // TC-08-11: Normal leaving
    @Test
    void leaveJoinedGroup() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertTrue(service.leaveGroup(group.getId(), studentId));
        assertFalse(service.leaveGroup(group.getId(), studentId));
        assertEquals(1, participants.count(group.getId()));
    }

    // TC-08-12: Leaving without membership
    @Test
    void rejectLeaveWithoutParticipation() {
        assertFalse(service.leaveGroup(group.getId(), studentId));
        assertEquals(1, participants.count(group.getId()));
    }

    // TC-08-13: Organizer cannot leave
    @Test
    void rejectOrganizerLeaving() {
        assertFalse(service.leaveGroup(group.getId(), organizerId));
        assertEquals(1, participants.count(group.getId()));
    }

    // TC-08-14: Seat becomes available again
    @Test
    void leavingGroupReleasesSeat() {
        fillGroup();
        assertFalse(service.joinGroup(group.getId(), extraStudentId));
        assertTrue(service.leaveGroup(group.getId(), studentId));
        assertEquals(CAPACITY - 1, participants.count(group.getId()));
        assertTrue(service.joinGroup(group.getId(), extraStudentId));
        assertEquals(CAPACITY, participants.count(group.getId()));
    }

    @Test
    void organizerRemovalRevokesRosterAccessAndReleasesExactlyOneSeat() {
        Long id = group.getId();
        fillGroup();
        assertEquals(CAPACITY, service.getVisibleRoster(id, studentId).size());
        assertFalse(service.joinGroup(id, extraStudentId));

        assertTrue(service.removeParticipant(id, organizerId, studentId));
        assertFalse(service.removeParticipant(id, organizerId, studentId));
        assertTrue(service.getVisibleRoster(id, studentId).isEmpty());
        assertEquals(CAPACITY - 1, service.getVisibleRoster(id, otherStudentId).size());
        assertEquals(CAPACITY - 1, participants.count(id));

        assertTrue(service.joinGroup(id, extraStudentId));
        assertEquals(CAPACITY, participants.count(id));
    }

    @Test
    void organizerRemovalRejectsNonorganizersAndPreservesTheOrganizerSeat() {
        Long id = group.getId();
        fillGroup();

        assertFalse(service.removeParticipant(id, otherStudentId, studentId));
        assertFalse(service.removeParticipant(id, organizerId, organizerId));
        assertEquals(CAPACITY, participants.count(id));
        assertEquals(CAPACITY, service.getVisibleRoster(id, studentId).size());
    }

    @Test
    void organizerRemovalRejectsInvalidIdsAndMissingParticipants() {
        Long id = group.getId();
        fillGroup();

        assertFalse(service.removeParticipant(MISSING_ID, organizerId, studentId));
        assertFalse(service.removeParticipant(id, null, studentId));
        assertFalse(service.removeParticipant(id, organizerId, 0L));
        assertFalse(service.removeParticipant(id, organizerId, extraStudentId));
        assertEquals(CAPACITY, participants.count(id));
    }

    @Test
    void organizerRemovalRejectsInactiveGroups() {
        Long id = group.getId();
        fillGroup();
        assertTrue(service.cancelGroup(id, organizerId));

        assertFalse(service.removeParticipant(id, organizerId, studentId));
        assertEquals(CAPACITY, participants.count(id));
    }

    @Test
    void cancelledGroupRetainsParticipantOnLeave() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertTrue(service.cancelGroup(group.getId(), organizerId));
        assertLeaveRejectedWithBothSeatsRetained();
    }

    @Test
    void archivedGroupRetainsParticipantOnLeave() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        group.archive();
        groups.saveAndFlush(group);
        assertLeaveRejectedWithBothSeatsRetained();
    }

    @Test
    void pastGroupRetainsParticipantOnLeave() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        sql.update("update study_groups set meeting_date_time = ? where id = ?",
                LocalDateTime.now(BAGHDAD).minusDays(1), group.getId());
        assertLeaveRejectedWithBothSeatsRetained();
    }

    private void assertLeaveRejectedWithBothSeatsRetained() {
        assertFalse(service.leaveGroup(group.getId(), studentId));
        List<Long> roster = sql.queryForList("select student_id from group_participants where group_id = ?",
                Long.class, group.getId());
        assertEquals(2, roster.size());
        assertTrue(roster.containsAll(List.of(organizerId, studentId)));
    }

    // TC-08-15: Meeting-time boundary (domain rule)
    @Test
    void rejectJoinAtOrAfterMeetingTime() {
        LocalDateTime meeting = group.getMeetingDateTime();
        assertTrue(group.isJoinable(1, meeting.minusSeconds(1)));
        assertFalse(group.isJoinable(1, meeting));
        assertFalse(group.isJoinable(1, meeting.plusSeconds(1)));
    }

    // TC-08-16: Club membership required
    @Test
    void rejectNonClubMember() {
        Club club = createClub();
        Group linkedGroup = createLinkedGroup(club);
        assertEquals(JoinResult.ACTIVE_CLUB_MEMBERSHIP_REQUIRED,
                service.joinGroupWithResult(linkedGroup.getId(), studentId));
        assertFalse(service.joinGroup(linkedGroup.getId(), studentId));
        assertEquals(1, participants.count(linkedGroup.getId()));
    }

    // TC-08-17: Eligible club member
    @Test
    void allowClubMemberToJoin() {
        Club club = createClub();
        assertEquals(JoinStatus.ADDED,
                clubRepository.tryAddUniqueMembership(studentId, club.getClubId()));
        Group linkedGroup = createLinkedGroup(club);
        assertTrue(service.joinGroup(linkedGroup.getId(), studentId));
        assertEquals(2, participants.count(linkedGroup.getId()));
    }

    // TC-08-18: Positive ID that does not belong to a registered student
    @Test
    void rejectUnregisteredStudent() {
        assertEquals(JoinResult.INVALID_STUDENT, service.joinGroupWithResult(group.getId(), MISSING_ID));
        assertFalse(service.joinGroup(group.getId(), MISSING_ID));
        assertEquals(1, participants.count(group.getId()));
    }

    @Test
    void joinResultDistinguishesDuplicateAndFullWithoutTakingAnotherSeat() {
        Long id = group.getId();
        assertEquals(JoinResult.JOINED, service.joinGroupWithResult(id, studentId));
        assertEquals(JoinResult.ALREADY_JOINED, service.joinGroupWithResult(id, studentId));
        assertEquals(2, participants.count(id));
        assertTrue(service.joinGroup(id, otherStudentId));
        assertEquals(JoinResult.FULL, service.joinGroupWithResult(id, extraStudentId));
        assertEquals(JoinResult.FULL, service.joinGroupWithResult(id, studentId));
        assertEquals(CAPACITY, participants.count(id));
    }

    @Test
    void joinResultReportsPastMeetingWithoutTakingASeat() {
        sql.update("update study_groups set meeting_date_time = ? where id = ?",
                LocalDateTime.now(BAGHDAD).minusDays(1), group.getId());
        assertEquals(JoinResult.PAST, service.joinGroupWithResult(group.getId(), studentId));
        assertEquals(1, participants.count(group.getId()));
    }

    @Test
    void upcomingClubSummariesReportOccupancyInMeetingOrder() {
        Club club = createClub();
        Long clubId = club.getClubId();
        LocalDateTime firstMeeting = meetingTime.withNano(0);
        Group later = service.createGroup("Math", firstMeeting.plusDays(1), "Library", 3, organizerId, clubId);
        Group first = service.createGroup("Physics", firstMeeting, "Lab", 2, organizerId, clubId);
        assertEquals(JoinStatus.ADDED, clubRepository.tryAddUniqueMembership(studentId, clubId));
        assertTrue(service.joinGroup(first.getId(), studentId));
        createLinkedGroup(createClub());

        assertEquals(List.of(
                new GroupSummary(first.getId(), "Physics", firstMeeting, "Lab", "Test Student", 2, 2),
                new GroupSummary(later.getId(), "Math", firstMeeting.plusDays(1), "Library", "Test Student", 1, 3)),
                service.getUpcomingClubGroups(clubId));
    }

    @Test
    void upcomingClubSummariesExcludeInactiveMeetings() {
        Club club = createClub();
        Group cancelled = createLinkedGroup(club);
        assertTrue(service.cancelGroup(cancelled.getId(), organizerId));
        Group archived = createLinkedGroup(club);
        archived.archive();
        groups.saveAndFlush(archived);
        Group past = createLinkedGroup(club);
        sql.update("update study_groups set meeting_date_time = ? where id = ?",
                LocalDateTime.now(BAGHDAD).minusDays(1), past.getId());

        assertTrue(service.getUpcomingClubGroups(club.getClubId()).isEmpty());
        assertTrue(service.getUpcomingClubGroups(null).isEmpty());
    }

    @Test
    void upcomingStudentGroupsIncludeJoinedAndOrganizedSessionsOnce() {
        Group organized = service.createGroup("Physics", meetingTime.minusHours(1), "Lab", 2, studentId, null);
        fillGroup();
        List<GroupSummary> upcoming = service.getUpcomingStudentGroups(studentId);
        assertEquals(List.of(organized.getId(), group.getId()), upcoming.stream().map(GroupSummary::id).toList());
        assertEquals(CAPACITY, upcoming.get(1).participantCount());
        assertTrue(service.getUpcomingStudentGroups(extraStudentId).isEmpty());

        assertTrue(service.leaveGroup(group.getId(), studentId));
        assertEquals(List.of(organized.getId()), service.getUpcomingStudentGroups(studentId)
                .stream().map(GroupSummary::id).toList());
        assertTrue(service.cancelGroup(organized.getId(), studentId));
        assertTrue(service.getUpcomingStudentGroups(studentId).isEmpty());
    }

    @Test
    void rosterVisibilityFollowsParticipationInTheRequestedGroup() {
        Long id = group.getId();
        Long member = users.saveAndFlush(new Student("Group Member", "Science", 2,
                List.of(), List.of())).getUserId();
        assertTrue(service.joinGroup(id, member));
        Group unrelated = service.createGroup("Math", meetingTime, "Library", CAPACITY, otherStudentId, null);
        assertTrue(service.getVisibleRoster(id, unrelated.getOrganizerId()).isEmpty());
        assertTrue(service.getVisibleRoster(id, null).isEmpty());

        List<String> names = List.of("Group Member", "Test Student");
        assertEquals(names, service.getVisibleRoster(id, organizerId));
        assertEquals(names, service.getVisibleRoster(id, member));
        assertTrue(service.leaveGroup(id, member));
        assertTrue(service.getVisibleRoster(id, member).isEmpty());
        assertEquals(List.of("Test Student"), service.getVisibleRoster(id, organizerId));
    }

    @Test
    void rosterVisibilityFollowsStoredAdministratorAssignment() {
        Long id = group.getId();
        assertTrue(service.getVisibleRoster(id, extraStudentId).isEmpty());
        sql.update("insert into administrators (user_id) values (?)", extraStudentId);
        assertEquals(List.of("Test Student"), service.getVisibleRoster(id, extraStudentId));
        assertTrue(service.getVisibleRoster(MISSING_ID, extraStudentId).isEmpty());
        sql.update("delete from administrators where user_id = ?", extraStudentId);
        assertTrue(service.getVisibleRoster(id, extraStudentId).isEmpty());
    }

    /** Creates a synthetic student with a database-generated ID. */
    private Long createStudent() {
        return users.saveAndFlush(new Student("Test Student", "Science", 2,
                List.of(), List.of())).getUserId();
    }

    /** Fills the two available seats; the organizer occupies the first. */
    private void fillGroup() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertTrue(service.joinGroup(group.getId(), otherStudentId));
    }

    /** Creates a persisted club and registers the organizer as a member. */
    private Club createClub() {
        Club club = clubRepository.save(new Club("Engineering Club", "Engineering",
                "Academic study sessions"));
        assertEquals(JoinStatus.ADDED,
                clubRepository.tryAddUniqueMembership(organizerId, club.getClubId()));
        return club;
    }

    /** Creates a group restricted to the specified club. */
    private Group createLinkedGroup(Club club) {
        return service.createGroup("Programming", meetingTime, "UKH Library",
                CAPACITY, organizerId, club.getClubId());
    }
}
