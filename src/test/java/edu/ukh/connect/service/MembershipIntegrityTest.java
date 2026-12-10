package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Group.GroupStatus;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ClubRepository.JoinStatus;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService.ModerationAction;
import edu.ukh.connect.service.AdminService.ModerationRecord;
import edu.ukh.connect.service.GroupService.JoinResult;
import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Exercises student-only writes and conflicting transactions against real PostgreSQL rows. */
class MembershipIntegrityTest extends DatabaseTest {
    private static final int TIMEOUT_SECONDS = 10;
    @Autowired private GroupService groups;
    @Autowired private ClubService clubs;
    @Autowired private ClubRepository clubRepository;
    @Autowired private MembershipService memberships;
    @Autowired private AdminService admins;
    @Autowired private AnnouncementService announcementService;
    @Autowired private AnnouncementRepository announcements;
    @Autowired private UserRepository users;
    @Autowired private ParticipantRepository participants;
    @Autowired private JdbcTemplate sql;
    @Autowired private PlatformTransactionManager transactions;

    private Long student() {
        return users.saveAndFlush(new Student("Demo", "Science", 2, List.of(), List.of())).getUserId();
    }

    private Long administrator() {
        Long id = users.saveAndFlush(new User("Demo administrator")).getUserId();
        sql.update("insert into administrators(user_id) values (?)", id);
        return id;
    }

    private Club club() {
        return clubRepository.save(new Club("Music", "Arts", "Practice sessions"));
    }

    private Group group(Long organizer) {
        return groups.createGroup("Practice", LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1),
                "Library", 3, organizer, null);
    }

    @Test
    void missingStudentsAndAccountOnlyUsersCannotAcquireStudentRecords() {
        Long organizer = student();
        Long admin = administrator();
        Club club = club();
        Group group = group(organizer);
        for (Long invalid : List.of(Long.MAX_VALUE, admin)) {
            assertThrows(IllegalArgumentException.class, () -> group(invalid));
            assertFalse(groups.joinGroup(group.getId(), invalid));
            assertEquals(JoinStatus.STUDENT_NOT_FOUND, clubs.joinClub(invalid, club.getClubId()).getStatus());
            assertFalse(memberships.joinClub(invalid, club));
            assertThrows(SecurityException.class, () -> admins.assignClubLeader(organizer, club.getClubId(), invalid));
            assertThrows(NoSuchElementException.class, () -> admins.assignClubLeader(admin, club.getClubId(), invalid));
            assertFalse(clubs.isLeader(invalid, club.getClubId()));
            assertEquals(0, sql.queryForObject("select count(*) from study_groups where organizer_id = ?",
                    Integer.class, invalid));
        }
        assertEquals(0, clubs.getMemberCount(club.getClubId()));
        assertEquals(1, participants.count(group.getId()));
    }

    @Test
    void concurrentAndRepeatedClubJoinsKeepOneMembership() throws Exception {
        Club club = club();
        Long id = student();
        withContendingWrite(
                () -> assertTrue(memberships.joinClub(id, club)),
                () -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
                    assertFalse(clubs.isMember(id, club.getClubId()));
                    assertEquals(JoinStatus.DUPLICATE, clubs.joinClub(id, club.getClubId()).getStatus());
                }));
        assertFalse(memberships.joinClub(id, club));
        assertEquals(1, sql.queryForObject(
                "select count(*) from club_memberships where club_id = ? and student_id = ?",
                Integer.class, club.getClubId(), id));
    }

    @Test
    void committedCapacityReductionPreventsWaitingJoin() throws Exception {
        Long organizer = student();
        Group group = group(organizer);
        assertTrue(groups.joinGroup(group.getId(), student()));
        Long contender = student();
        withContendingWrite(() -> assertTrue(reduceCapacity(group, organizer)),
                () -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
                    assertEquals(3, groups.getGroupById(group.getId()).orElseThrow().getMaxCapacity());
                    assertFalse(groups.joinGroup(group.getId(), contender));
                }));
        assertOccupancy(group, 2);
    }

    @Test
    void committedJoinPreventsWaitingCapacityReduction() throws Exception {
        Long organizer = student();
        Group group = group(organizer);
        assertTrue(groups.joinGroup(group.getId(), student()));
        Long contender = student();
        withContendingWrite(() -> assertTrue(groups.joinGroup(group.getId(), contender)),
                () -> assertThrows(IllegalArgumentException.class, () -> reduceCapacity(group, organizer)));
        assertOccupancy(group, 3);
    }

    @Test
    void waitingJoinClaimsTheSeatReleasedByOrganizerRemoval() throws Exception {
        Long organizer = student();
        Long removed = student();
        Long retained = student();
        Long contender = student();
        Group group = group(organizer);
        Long id = group.getId();
        assertTrue(groups.joinGroup(id, removed));
        assertTrue(groups.joinGroup(id, retained));

        withContendingWrite(() -> assertTrue(groups.removeParticipant(id, organizer, removed)),
                () -> assertEquals(JoinResult.JOINED, groups.joinGroupWithResult(id, contender)));

        assertOccupancy(group, 3);
        assertEquals(GroupStatus.FULL, persistedGroupStatus(id));
        assertTrue(groups.getVisibleRoster(id, removed).isEmpty());
        assertEquals(3, groups.getVisibleRoster(id, retained).size());
        assertEquals(3, groups.getVisibleRoster(id, contender).size());
    }

    @Test
    void committedOrganizerCancellationRejectsWaitingJoin() throws Exception {
        Long organizer = student();
        Long contender = student();
        Group group = group(organizer);
        Long id = group.getId();
        assertTrue(groups.joinGroup(id, student()));

        withContendingWrite(() -> assertTrue(groups.cancelGroup(id, organizer)),
                () -> assertEquals(JoinResult.CANCELLED, groups.joinGroupWithResult(id, contender)));

        assertEquals(GroupStatus.CANCELLED, persistedGroupStatus(id));
        assertEquals(2, participants.count(id));
        assertTrue(groups.getVisibleRoster(id, contender).isEmpty());
    }

    @Test
    void committedAdminArchiveRejectsWaitingJoin() throws Exception {
        Long admin = administrator();
        Long contender = student();
        Group group = group(student());
        Long id = group.getId();
        assertTrue(groups.joinGroup(id, student()));

        withContendingWrite(() -> assertTrue(admins.archiveStudyGroup(admin, id, "Archive obsolete session")),
                () -> assertEquals(JoinResult.ARCHIVED, groups.joinGroupWithResult(id, contender)));

        assertEquals(GroupStatus.ARCHIVED, persistedGroupStatus(id));
        assertEquals(2, participants.count(id));
        assertTrue(groups.getVisibleRoster(id, contender).isEmpty());
    }

    @Test
    void committedHidePreventsWaitingLeaderDelete() throws Exception {
        Long admin = administrator();
        Long leader = student();
        Long clubId = club().getClubId();
        assertTrue(admins.assignClubLeader(admin, clubId, leader));
        Long announcementId = announcementService.publish(clubId, leader, "Notice", "Synthetic content")
                .getAnnouncementId();

        withContendingWrite(() -> assertTrue(admins.hideAnnouncement(admin, announcementId, "Moderation hold")),
                () -> {
                    IllegalStateException rejected = assertThrows(IllegalStateException.class,
                            () -> announcementService.delete(clubId, announcementId, leader));
                    assertEquals("This announcement is held by moderation.", rejected.getMessage());
                });

        assertTrue(announcements.existsById(announcementId));
        assertTrue(admins.isAnnouncementHidden(announcementId));
        List<ModerationRecord> audit = announcementAudit(admin, announcementId);
        assertEquals(1, audit.size());
        assertEquals(admin, audit.getFirst().getAdminId());
        assertEquals("Moderation hold", audit.getFirst().getReason());
    }

    @Test
    void committedLeaderDeleteRejectsWaitingHideWithoutAnAudit() throws Exception {
        Long admin = administrator();
        Long leader = student();
        Long clubId = club().getClubId();
        assertTrue(admins.assignClubLeader(admin, clubId, leader));
        Long announcementId = announcementService.publish(clubId, leader, "Notice", "Synthetic content")
                .getAnnouncementId();

        withContendingWrite(() -> announcementService.delete(clubId, announcementId, leader),
                () -> {
                    NoSuchElementException rejected = assertThrows(NoSuchElementException.class,
                            () -> admins.hideAnnouncement(admin, announcementId, "Missing target"));
                    assertEquals("Announcement not found.", rejected.getMessage());
                });

        assertFalse(announcements.existsById(announcementId));
        assertTrue(announcementAudit(admin, announcementId).isEmpty());
    }

    private List<ModerationRecord> announcementAudit(Long admin, Long announcementId) {
        return admins.getModerationLog(admin).stream()
                .filter(record -> record.getAction() == ModerationAction.HIDE_ANNOUNCEMENT
                        && announcementId.equals(record.getTargetId()))
                .toList();
    }

    private GroupStatus persistedGroupStatus(Long id) {
        Group saved = groups.getGroupById(id).orElseThrow();
        return saved.getStatus(participants.count(id), LocalDateTime.now(AdminService.BAGHDAD_ZONE));
    }

    private boolean reduceCapacity(Group group, Long organizer) {
        return groups.editGroup(group.getId(), organizer, group.getCourseTopic(),
                group.getMeetingDateTime(), group.getVenue(), 2);
    }

    private void assertOccupancy(Group group, int expected) {
        assertEquals(expected, groups.getGroupById(group.getId()).orElseThrow().getMaxCapacity());
        assertEquals(expected, participants.count(group.getId()));
    }

    /** Hold the first service transaction until PostgreSQL sees a second backend waiting on it. */
    private void withContendingWrite(Runnable first, Runnable second) throws Exception {
        var firstHasWritten = new CountDownLatch(1);
        var worker = Executors.newSingleThreadExecutor();
        try {
            var waitingWrite = worker.submit(() -> {
                assertTrue(firstHasWritten.await(TIMEOUT_SECONDS, TimeUnit.SECONDS));
                second.run();
                return null;
            });
            new TransactionTemplate(transactions).executeWithoutResult(status -> {
                first.run();
                firstHasWritten.countDown();
                long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(TIMEOUT_SECONDS);
                while (!sql.queryForObject("""
                        select exists(select from pg_locks where not granted
                            and pg_backend_pid() = any(pg_blocking_pids(pid)))
                        """, Boolean.class)) {
                    assertTrue(System.nanoTime() < deadline, "Second transaction never waited on the first");
                    java.util.concurrent.locks.LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(20));
                }
            });
            waitingWrite.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } finally {
            worker.shutdownNow();
            assertTrue(worker.awaitTermination(TIMEOUT_SECONDS, TimeUnit.SECONDS));
        }
    }
}
