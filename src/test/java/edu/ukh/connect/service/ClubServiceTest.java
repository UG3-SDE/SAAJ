package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Checks persisted membership counts and club-scoped edits for US-04 and US-05. */
class ClubServiceTest extends DatabaseTest {
    @Autowired private ClubService clubs;
    @Autowired private ClubRepository repository;
    @Autowired private UserRepository users;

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

    private void assertDetails(Long id, String name, String description) {
        Club stored = repository.findById(id).orElseThrow();
        assertEquals(name, stored.getName());
        assertEquals(description, stored.getDescription());
    }
}
