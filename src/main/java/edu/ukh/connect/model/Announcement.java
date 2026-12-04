package edu.ukh.connect.model;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/**
 * Represents an announcement published by a university club.
 * Related requirement: US-06.
 */
@Entity
@Table(name = "announcements")
public class Announcement {

    protected Announcement() {
    }

    // Attributes
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long announcementId;
    private Long clubId;
    private String title;
    private String body;
    private LocalDateTime createdAt;

    /**
      * Creates a new club announcement.
      */
    public Announcement(Long announcementId, Long clubId,
            String title, String body) {

        this(clubId, title, body);
        if (announcementId == null || announcementId <= 0) {
            throw new IllegalArgumentException(
                    "IDs must be positive.");
        }

        this.announcementId = announcementId;
    }

    /** Creates an announcement with a database-generated ID. */
    public Announcement(Long clubId, String title, String body) {
        if (clubId == null || clubId <= 0) {
            throw new IllegalArgumentException("Club ID must be positive.");
        }
        validateContent(title, body);
        this.clubId = clubId;
        this.title = title;
        this.body = body;
        this.createdAt = LocalDateTime.now(java.time.ZoneId.of("Asia/Baghdad"));
    }

    /**
      * Returns the announcement ID.
      */
    public Long getAnnouncementId() {
        return announcementId;
    }

    /**
      * Returns the club ID.
      */
    public Long getClubId() {
        return clubId;
    }

    /**
      * Returns the announcement title.
      */
    public String getTitle() {
        return title;
    }

    /**
      * Returns the announcement body.
      */
    public String getBody() {
        return body;
    }

    /**
      * Returns the announcement creation date.
      */
    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    /**
      * Updates the title and body of an announcement.
      */
    public void updateContent(String newTitle,
            String newBody) {

        validateContent(newTitle, newBody);

        this.title = newTitle;
        this.body = newBody;
    }

    /**
      * Checks that the title and body are not empty.
      */
    private void validateContent(String title, String body) {

        if (title == null || title.isBlank()
                || body == null || body.isBlank()) {
            throw new IllegalArgumentException(
                    "Title and body cannot be empty.");
        }
    }
}
