
    
  
package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ClubRepository.JoinStatus;
import edu.ukh.connect.repository.GroupRepository;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests US-08 joining, leaving and capacity rules against PostgreSQL. */
class StudyGroupJoinTest extends DatabaseTest {

    private static final int CAPACITY = 3;
    private static final Long MISSING_ID = Long.MAX_VALUE;
    private static final ZoneId BAGHDAD = ZoneId.of("Asia/Baghdad");

    @Autowired private ClubRepository clubRepository;
    @Autowired private GroupRepository groups;
    @Autowired private ParticipantRepository participants;
    @Autowired private UserRepository users;
    @Autowired private GroupService service;

    private Long organizerId;
    private Long studentId;
    private Long otherStudentId;
    private Long extraStudentId;
    private Group group;
    private LocalDateTime meetingTime;

    @BeforeEach
    void setUp() {
        organizerId = createStudent();
        studentId = createStudent();
        otherStudentId = createStudent();
        extraStudentId = createStudent();

        meetingTime = LocalDateTime.now(BAGHDAD).plusDays(1);
        group = service.createGroup("Software Engineering", meetingTime,
                "UKH Library", CAPACITY, organizerId, null);
    }

    // TC-08-01: Normal joining
    @Test
    void joinAvailableGroup() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertEquals(2, participants.count(group.getId()));
    }

    // TC-08-02: Last available seat
    @Test
    void joinLastAvailableSeat() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertTrue(service.joinGroup(group.getId(), otherStudentId));
        assertEquals(CAPACITY, participants.count(group.getId()));
    }

    // TC-08-03: Full capacity
    @Test
    void rejectJoinWhenGroupIsFull() {
        fillGroup();
        assertFalse(service.joinGroup(group.getId(), extraStudentId));
        assertEquals(CAPACITY, participants.count(group.getId()));
    }

    // TC-08-04: Duplicate participation
    @Test
    void rejectDuplicateJoin() {
        assertTrue(service.joinGroup(group.getId(), studentId));
        assertFalse(service.joinGroup(group.getId(), studentId));
        assertEquals(2, participants.count(group.getId()));
        assertTrue(service.joinGroup(group.getId(), otherStudentId));
    }

    // TC-08-05: Cancelled group
    @Test
    void rejectJoinCancelledGroup() {
        assertTrue(service.cancelGroup(group.getId(), organizerId));
        assertFalse(service.joinGroup(group.getId(), studentId));
        assertEquals(1, participants.count(group.getId()));
    }

