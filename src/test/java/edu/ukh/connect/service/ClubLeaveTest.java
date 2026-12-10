package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.GroupSummary;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Verifies US-04 leave behavior across both membership service entry points. */
class ClubLeaveTest extends DatabaseTest {
    @Autowired private MembershipService memberships;
    @Autowired private ClubService clubs;
    @Autowired private ClubRepository clubRepository;
    @Autowired private UserRepository users;
    @Autowired private AdminService admins;
    @Autowired private GroupService groups;
    @Autowired private JdbcTemplate sql;

    private Long student(String name) {
        return users.saveAndFlush(new Student(name, "Science", 2, List.of(), List.of())).getUserId();
    }

    @Test
    void bothServicesBlockTheLeaderUntilAnAdministratorRevokesLeadership() {
        Long leader = student("Test leader");
        Long admin = student("Test admin");
        sql.update("insert into administrators(user_id) values (?)", admin);
        Club club = new Club("Chess", "Games", "Practice sessions");
        club.assignLeader(leader);
        club = clubRepository.save(club);
        Long clubId = club.getClubId();

        assertFalse(memberships.leaveClub(leader, club));
        assertEquals(ClubService.LeaveStatus.LEADER_BLOCKED, clubs.leaveClub(leader, clubId).getStatus());
        assertTrue(clubs.isLeader(leader, clubId));
        assertEquals(1, clubs.getMemberCount(clubId));

        assertTrue(admins.removeClubLeader(admin, clubId, leader));
        assertTrue(memberships.leaveClub(leader, club));
        assertFalse(clubs.isMember(leader, clubId));
        assertEquals(0, clubs.getMemberCount(clubId));
    }

    @Test
    void ordinaryMemberLeavesOnceAndRetainsTheirStudyGroupSeat() {
        Long organizer = student("Test organizer");
        Long member = student("Test member");
        Club club = clubRepository.save(new Club("Music", "Arts", "Rehearsals"));
        assertTrue(memberships.joinClub(organizer, club));
        assertTrue(memberships.joinClub(member, club));
        Long groupId = groups.createGroup("Practice", LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1),
                "Library", 2, organizer, club.getClubId()).getId();
        assertTrue(groups.joinGroup(groupId, member));

        assertTrue(memberships.leaveClub(member, club));
        assertFalse(memberships.leaveClub(member, club));
        assertFalse(clubs.isMember(member, club.getClubId()));
        assertEquals(1, clubs.getMemberCount(club.getClubId()));
        assertEquals(List.of(groupId), groups.getUpcomingStudentGroups(member).stream().map(GroupSummary::id).toList());
    }
}
