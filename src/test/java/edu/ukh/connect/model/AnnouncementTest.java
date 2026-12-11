package edu.ukh.connect.model;

import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Tests the announcement model rules that support US-06. */
class AnnouncementTest {
    @Test
    void updateChangesContentAndPreservesClubAndCreationTime() {
        // Setup
        long clubId = 2L;
        Announcement announcement = new Announcement(clubId, "Workshop", "Meet in Room 201.");
        LocalDateTime originalCreationTime = announcement.getCreatedAt();

        // Call
        announcement.updateContent("Workshop moved", "Meet in Room 305.");

        // Assertion
        assertEquals("Workshop moved", announcement.getTitle());
        assertEquals("Meet in Room 305.", announcement.getBody());
        assertEquals(clubId, announcement.getClubId());
        assertEquals(originalCreationTime, announcement.getCreatedAt());
    }

    @ParameterizedTest
    @ValueSource(longs = {0L, -1L, -10L})
    void rejectsNonPositiveClubId(long clubId) {
        // Setup
        String title = "Workshop";
        String body = "Meet in Room 201.";

        // Call and assertion
        assertThrows(IllegalArgumentException.class, () -> new Announcement(clubId, title, body));
    }

    @Test
    void emptyBodyRejectsUpdateAndPreservesOriginalContent() {
        // Setup
        String originalTitle = "Workshop";
        String originalBody = "Meet in Room 201.";
        Announcement announcement = new Announcement(2L, originalTitle, originalBody);

        // Call and assertion
        assertThrows(IllegalArgumentException.class, () -> announcement.updateContent("Workshop moved", ""));
        assertEquals(originalTitle, announcement.getTitle());
        assertEquals(originalBody, announcement.getBody());
    }

    @Test
    void acceptsFirstPositiveClubIdAndSingleCharacterContent() {
        // Setup
        long clubId = 1L;
        String title = "A";
        String body = "B";

        // Call
        Announcement announcement = new Announcement(clubId, title, body);

        // Assertion
        assertEquals(clubId, announcement.getClubId());
        assertEquals(title, announcement.getTitle());
        assertEquals(body, announcement.getBody());
    }
}
