package edu.ukh.connect.service;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Protects the transactional PostgreSQL study-group capacity rule. */
class GroupServiceTest extends DatabaseTest {
    @Autowired private GroupService service;
    @Autowired private ClubRepository clubs;
    @Autowired private ParticipantRepository participants;
    @Autowired private UserRepository users;

    @Autowired private PlatformTransactionManager transactions;

    @Test
    void creatingClubLinkedGroupRequiresMembershipInThatClub() {
        Long organizer = createStudent();
        Long clubId = clubs.save(new Club("Engineering", "Academic", "Study sessions")).getClubId();
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1);
        int groupCount = service.getAllGroups().size();

        assertThrows(IllegalArgumentException.class,
                () -> service.createGroup("CSE301", meeting, "Library", 2, organizer, clubId));
        assertEquals(groupCount, service.getAllGroups().size());

        assertEquals(ClubRepository.JoinStatus.ADDED, clubs.tryAddUniqueMembership(organizer, clubId));
        Group created = service.createGroup("CSE301", meeting, "Library", 2, organizer, clubId);
        assertEquals(clubId, service.getGroupById(created.getId()).orElseThrow().getClubId());
        assertEquals(1, participants.count(created.getId()));
    }

    @Test
    void minimumCapacityGroupReservesFirstSeatForOrganizer() {
        Long organizer = createStudent();
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1);
        Long id = service.createGroup("CSE301", meeting, "Library", 2, organizer, null).getId();

        Group saved = service.getGroupById(id).orElseThrow();
        assertEquals(2, saved.getMaxCapacity());
        assertEquals(organizer, saved.getOrganizerId());
        assertEquals(GroupService.JoinResult.ALREADY_JOINED, service.joinGroupWithResult(id, organizer));
        assertEquals(1, participants.count(id));
    }

    @ParameterizedTest
    @CsvSource({"-1, 2", "1, 1"})
    void rejectsInvalidMeetingTimeOrCapacityWithoutSavingGroup(int daysFromNow, int capacity) {
        Long organizer = createStudent();
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(daysFromNow);
        int groupCount = service.getAllGroups().size();

        assertThrows(IllegalArgumentException.class,
                () -> service.createGroup("CSE301", meeting, "Library", capacity, organizer, null));
        assertEquals(groupCount, service.getAllGroups().size());
    }

    @Test
    void organizerEditsVenueAndDescriptionAndLegacyEditKeepsDescription() {
        Long organizer = createStudent();
        Long student = createStudent();
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1);
        Long id = service.createGroup("CSE301", meeting, "Library", 3, organizer, null).getId();
        assertEquals("", service.getGroupById(id).orElseThrow().getDescription());

        assertFalse(service.editGroup(id, student, "CSE301", meeting, "Other room", 3, "Denied"));
        Group unchanged = service.getGroupById(id).orElseThrow();
        assertEquals("Library", unchanged.getVenue());
        assertEquals("", unchanged.getDescription());

        assertTrue(service.editGroup(id, organizer, "CSE301", meeting, " Room 2 ", 3, " Review concurrency "));
        Group updated = service.getGroupById(id).orElseThrow();
        assertEquals("CSE301", updated.getCourseTopic());
        assertEquals("Room 2", updated.getVenue());
        assertEquals("Review concurrency", updated.getDescription());
        assertTrue(updated.isActive(LocalDateTime.now(AdminService.BAGHDAD_ZONE)));

        assertTrue(service.editGroup(id, organizer, "CSE301", meeting, "Room 3", 3));
        assertEquals("Review concurrency", service.getGroupById(id).orElseThrow().getDescription());
        assertTrue(service.editGroup(id, organizer, "CSE301", meeting, "Room 3", 3, " "));
        assertEquals("", service.getGroupById(id).orElseThrow().getDescription());
    }

    @Test
    void capacityBelowFourEnrolledRejectsTheWholeEdit() {
        Long organizer = createStudent();
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1);
        Long id = service.createGroup("CSE301", meeting, "Library", 4, organizer, null).getId();
        assertTrue(service.editGroup(id, organizer, "CSE301", meeting, "Library", 4, "Original plan"));
        for (int seat = 1; seat < 4; seat++) {
            assertTrue(service.joinGroup(id, createStudent()));
        }

        IllegalArgumentException rejection = assertThrows(IllegalArgumentException.class,
                () -> service.editGroup(id, organizer, "Changed", meeting, "Room 2", 3, "Changed plan"));
        assertEquals("Capacity is below the participant count.", rejection.getMessage());
        Group unchanged = service.getGroupById(id).orElseThrow();
        assertEquals("CSE301", unchanged.getCourseTopic());
        assertEquals("Library", unchanged.getVenue());
        assertEquals("Original plan", unchanged.getDescription());
        assertEquals(4, unchanged.getMaxCapacity());
        assertEquals(4, participants.count(id));
    }

    @Test
    void rolledBackJoinReleasesTheSeatAndOrganizerEditsPersist() {
        Long organizer = createStudent();
        Long student = createStudent();
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(2);
        Long id = service.createGroup("CSE301", meeting, "Library", 2, organizer, null).getId();
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            assertTrue(service.joinGroup(id, student));
            status.setRollbackOnly();
        });
        assertEquals(1, participants.count(id));
        assertTrue(service.joinGroup(id, student));
        assertFalse(service.joinGroup(id, student));
        assertFalse(service.editGroup(id, student, "Changed", meeting, "Room 2", 3));
        assertTrue(service.editGroup(id, organizer, "Changed", meeting, "Room 2", 3));
        assertEquals(3, service.getGroupById(id).orElseThrow().getMaxCapacity());
        assertEquals(GroupService.LeaveResult.ORGANIZER_CANNOT_LEAVE, service.leaveGroupWithResult(id, organizer));
        assertFalse(service.leaveGroup(id, organizer));
        assertEquals(2, participants.count(id));
        assertTrue(service.leaveGroup(id, student));
        assertTrue(service.cancelGroup(id, organizer));
        assertFalse(service.joinGroup(id, student));
        assertEquals(1, participants.count(id));
    }

    private Long createStudent() {
        return users.saveAndFlush(new Student("Demo", "Science", 2, List.of(), List.of())).getUserId();
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 5})
    void competingStudentsProduceOneSuccessfulJoin(int competitors) throws Exception {
        Group group = service.createGroup("CSE301", LocalDateTime.now(AdminService.BAGHDAD_ZONE)
                .plusDays(1), "Study room", 2, createStudent(), null);
        CyclicBarrier start = new CyclicBarrier(competitors);
        List<Future<Boolean>> joins = new ArrayList<>();
        try (var pool = Executors.newFixedThreadPool(competitors)) {
            for (int i = 0; i < competitors; i++) {
                long studentId = createStudent();
                joins.add(pool.submit(() -> {
                    start.await(10, TimeUnit.SECONDS);
                    return service.joinGroup(group.getId(), studentId);
                }));
            }
            int successes = 0;
            for (Future<Boolean> join : joins) {
                if (join.get(10, TimeUnit.SECONDS)) {
                    successes++;
                }
            }
            assertEquals(1, successes);
            assertEquals(group.getMaxCapacity(), participants.count(group.getId()));
        }
    }
}
