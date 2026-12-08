package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ClubRepository.JoinStatus;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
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
    @Autowired private UserRepository users;
    @Autowired private ParticipantRepository participants;
    @Autowired private JdbcTemplate sql;
    @Autowired private PlatformTransactionManager transactions;

    private Long student() {
        return users.saveAndFlush(new Student("Demo", "Science", 2, List.of(), List.of())).getUserId();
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
        Long admin = users.saveAndFlush(new User("Demo administrator")).getUserId();
        sql.update("insert into administrators(user_id) values (?)", admin);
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
