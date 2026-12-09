package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.ClubDetails;
import edu.ukh.connect.model.ClubPageDetails;
import edu.ukh.connect.model.GroupSummary;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Checks club details, membership counts, club-scoped edits and related content visibility. */
class ClubServiceTest extends DatabaseTest {
    @Autowired private ClubService clubs;
    @Autowired private ClubRepository repository;
    @Autowired private UserRepository users;
    @Autowired private AnnouncementService announcements;
    @Autowired private GroupService groups;
    @Autowired private AdminService admins;
    @Autowired private JdbcTemplate sql;

    private Long leaderId;
    private Long studentId;
    private Long clubId;

    @BeforeEach
    void createClubWithAssignedLeader() {
        leaderId = student("Test leader");
        studentId = student("Test student");
        Club club = new Club("Engineering", "Science", "Weekly workshops");
        club.assignLeader(leaderId);
        clubId = repository.save(club).getClubId();
    }

    private Long student(String name) {
        return users.saveAndFlush(new Student(name, "Science", 2, List.of(), List.of())).getUserId();
    }

    @Test
    void joinAndLeaveReportPersistedCountsIncludingDuplicateRejection() {
        var joined = clubs.joinClub(studentId, clubId);
        assertEquals(ClubRepository.JoinStatus.ADDED, joined.getStatus());
        assertEquals(2, joined.getMemberCount());
        assertTrue(clubs.isMember(studentId, clubId));
        assertEquals(2, clubs.getMemberCount(clubId));

        var duplicate = clubs.joinClub(studentId, clubId);
        assertEquals(ClubRepository.JoinStatus.DUPLICATE, duplicate.getStatus());
        assertEquals(2, duplicate.getMemberCount());
        assertEquals(2, clubs.getMemberCount(clubId));

        var left = clubs.leaveClub(studentId, clubId);
        assertEquals(ClubService.LeaveStatus.REMOVED, left.getStatus());
        assertEquals(1, left.getMemberCount());
        assertFalse(clubs.isMember(studentId, clubId));
        assertEquals(1, clubs.getMemberCount(clubId));
    }

    @Test
    void archivePreventsNewMembershipAndLeaderEdits() {
        assertTrue(repository.archiveById(clubId));

        var result = clubs.joinClub(studentId, clubId);
        assertEquals(ClubRepository.JoinStatus.ARCHIVED, result.getStatus());
        assertEquals(1, result.getMemberCount());
        assertFalse(clubs.isMember(studentId, clubId));
        assertEquals(1, clubs.getMemberCount(clubId));

        assertThrows(IllegalStateException.class,
                () -> clubs.updateClubDetails(clubId, leaderId, "New name", "New description"));
        assertDetails(clubId, "Engineering", "Weekly workshops");
    }

    @Test
    void assignedLeaderCanEditOwnClubButMembershipInAnotherClubDoesNotPermitEdits() {
        Club other = new Club("Movie", "Arts", "Weekly screenings");
        other.assignLeader(studentId);
        other.addMember(leaderId);
        Long otherId = repository.save(other).getClubId();

        clubs.updateClubDetails(clubId, leaderId, "Engineering Society", "Robotics workshops");
        assertDetails(clubId, "Engineering Society", "Robotics workshops");

        assertThrows(SecurityException.class,
                () -> clubs.updateClubDetails(otherId, leaderId, "New name", "New description"));
        assertDetails(otherId, "Movie", "Weekly screenings");
    }

    @Test
    void activeClubDetailsShowAssignedLeaderNamesAndCountOrdinaryMembers() {
        Club club = repository.findById(clubId).orElseThrow();
        club.assignLeader(student("Second leader"));
        repository.save(club);
        assertTrue(clubs.joinClub(studentId, clubId).isSuccess());
        clubs.updateClubDetails(clubId, leaderId, "Engineering Society", "Robotics workshops");

        ClubDetails details = clubs.getActiveClubDetails(clubId).orElseThrow();

        assertEquals(new ClubDetails(clubId, "Engineering Society", "Science", "Robotics workshops",
                3, List.of("Second leader", "Test leader")), details);
    }

    @Test
    void activeClubWithNoMembersOrLeadersHasEmptyDetailsCollections() {
        Long emptyClubId = repository.save(new Club("Movie", "Arts", "Weekly screenings")).getClubId();

        assertEquals(new ClubDetails(emptyClubId, "Movie", "Arts", "Weekly screenings", 0, List.of()),
                clubs.getActiveClubDetails(emptyClubId).orElseThrow());
    }

    @Test
    void detailsExcludeArchivedAndMissingClubs() {
        assertTrue(repository.archiveById(clubId));

        assertTrue(clubs.getActiveClubDetails(clubId).isEmpty());
        assertTrue(clubs.getActiveClubDetails(Long.MAX_VALUE).isEmpty());
        assertTrue(clubs.getActiveClubDetails(null).isEmpty());
    }

    @Test
    void clubPageShowsOnlyVisibleMemberAnnouncementsAndLinkedUpcomingGroups() {
        assertTrue(clubs.joinClub(studentId, clubId).isSuccess());
        Long visibleId = announcements.publish(clubId, leaderId, "Practice", "Meet on Friday.")
                .getAnnouncementId();
        Long hiddenId = announcements.publish(clubId, leaderId, "Removed update", "Moderated content.")
                .getAnnouncementId();
        Long adminId = student("Test admin");
        sql.update("insert into administrators(user_id) values (?)", adminId);
        assertTrue(admins.hideAnnouncement(adminId, hiddenId, "Test moderation"));

        Club otherClub = new Club("Movie", "Arts", "Weekly screenings");
        otherClub.assignLeader(leaderId);
        otherClub.addMember(studentId);
        Long otherId = repository.save(otherClub).getClubId();
        announcements.publish(otherId, leaderId, "Screening", "Meet in the hall.");

        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1).withNano(0);
        Long groupId = groups.createGroup("Robotics", meeting, "Library", 3, leaderId, clubId).getId();
        Long cancelledId = groups.createGroup("Electronics", meeting, "Lab", 3, leaderId, clubId).getId();
        assertTrue(groups.cancelGroup(cancelledId, leaderId));
        groups.createGroup("Film studies", meeting, "Hall", 3, leaderId, otherId);

        ClubPageDetails memberPage = clubs.getClubPageDetails(clubId, studentId).orElseThrow();
        assertEquals(clubId, memberPage.club().clubId());
        assertEquals(List.of(visibleId),
                memberPage.announcements().stream().map(Announcement::getAnnouncementId).toList());
        assertEquals(List.of(new GroupSummary(groupId, "Robotics", meeting, "Library", "Test leader", 1, 3)),
                memberPage.upcomingGroups());

        assertTrue(clubs.leaveClub(studentId, clubId).isSuccess());
        ClubPageDetails formerMemberPage = clubs.getClubPageDetails(clubId, studentId).orElseThrow();
        assertTrue(formerMemberPage.announcements().isEmpty());
        assertEquals(memberPage.upcomingGroups(), formerMemberPage.upcomingGroups());
    }

    @Test
    void clubPageIsUnavailableForArchivedOrMissingClubs() {
        announcements.publish(clubId, leaderId, "Practice", "Meet on Friday.");
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1);
        groups.createGroup("Robotics", meeting, "Library", 3, leaderId, clubId);
        assertTrue(repository.archiveById(clubId));

        assertTrue(clubs.getClubPageDetails(clubId, leaderId).isEmpty());
        assertTrue(clubs.getClubPageDetails(Long.MAX_VALUE, leaderId).isEmpty());
    }

    private void assertDetails(Long id, String name, String description) {
        Club stored = repository.findById(id).orElseThrow();
        assertEquals(name, stored.getName());
        assertEquals(description, stored.getDescription());
    }
}
