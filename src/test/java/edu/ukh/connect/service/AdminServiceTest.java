package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.repository.ClubRepository;
import java.time.LocalDateTime;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests administrator governance and direct moderation behavior (US-13, US-14). */
@Transactional
class AdminServiceTest extends DatabaseTest {
    @Autowired private AdminService adminService;
    @Autowired private ClubRepository clubRepository;
    @Autowired private GroupService groupService;
    @Autowired private UserRepository users;
    @Autowired private AnnouncementRepository announcements;
    @Autowired private JdbcTemplate sql;

    private Long adminId;
    private Long studentId;
    private Long otherStudentId;

    @BeforeEach
    void createAccounts() {
        adminId = createStudent();
        studentId = createStudent();
        otherStudentId = createStudent();
        sql.update("insert into administrators values (?)", adminId);
    }

    private Long createStudent() {
        return users.saveAndFlush(new Student("Demo", "Science", 2, List.of(), List.of())).getUserId();
    }

    private static final Long SAMPLE_CLUB_ID = 1L;
    private static final Long SAMPLE_GROUP_ID = 1L;
    private static final Long MISSING_TARGET_ID = Long.MAX_VALUE;
    private static final int GROUP_CAPACITY = 5;
    private static final int ONE_PARTICIPANT = 1;
    private static final int DAYS_AHEAD = 2;
    private static final int ONE_RECORD = 1;
    private static final int TWO_RECORDS = 2;

    @Test
    void nonAdminIsRejectedFromGovernanceAndModeration() {
        Announcement announcement = new Announcement(
                SAMPLE_CLUB_ID, "Notice", "Campus event");

        assertThrows(SecurityException.class, () ->
                adminService.createClub(studentId, "Chess", "Sports", "Campus chess"));
        assertThrows(SecurityException.class, () ->
                adminService.hideAnnouncement(studentId, announcement, "Unauthorized"));
        assertThrows(SecurityException.class, () ->
                adminService.cancelStudyGroup(studentId, SAMPLE_GROUP_ID, "Unauthorized"));
        assertThrows(SecurityException.class, () ->
                adminService.archiveStudyGroup(studentId, SAMPLE_GROUP_ID, "Unauthorized"));
    }

    @Test
    void adminCreatesEditsManagesLeadersAndArchivesClub() {

        Club club = adminService.createClub(adminId, "Robotics", "Engineering", "Build robots");
        assertTrue(adminService.assignClubLeader(adminId, club.getClubId(), studentId));

        assertThrows(IllegalArgumentException.class, () ->
                adminService.editClub(adminId, club.getClubId(), "", "Engineering", "Bad edit"));
        assertEquals("Robotics", clubRepository.findById(club.getClubId()).orElseThrow().getName());

        Club edited = adminService.editClub(
                adminId, club.getClubId(), "UKH Robotics", "Engineering", "Campus robotics");
        assertTrue(edited.isLeader(studentId));
        assertTrue(adminService.removeClubLeader(adminId, club.getClubId(), studentId));
        assertTrue(adminService.archiveClub(adminId, club.getClubId()));
        assertFalse(adminService.archiveClub(adminId, club.getClubId()));
    }

    @Test
    void ordinaryStudentCannotChangeClubGovernance() {
        Club club = adminService.createClub(adminId, "Robotics", "Engineering", "Build robots");
        Long id = club.getClubId();
        assertTrue(adminService.assignClubLeader(adminId, id, studentId));

        assertThrows(SecurityException.class,
                () -> adminService.editClub(studentId, id, "Changed", "Engineering", "Changed"));
        assertThrows(SecurityException.class, () -> adminService.assignClubLeader(studentId, id, otherStudentId));
        assertThrows(SecurityException.class, () -> adminService.removeClubLeader(studentId, id, studentId));
        assertThrows(SecurityException.class, () -> adminService.archiveClub(studentId, id));

        Club saved = clubRepository.findById(id).orElseThrow();
        assertEquals("Robotics", saved.getName());
        assertTrue(saved.isLeader(studentId));
        assertFalse(saved.isLeader(otherStudentId));
        assertFalse(saved.isArchived());
    }

    @Test
    void missingModerationTargetsAreRejectedWithoutAnAuditRecord() {
        assertThrows(SecurityException.class,
                () -> adminService.hideAnnouncement(studentId, MISSING_TARGET_ID, "Unauthorized"));
        assertThrows(NoSuchElementException.class,
                () -> adminService.hideAnnouncement(adminId, MISSING_TARGET_ID, "Missing target"));
        assertThrows(NoSuchElementException.class,
                () -> adminService.cancelStudyGroup(adminId, MISSING_TARGET_ID, "Missing target"));
        assertThrows(NoSuchElementException.class,
                () -> adminService.archiveStudyGroup(adminId, MISSING_TARGET_ID, "Missing target"));
        assertTrue(adminService.getModerationLog(adminId).isEmpty());
    }

    @Test
    void adminHidesAnnouncementAndLogsModerationAction() {
        Club club = adminService.createClub(adminId, "Demo", "Science", "Test club");
        Announcement announcement = announcements.saveAndFlush(new Announcement(
                club.getClubId(), "Spam", "Off-topic post"));

        assertTrue(adminService.hideAnnouncement(
                adminId, announcement, "Violates campus policy"));
        assertFalse(adminService.hideAnnouncement(
                adminId, announcement, "Duplicate hide"));
        assertTrue(adminService.isAnnouncementHidden(announcement.getAnnouncementId()));
        List<AdminService.ModerationRecord> audit = adminService.getModerationLog(adminId);
        assertEquals(ONE_RECORD, audit.size());
        assertEquals(AdminService.ModerationAction.HIDE_ANNOUNCEMENT, audit.getFirst().getAction());
        assertEquals(announcement.getAnnouncementId(), audit.getFirst().getTargetId());
        assertEquals(adminId, audit.getFirst().getAdminId());
        assertEquals("Violates campus policy", audit.getFirst().getReason());
    }

    @Test
    void deletingAnnouncementAtDatabaseBoundaryRetainsModerationHistory() {
        Club club = adminService.createClub(adminId, "Demo", "Science", "Test club");
        Long id = announcements.saveAndFlush(new Announcement(
                club.getClubId(), "Off-topic", "Synthetic content")).getAnnouncementId();
        assertTrue(adminService.hideAnnouncement(adminId, id, "Violates campus policy"));
        LocalDateTime recordedAt = adminService.getModerationLog(adminId).getFirst().getTimestamp();

        assertEquals(1, sql.update("delete from announcements where announcement_id = ?", id));
        assertFalse(adminService.isAnnouncementHidden(id));
        assertFalse(adminService.getHiddenAnnouncementIds().contains(id));

        List<AdminService.ModerationRecord> audit = adminService.getModerationLog(adminId);
        assertEquals(ONE_RECORD, audit.size());
        AdminService.ModerationRecord record = audit.getFirst();
        assertEquals(AdminService.ModerationAction.HIDE_ANNOUNCEMENT, record.getAction());
        assertEquals(id, record.getTargetId());
        assertEquals(adminId, record.getAdminId());
        assertEquals("Violates campus policy", record.getReason());
        assertEquals(recordedAt, record.getTimestamp());
        assertThrows(SecurityException.class, () -> adminService.getModerationLog(studentId));
    }

    @Test
    void adminCancelsAndArchivesStudyGroup() {

        Club club = adminService.createClub(adminId, "CS Club", "Technology", "Coding sessions");
        club.addMember(studentId);
        club.addMember(otherStudentId);

        Group group = groupService.createGroup(
                "CS301",
                LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(DAYS_AHEAD),
                "Room 201",
                GROUP_CAPACITY,
                studentId,
                club.getClubId());

        assertTrue(adminService.cancelStudyGroup(adminId, group.getId(), "Inappropriate listing"));
        assertFalse(adminService.cancelStudyGroup(adminId, group.getId(), "Duplicate cancel"));
        assertEquals(
                Group.GroupStatus.CANCELLED,
                group.getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
        assertTrue(groupService.searchGroups("CS301").isEmpty());
        assertFalse(groupService.joinGroup(group.getId(), otherStudentId));

        assertTrue(adminService.archiveStudyGroup(adminId, group.getId(), "Archive session"));
        assertFalse(adminService.archiveStudyGroup(adminId, group.getId(), "Duplicate archive"));
        assertEquals(
                Group.GroupStatus.ARCHIVED,
                group.getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
        assertThrows(IllegalStateException.class, () ->
                adminService.cancelStudyGroup(adminId, group.getId(), "Cannot cancel archived"));
        List<AdminService.ModerationRecord> audit = adminService.getModerationLog(adminId);
        assertEquals(TWO_RECORDS, audit.size());
        assertTrue(audit.stream().allMatch(record -> group.getId().equals(record.getTargetId())));
    }
}
