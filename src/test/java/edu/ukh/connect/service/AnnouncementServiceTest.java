package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Verifies publication and rejection against the isolated PostgreSQL database. */
class AnnouncementServiceTest extends DatabaseTest {
    @Autowired private AnnouncementService service;
    @Autowired private AnnouncementRepository announcements;
    @Autowired private ClubRepository clubs;
    @Autowired private UserRepository users;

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
}
