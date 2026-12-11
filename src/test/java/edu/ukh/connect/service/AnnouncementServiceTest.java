package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService.ModerationRecord;
import java.util.List;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Verifies announcement writes and member visibility against the isolated PostgreSQL database. */
class AnnouncementServiceTest extends DatabaseTest {
    @Autowired private AnnouncementService service;
    @Autowired private AnnouncementRepository announcements;
    @Autowired private ClubRepository clubs;
    @Autowired private UserRepository users;
    @Autowired private AdminService admins;
    @Autowired private JdbcTemplate sql;

    private Long clubId;
    private Long leaderId;
    private Long memberId;
    private long initialCount;

    @BeforeEach
    void createClubWithLeaderAndMember() {
        leaderId = student("Test leader");
        memberId = student("Test member");
        Club club = new Club("Chess", "Games", "Practice sessions");
        club.assignLeader(leaderId);
        club.addMember(memberId);
        clubId = clubs.save(club).getClubId();
        initialCount = announcements.count();
    }

    private Long student(String name) {
        return users.saveAndFlush(new Student(name, "Science", 2, List.of(), List.of())).getUserId();
    }

    @Test
    void assignedLeaderPublishesToOwnClub() {
        Announcement published = service.publish(clubId, leaderId, "Practice", "Meet on Friday.");
        Announcement stored = announcements.findById(published.getAnnouncementId()).orElseThrow();

        assertEquals(clubId, stored.getClubId());
        assertEquals("Practice", stored.getTitle());
        assertEquals("Meet on Friday.", stored.getBody());
        assertNotNull(stored.getCreatedAt());
        assertEquals(initialCount + 1, announcements.count());
    }

    @Test
    void ordinaryMemberCannotPublish() {
        assertThrows(SecurityException.class, () -> service.publish(clubId, memberId, "Title", "Body"));
        assertEquals(initialCount, announcements.count());
    }

    @Test
    void leadershipOfAnotherClubDoesNotAuthorizePublication() {
        Club other = new Club("Music", "Arts", "Rehearsals");
        other.assignLeader(memberId);
        clubs.save(other);

        assertThrows(SecurityException.class, () -> service.publish(clubId, memberId, "Title", "Body"));
        assertEquals(initialCount, announcements.count());
    }

    @Test
    void assignedLeaderCannotPublishAfterArchive() {
        clubs.archiveById(clubId);
        assertThrows(IllegalStateException.class, () -> service.publish(clubId, leaderId, "Title", "Body"));
        assertEquals(initialCount, announcements.count());
    }

    @Test
    void missingClubRejectsPublication() {
        assertThrows(NoSuchElementException.class, () -> service.publish(Long.MAX_VALUE, leaderId, "Title", "Body"));
        assertEquals(initialCount, announcements.count());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" \t"})
    void titleAndBodyEachRequireContent(String invalid) {
        assertThrows(IllegalArgumentException.class, () -> service.publish(clubId, leaderId, invalid, "Body"));
        assertThrows(IllegalArgumentException.class, () -> service.publish(clubId, leaderId, "Title", invalid));
        assertEquals(initialCount, announcements.count());
    }

    @Test
    void memberSeesOnlyVisibleAnnouncementsForTheRequestedClubNewestFirst() {
        Announcement first = service.publish(clubId, leaderId, "First", "An earlier update");
        Announcement hidden = service.publish(clubId, leaderId, "Hidden", "A moderated update");
        Announcement latest = service.publish(clubId, leaderId, "Latest", "A newer update");
        Club other = new Club("Music", "Arts", "Rehearsals");
        other.assignLeader(leaderId);
        other.addMember(memberId);
        service.publish(clubs.save(other).getClubId(), leaderId, "Other club", "A rehearsal update");
        Long adminId = student("Test admin");
        sql.update("insert into administrators(user_id) values (?)", adminId);
        assertTrue(admins.hideAnnouncement(adminId, hidden.getAnnouncementId(), "Test moderation"));

        assertEquals(List.of(latest.getAnnouncementId(), first.getAnnouncementId()),
                service.listVisibleForMember(clubId, memberId).stream()
                        .map(Announcement::getAnnouncementId).toList());
    }

    @Test
    void leavingTheClubRemovesFeedAccess() {
        service.publish(clubId, leaderId, "Practice", "Meet on Friday.");
        assertTrue(clubs.removeMembership(memberId, clubId));

        assertTrue(service.listVisibleForMember(clubId, memberId).isEmpty());
        assertTrue(service.listVisibleForMember(clubId, null).isEmpty());
    }

    @Test
    void archivedClubIsExcludedEvenForMembers() {
        service.publish(clubId, leaderId, "Practice", "Meet on Friday.");
        assertTrue(clubs.archiveById(clubId));

        assertTrue(service.listVisibleForMember(clubId, memberId).isEmpty());
    }

    @Test
    void assignedLeaderEditsOnlyTheContentOfAnExistingAnnouncement() {
        Announcement original = announcements.findById(publishPractice()).orElseThrow();

        service.edit(clubId, original.getAnnouncementId(), leaderId, "New time", "Meet on Saturday.");

        Announcement visible = service.listVisibleForMember(clubId, memberId).getFirst();
        assertEquals(original.getAnnouncementId(), visible.getAnnouncementId());
        assertEquals(original.getClubId(), visible.getClubId());
        assertEquals(original.getCreatedAt(), visible.getCreatedAt());
        assertEquals("New time", visible.getTitle());
        assertEquals("Meet on Saturday.", visible.getBody());
        assertEquals(initialCount + 1, announcements.count());
    }

    @Test
    void memberCannotEditAnAnnouncement() {
        Long announcementId = publishPractice();

        assertThrows(SecurityException.class,
                () -> service.edit(clubId, announcementId, memberId, "New title", "New body"));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void clubLeaderCannotEditAnotherClubsAnnouncement() {
        Long announcementId = publishPractice();
        Club other = new Club("Music", "Arts", "Rehearsals");
        other.assignLeader(memberId);
        Long otherClubId = clubs.save(other).getClubId();

        assertThrows(NoSuchElementException.class,
                () -> service.edit(otherClubId, announcementId, memberId, "New title", "New body"));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void leaderCannotEditAnAnnouncementAfterArchive() {
        Long announcementId = publishPractice();
        assertTrue(clubs.archiveById(clubId));

        assertThrows(IllegalStateException.class,
                () -> service.edit(clubId, announcementId, leaderId, "New title", "New body"));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void missingAnnouncementRejectsEdit() {
        assertThrows(NoSuchElementException.class,
                () -> service.edit(clubId, Long.MAX_VALUE, leaderId, "New title", "New body"));
        assertEquals(initialCount, announcements.count());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" \t"})
    void invalidEditPreservesBothOriginalFields(String invalid) {
        Long announcementId = publishPractice();

        assertThrows(IllegalArgumentException.class,
                () -> service.edit(clubId, announcementId, leaderId, invalid, "New body"));
        assertOriginalPracticeContent(announcementId);
        assertThrows(IllegalArgumentException.class,
                () -> service.edit(clubId, announcementId, leaderId, "New title", invalid));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void assignedLeaderPermanentlyDeletesAnOrdinaryAnnouncement() {
        Long announcementId = publishPractice();
        Long remainingId = service.publish(clubId, leaderId, "Other post", "Keep this update.")
                .getAnnouncementId();

        service.delete(clubId, announcementId, leaderId);

        assertTrue(announcements.findById(announcementId).isEmpty());
        assertEquals(List.of(remainingId), service.listVisibleForMember(clubId, memberId).stream()
                .map(Announcement::getAnnouncementId).toList());
        assertThrows(NoSuchElementException.class, () -> service.delete(clubId, announcementId, leaderId));
    }

    @Test
    void ordinaryMemberCannotDeleteAnAnnouncement() {
        Long announcementId = publishPractice();

        assertThrows(SecurityException.class, () -> service.delete(clubId, announcementId, memberId));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void clubLeaderCannotDeleteAnotherClubsAnnouncement() {
        Long announcementId = publishPractice();
        Club other = new Club("Music", "Arts", "Rehearsals");
        other.assignLeader(memberId);
        Long otherClubId = clubs.save(other).getClubId();

        assertThrows(NoSuchElementException.class, () -> service.delete(otherClubId, announcementId, memberId));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void leaderCannotDeleteAnAnnouncementAfterArchive() {
        Long announcementId = publishPractice();
        assertTrue(clubs.archiveById(clubId));

        assertThrows(IllegalStateException.class, () -> service.delete(clubId, announcementId, leaderId));
        assertOriginalPracticeContent(announcementId);
    }

    @Test
    void leaderPermanentlyDeletesHiddenAnnouncementAndRetainsAudit() {
        Long announcementId = publishPractice();
        Long adminId = student("Test admin");
        sql.update("insert into administrators(user_id) values (?)", adminId);
        assertTrue(admins.hideAnnouncement(adminId, announcementId, "Test moderation"));
        ModerationRecord original = admins.getModerationLog(adminId).getLast();

        service.delete(clubId, announcementId, leaderId);

        assertTrue(announcements.findById(announcementId).isEmpty());
        assertFalse(admins.isAnnouncementHidden(announcementId));
        assertTrue(service.listVisibleForMember(clubId, memberId).isEmpty());
        List<ModerationRecord> audit = admins.getModerationLog(adminId).stream()
                .filter(record -> announcementId.equals(record.getTargetId()))
                .toList();
        assertEquals(1, audit.size());
        ModerationRecord retained = audit.getFirst();
        assertEquals(AdminService.ModerationAction.HIDE_ANNOUNCEMENT, retained.getAction());
        assertEquals(announcementId, retained.getTargetId());
        assertEquals(adminId, retained.getAdminId());
        assertEquals("Test moderation", retained.getReason());
        assertEquals(original.getTimestamp(), retained.getTimestamp());
    }

    @Test
    void revokedLeaderKeepsMemberAccessButCannotWriteAnnouncements() {
        Long announcementId = publishPractice();
        Long adminId = student("Test admin");
        sql.update("insert into administrators(user_id) values (?)", adminId);
        assertTrue(admins.removeClubLeader(adminId, clubId, leaderId));

        Club club = clubs.findById(clubId).orElseThrow();
        assertFalse(club.isLeader(leaderId));
        assertTrue(club.isMember(leaderId));
        assertThrows(SecurityException.class, () -> publishPractice());
        assertThrows(SecurityException.class,
                () -> service.edit(clubId, announcementId, leaderId, "New title", "New body"));
        assertThrows(SecurityException.class, () -> service.delete(clubId, announcementId, leaderId));

        assertEquals(initialCount + 1, announcements.count());
        assertOriginalPracticeContent(announcementId);
        assertEquals(List.of(announcementId), service.listVisibleForMember(clubId, leaderId).stream()
                .map(Announcement::getAnnouncementId).toList());
    }

    private Long publishPractice() {
        return service.publish(clubId, leaderId, "Practice", "Meet on Friday.").getAnnouncementId();
    }

    private void assertOriginalPracticeContent(Long announcementId) {
        Announcement stored = announcements.findById(announcementId).orElseThrow();
        assertEquals("Practice", stored.getTitle());
        assertEquals("Meet on Friday.", stored.getBody());
    }
}
