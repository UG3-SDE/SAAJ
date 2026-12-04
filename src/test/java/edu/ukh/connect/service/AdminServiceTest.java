package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.repository.ClubRepository;
import java.time.LocalDateTime;
import java.util.Set;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests administrator governance and direct moderation behavior (US-13, US-14). */
class AdminServiceTest {

    private static final Long ADMIN_ID = 99L;
    private static final Long STUDENT_ID = 5L;
    private static final Long OTHER_STUDENT_ID = 6L;
    private static final Long ANNOUNCEMENT_ID = 1L;
    private static final Long SAMPLE_CLUB_ID = 1L;
    private static final Long SAMPLE_GROUP_ID = 1L;
    private static final int GROUP_CAPACITY = 5;
    private static final int ONE_PARTICIPANT = 1;
    private static final int DAYS_AHEAD = 2;
    private static final int ONE_RECORD = 1;
    private static final int TWO_RECORDS = 2;

    @Test
    void nonAdminIsRejectedFromGovernanceAndModeration() {
        ClubRepository clubRepository = new ClubRepository();
        GroupService groupService = new GroupService(clubRepository);
        AdminService adminService = new AdminService(
                clubRepository, groupService, Set.of(ADMIN_ID));
        Announcement announcement = new Announcement(
                ANNOUNCEMENT_ID, SAMPLE_CLUB_ID, "Notice", "Campus event");

        assertThrows(SecurityException.class, () ->
                adminService.createClub(STUDENT_ID, "Chess", "Sports", "Campus chess"));
        assertThrows(SecurityException.class, () ->
                adminService.hideAnnouncement(STUDENT_ID, announcement, "Unauthorized"));
        assertThrows(SecurityException.class, () ->
                adminService.cancelStudyGroup(STUDENT_ID, SAMPLE_GROUP_ID, "Unauthorized"));
        assertThrows(SecurityException.class, () ->
                adminService.archiveStudyGroup(STUDENT_ID, SAMPLE_GROUP_ID, "Unauthorized"));
    }

    @Test
    void adminCreatesEditsManagesLeadersAndArchivesClub() {
        ClubRepository clubRepository = new ClubRepository();
        GroupService groupService = new GroupService(clubRepository);
        AdminService adminService = new AdminService(
                clubRepository, groupService, Set.of(ADMIN_ID));

        Club club = adminService.createClub(ADMIN_ID, "Robotics", "Engineering", "Build robots");
        assertTrue(adminService.assignClubLeader(ADMIN_ID, club.getClubId(), STUDENT_ID));

        assertThrows(IllegalArgumentException.class, () ->
                adminService.editClub(ADMIN_ID, club.getClubId(), "", "Engineering", "Bad edit"));
        assertEquals("Robotics", clubRepository.findById(club.getClubId()).orElseThrow().getName());

        Club edited = adminService.editClub(
                ADMIN_ID, club.getClubId(), "UKH Robotics", "Engineering", "Campus robotics");
        assertTrue(edited.isLeader(STUDENT_ID));
        assertTrue(adminService.removeClubLeader(ADMIN_ID, club.getClubId(), STUDENT_ID));
        assertTrue(adminService.archiveClub(ADMIN_ID, club.getClubId()));
        assertFalse(adminService.archiveClub(ADMIN_ID, club.getClubId()));
    }

    @Test
    void adminHidesAnnouncementAndLogsModerationAction() {
        ClubRepository clubRepository = new ClubRepository();
        GroupService groupService = new GroupService(clubRepository);
        AdminService adminService = new AdminService(
                clubRepository, groupService, Set.of(ADMIN_ID));
        Announcement announcement = new Announcement(
                ANNOUNCEMENT_ID, SAMPLE_CLUB_ID, "Spam", "Off-topic post");

        assertTrue(adminService.hideAnnouncement(
                ADMIN_ID, announcement, "Violates campus policy"));
        assertFalse(adminService.hideAnnouncement(
                ADMIN_ID, announcement, "Duplicate hide"));
        assertTrue(adminService.isAnnouncementHidden(ANNOUNCEMENT_ID));
        assertEquals(ONE_RECORD, adminService.getModerationLog(ADMIN_ID).size());
        assertEquals(
                AdminService.ModerationAction.HIDE_ANNOUNCEMENT,
                adminService.getModerationLog(ADMIN_ID).get(0).getAction());
    }

    @Test
    void adminCancelsAndArchivesStudyGroup() {
        ClubRepository clubRepository = new ClubRepository();
        GroupService groupService = new GroupService(clubRepository);
        AdminService adminService = new AdminService(
                clubRepository, groupService, Set.of(ADMIN_ID));

        Club club = adminService.createClub(ADMIN_ID, "CS Club", "Technology", "Coding sessions");
        club.addMember(STUDENT_ID);
        club.addMember(OTHER_STUDENT_ID);

        Group group = groupService.createGroup(
                "CS301",
                LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(DAYS_AHEAD),
                "Room 201",
                GROUP_CAPACITY,
                STUDENT_ID,
                club.getClubId());

        assertTrue(adminService.cancelStudyGroup(ADMIN_ID, group.getId(), "Inappropriate listing"));
        assertFalse(adminService.cancelStudyGroup(ADMIN_ID, group.getId(), "Duplicate cancel"));
        assertEquals(
                Group.GroupStatus.CANCELLED,
                group.getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
        assertTrue(groupService.searchGroups("CS301").isEmpty());
        assertFalse(groupService.joinGroup(group.getId(), OTHER_STUDENT_ID));

        assertTrue(adminService.archiveStudyGroup(ADMIN_ID, group.getId(), "Archive session"));
        assertFalse(adminService.archiveStudyGroup(ADMIN_ID, group.getId(), "Duplicate archive"));
        assertEquals(
                Group.GroupStatus.ARCHIVED,
                group.getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
        assertThrows(IllegalStateException.class, () ->
                adminService.cancelStudyGroup(ADMIN_ID, group.getId(), "Cannot cancel archived"));
        assertEquals(TWO_RECORDS, adminService.getModerationLog(ADMIN_ID).size());
    }
}