package edu.ukh.connect.security;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AnnouncementService;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies role-based access control and ownership boundaries across services (NFR-06).
 */
@Transactional
class RoleAuthorizationSecurityTest extends DatabaseTest {

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubService clubService;

    @Autowired
    private AnnouncementService announcementService;

    @Autowired
    private GroupService groupService;

    @Autowired
    private ClubRepository clubRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    @Test
    void nonAdminCannotInvokeAnyAdminGovernanceOrModerationOperation() {
        Long adminId = createAdmin("Audit Admin");
        Long studentId = createStudent("Ordinary Student");
        Long otherStudentId = createStudent("Target Student");

        Club club = adminService.createClub(adminId, "Robotics Club", "Engineering", "Robotics projects.");
        adminService.assignClubLeader(adminId, club.getClubId(), studentId);
        entityManager.flush();

        Announcement post = announcementService.publish(
                club.getClubId(), studentId, "Kickoff", "First meeting on Sunday.");
        Group group = groupService.createGroup(
                "CSE301 Review", futureTime(), "Room 201", 4, studentId, club.getClubId());
        entityManager.flush();

        assertFalse(adminService.isAdmin(studentId));
        assertFalse(adminService.isAdmin(null));
        assertFalse(adminService.isAdmin(0L));

        assertThrows(SecurityException.class, () -> adminService.getAllClubs(studentId));
        assertThrows(SecurityException.class, () -> adminService.createClub(
                studentId, "Fake Club", "Sports", "Unauthorized creation."));
        assertThrows(SecurityException.class, () -> adminService.editClub(
                studentId, club.getClubId(), "Hijacked", "Sports", "Unauthorized edit."));
        assertThrows(SecurityException.class, () -> adminService.archiveClub(studentId, club.getClubId()));
        assertThrows(SecurityException.class, () -> adminService.assignClubLeader(
                studentId, club.getClubId(), otherStudentId));
        assertThrows(SecurityException.class, () -> adminService.removeClubLeader(
                studentId, club.getClubId(), studentId));
        assertThrows(SecurityException.class, () -> adminService.hideAnnouncement(
                studentId, post.getAnnouncementId(), "Unauthorized moderation"));
        assertThrows(SecurityException.class, () -> adminService.cancelStudyGroup(
                studentId, group.getId(), "Unauthorized cancellation"));
        assertThrows(SecurityException.class, () -> adminService.archiveStudyGroup(
                studentId, group.getId(), "Unauthorized archive"));
        assertThrows(SecurityException.class, () -> adminService.getModerationLog(studentId));
    }

    @Test
    void clubLeadersCannotEditEachOthersClubsInEitherDirection() {
        Long adminId = createAdmin("Governance Admin");
        Long leaderA = createStudent("Leader A");
        Long leaderB = createStudent("Leader B");
        Long regularMember = createStudent("Regular Member");

        Club clubA = adminService.createClub(adminId, "Alpha Club", "Engineering", "Alpha description.");
        Club clubB = adminService.createClub(adminId, "Beta Club", "Movie", "Beta description.");
        adminService.assignClubLeader(adminId, clubA.getClubId(), leaderA);
        adminService.assignClubLeader(adminId, clubB.getClubId(), leaderB);
        entityManager.flush();

        clubService.joinClub(regularMember, clubA.getClubId());

        assertThrows(SecurityException.class, () -> clubService.updateClubDetails(
                clubB.getClubId(), leaderA, "Tampered Beta", "Unauthorized update."));
        assertThrows(SecurityException.class, () -> clubService.updateClubDetails(
                clubA.getClubId(), leaderB, "Tampered Alpha", "Unauthorized update."));
        assertThrows(SecurityException.class, () -> clubService.updateClubDetails(
                clubA.getClubId(), regularMember, "Member Tamper", "Members cannot edit."));

        Club savedA = clubRepository.findById(clubA.getClubId()).orElseThrow();
        Club savedB = clubRepository.findById(clubB.getClubId()).orElseThrow();
        assertEquals("Alpha Club", savedA.getName());
        assertEquals("Beta Club", savedB.getName());

        clubService.updateClubDetails(clubA.getClubId(), leaderA, "Alpha Updated", "Legitimate leader edit.");
        assertEquals("Alpha Updated", clubRepository.findById(clubA.getClubId()).orElseThrow().getName());
    }

    @Test
    void announcementMutationsIncludingHiddenDeletionAreRestrictedToAssignedClubLeader() {
        Long adminId = createAdmin("Moderation Admin");
        Long leaderA = createStudent("Club A Leader");
        Long leaderB = createStudent("Club B Leader");
        Long memberA = createStudent("Club A Member");

        Club clubA = adminService.createClub(adminId, "Security Society", "Engineering", "Security study circle.");
        Club clubB = adminService.createClub(adminId, "Cinema Society", "Movie", "Weekly films.");
        adminService.assignClubLeader(adminId, clubA.getClubId(), leaderA);
        adminService.assignClubLeader(adminId, clubB.getClubId(), leaderB);
        entityManager.flush();

        clubService.joinClub(memberA, clubA.getClubId());
        Announcement postA = announcementService.publish(
                clubA.getClubId(), leaderA, "Workshop", "Bring your laptop.");
        entityManager.flush();

        assertThrows(SecurityException.class, () -> announcementService.publish(
                clubA.getClubId(), memberA, "Spam", "Students cannot publish."));
        assertThrows(SecurityException.class, () -> announcementService.publish(
                clubA.getClubId(), leaderB, "Cross-club post", "Wrong club leader."));
        assertThrows(SecurityException.class, () -> announcementService.edit(
                clubA.getClubId(), postA.getAnnouncementId(), leaderB, "Edited", "Cross-club edit."));
        assertTrue(adminService.hideAnnouncement(adminId, postA.getAnnouncementId(), "Policy violation"));
        assertThrows(SecurityException.class, () -> announcementService.delete(
                clubA.getClubId(), postA.getAnnouncementId(), leaderB));
        assertThrows(SecurityException.class, () -> announcementService.delete(
                clubA.getClubId(), postA.getAnnouncementId(), memberA));

        announcementService.delete(clubA.getClubId(), postA.getAnnouncementId(), leaderA);
        entityManager.flush();
        assertEquals(postA.getAnnouncementId(), adminService.getModerationLog(adminId).getFirst().getTargetId());
        assertThrows(SecurityException.class, () -> adminService.getModerationLog(leaderA));
    }

    @Test
    void assignedLeaderCannotLeaveClubAndNonOrganizerCannotManageStudyGroup() {
        Long adminId = createAdmin("Club Admin");
        Long leaderId = createStudent("Club Leader");
        Long participantId = createStudent("Group Participant");

        Club club = adminService.createClub(adminId, "Debate Club", "Sports", "Campus debates.");
        adminService.assignClubLeader(adminId, club.getClubId(), leaderId);
        entityManager.flush();

        ClubService.LeaveClubResult leaveResult = clubService.leaveClub(leaderId, club.getClubId());
        assertFalse(leaveResult.isSuccess());
        assertEquals(ClubService.LeaveStatus.LEADER_BLOCKED, leaveResult.getStatus());

        Group group = groupService.createGroup(
                "Algorithms Prep", futureTime(), "Library Room 2", 4, leaderId, null);
        assertTrue(groupService.joinGroup(group.getId(), participantId));

        assertFalse(groupService.editGroup(
                group.getId(), participantId, "Hijacked Topic", futureTime(), "Other Room", 5));
        assertFalse(groupService.cancelGroup(group.getId(), participantId));
        assertEquals("Algorithms Prep", groupService.getGroupById(group.getId()).orElseThrow().getCourseTopic());
    }

    private Long createAdmin(String displayName) {
        User admin = userRepository.saveAndFlush(new User(displayName));
        jdbcTemplate.update("insert into administrators(user_id) values (?)", admin.getUserId());
        return admin.getUserId();
    }

    private Long createStudent(String displayName) {
        Student student = userRepository.saveAndFlush(
                new Student(displayName, "Computer Science", 3, List.of("CSE301"), List.of("Security")));
        return student.getUserId();
    }

    private LocalDateTime futureTime() {
        return LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(3).withNano(0);
    }
}
