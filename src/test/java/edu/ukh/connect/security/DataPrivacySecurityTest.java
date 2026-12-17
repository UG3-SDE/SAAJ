package edu.ukh.connect.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.ClubPageDetails;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AnnouncementService;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies student credential, participant-roster, and announcement privacy rules (NFR-07).
 */
@Transactional
class DataPrivacySecurityTest extends DatabaseTest {

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubService clubService;

    @Autowired
    private AnnouncementService announcementService;

    @Autowired
    private GroupService groupService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void serializedStudentAndUserDoNotExposeEmailOrPasswordHash() throws Exception {
        Student student = userRepository.saveAndFlush(
                new Student("Private Student", "Engineering", 3, List.of("CSE301"), List.of("Backend")));
        String rawEmail = "private.student@ukh.edu.krd";
        String storedHash = "$2a$10$syntheticBcryptHashValueForSecurityTest123456";

        jdbcTemplate.update(
                "update accounts set email = ?, password_hash = ?, email_verified_at = now() where user_id = ?",
                rawEmail, storedHash, student.getUserId());
        entityManager.clear();

        User reloaded = userRepository.findById(student.getUserId()).orElseThrow();
        assertTrue(reloaded.hasStoredCredentials());

        String serialized = objectMapper.writeValueAsString(reloaded);
        assertTrue(serialized.contains("Private Student"));
        assertFalse(serialized.contains(rawEmail));
        assertFalse(serialized.contains(storedHash));
        assertFalse(serialized.contains("\"email\""));
        assertFalse(serialized.contains("passwordHash"));
    }

    @Test
    void studyGroupRosterIsHiddenFromNonMembersAndVisibleToMembersOrganizerAndAdmin() {
        Long adminId = createAdmin("Privacy Admin");
        Long organizerId = createStudent("Organizer Alice");
        Long participantId = createStudent("Participant Bilal");
        Long outsiderId = createStudent("Outsider Sara");

        Group group = groupService.createGroup(
                "Database Systems Prep",
                LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(2).withNano(0),
                "Library Room 4",
                5,
                organizerId,
                null);
        assertTrue(groupService.joinGroup(group.getId(), participantId));

        assertTrue(groupService.getVisibleRoster(group.getId(), outsiderId).isEmpty());
        assertTrue(groupService.getVisibleRoster(group.getId(), null).isEmpty());

        List<String> expectedNames = List.of("Organizer Alice", "Participant Bilal");
        assertEquals(expectedNames, groupService.getVisibleRoster(group.getId(), organizerId));
        assertEquals(expectedNames, groupService.getVisibleRoster(group.getId(), participantId));
        assertEquals(expectedNames, groupService.getVisibleRoster(group.getId(), adminId));
    }

    @Test
    void clubAnnouncementsStayPrivateToActiveClubMembersAndHideModeratedPosts() {
        Long adminId = createAdmin("Feed Admin");
        Long leaderId = createStudent("Feed Leader");
        Long memberId = createStudent("Joined Member");
        Long nonMemberId = createStudent("Non Member");

        Club club = adminService.createClub(adminId, "AI Club", "Engineering", "Applied AI discussions.");
        adminService.assignClubLeader(adminId, club.getClubId(), leaderId);
        entityManager.flush();

        assertTrue(clubService.joinClub(memberId, club.getClubId()).isSuccess());
        Announcement visiblePost = announcementService.publish(
                club.getClubId(), leaderId, "Session 1", "Friday at 15:00.");
        Announcement moderatedPost = announcementService.publish(
                club.getClubId(), leaderId, "Removed Post", "Content to moderate.");
        entityManager.flush();

        assertTrue(announcementService.listVisibleForMember(club.getClubId(), nonMemberId).isEmpty());
        Optional<ClubPageDetails> nonMemberPage = clubService.getClubPageDetails(club.getClubId(), nonMemberId);
        assertTrue(nonMemberPage.isPresent());
        assertTrue(nonMemberPage.get().announcements().isEmpty());

        assertEquals(2, announcementService.listVisibleForMember(club.getClubId(), memberId).size());

        assertTrue(adminService.hideAnnouncement(adminId, moderatedPost.getAnnouncementId(), "Off-topic content"));

        List<Announcement> afterModeration = announcementService.listVisibleForMember(club.getClubId(), memberId);
        assertEquals(1, afterModeration.size());
        assertEquals(visiblePost.getAnnouncementId(), afterModeration.get(0).getAnnouncementId());

        assertTrue(adminService.archiveClub(adminId, club.getClubId()));
        entityManager.flush();
        assertTrue(announcementService.listVisibleForMember(club.getClubId(), memberId).isEmpty());
        assertTrue(clubService.getClubPageDetails(club.getClubId(), memberId).isEmpty());
    }

    private Long createAdmin(String displayName) {
        User admin = userRepository.saveAndFlush(new User(displayName));
        jdbcTemplate.update("insert into administrators(user_id) values (?)", admin.getUserId());
        return admin.getUserId();
    }

    private Long createStudent(String displayName) {
        Student student = userRepository.saveAndFlush(
                new Student(displayName, "Computer Science", 2, List.of("CSE301"), List.of("Privacy")));
        return student.getUserId();
    }
}