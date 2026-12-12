package edu.ukh.connect.model;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.time.ZoneId;

@Entity(name = "StudyGroup")
@Table(name = "study_groups")
public class Group {

    protected Group() {
    }

    private static final ZoneId BAGHDAD =
        ZoneId.of("Asia/Baghdad");

    public static final int MIN_CAPACITY = 2;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String courseTopic;
    private String description = "";
    private LocalDateTime meetingDateTime;
    private String venue;
    private int maxCapacity;
    private Long organizerId;
    private Long clubId;
    @Enumerated(EnumType.STRING)
    private GroupStatus status;

    /**
     * Creates a new active study group.
     */
    public Group(
            String courseTopic,
            LocalDateTime meetingDateTime,
            String venue,
            int maxCapacity,
            Long organizerId,
            Long clubId) {

        validateDetails(
                courseTopic, meetingDateTime,
                venue, maxCapacity);

        this.courseTopic = courseTopic.trim();
        this.meetingDateTime = meetingDateTime;
        this.venue = venue.trim();
        this.maxCapacity = maxCapacity;

        if (organizerId == null || organizerId <= 0) {
            throw new IllegalArgumentException(
                    "Organizer ID must be positive.");
        }

        if (clubId != null && clubId <= 0) {
            throw new IllegalArgumentException(
                    "Club ID must be positive.");
        }

        this.organizerId = organizerId;
        this.clubId = clubId;
        this.status = GroupStatus.OPEN;
    }

    /** Creates an active study group with an optional description. */
    public Group(String courseTopic, LocalDateTime meetingDateTime, String venue, int maxCapacity,
            Long organizerId, Long clubId, String description) {
        this(courseTopic, meetingDateTime, venue, maxCapacity, organizerId, clubId);
        if (description != null) {
            this.description = description.strip();
        }
    }

    public enum GroupStatus {
        OPEN,
        FULL,
        CANCELLED,
        PAST,
        ARCHIVED
    }


    // GETTERS

    public Long getId() {
        return id;
    }

    public String getCourseTopic() {
        return courseTopic;
    }

    /** Returns the organizer's description, or an empty string when none was supplied. */
    public String getDescription() {
        return description;
    }

    public LocalDateTime getMeetingDateTime() {
        return meetingDateTime;
    }

    public String getVenue() {
        return venue;
    }

    public int getMaxCapacity() {
        return maxCapacity;
    }

    public Long getOrganizerId() {
        return organizerId;
    }

    public Long getClubId() {
        return clubId;
    }

    /**
     * Determines the current study group status.
     */
    public GroupStatus getStatus(
            int currentParticipants,
            LocalDateTime currentTime) {

        if (currentParticipants < 0 || currentTime == null) {
            throw new IllegalArgumentException(
                    "Invalid participant count or time.");
        }

        if (status == GroupStatus.ARCHIVED ||
                status == GroupStatus.CANCELLED) {
            return status;
        }

        if (!meetingDateTime.isAfter(currentTime)) {
            return GroupStatus.PAST;
        }

        if (currentParticipants >= maxCapacity) {
            return GroupStatus.FULL;
        }

        return GroupStatus.OPEN;
    }

    // BUSINESS LOGIC

    // Checks whether the group can accept another participant.
    public boolean hasAvailableSeat(int currentParticipants) {
        return currentParticipants >= 0
                && currentParticipants < maxCapacity;
    }

    /**
     * Checks whether another participant can join.
     * Does not reserve the seat.
     */
    public boolean isJoinable(
            int currentParticipants,
            LocalDateTime currentTime) {

        return isActive(currentTime)
                && hasAvailableSeat(currentParticipants);
    }

    /**
     * Updates group details without exceeding capacity and preserves the current description.
     */
    public void updateDetails(
            String courseTopic,
            LocalDateTime meetingDateTime,
            String venue,
            int maxCapacity,
            int currentParticipants) {
        updateDetails(courseTopic, meetingDateTime, venue, maxCapacity, currentParticipants, null);
    }

    /**
     * Updates group details and optionally replaces the description. A null description
     * preserves the current value and a blank description clears it.
     */
    public void updateDetails(String courseTopic, LocalDateTime meetingDateTime, String venue,
            int maxCapacity, int currentParticipants, String description) {
        if (!isActive(LocalDateTime.now(BAGHDAD))) {
            throw new IllegalStateException(
                    "Only active groups can be edited.");
        }

        validateDetails(
                courseTopic, meetingDateTime,
                venue, maxCapacity);

        if (currentParticipants < 0 ||
                maxCapacity < currentParticipants) {

            throw new IllegalArgumentException(
                    "Capacity cannot be below the participant count.");
        }

        this.courseTopic = courseTopic.trim();
        this.meetingDateTime = meetingDateTime;
        this.venue = venue.trim();
        this.maxCapacity = maxCapacity;
        if (description != null) {
            this.description = description.strip();
        }
    }

    /**
     * Cancels an active study group.
     */
    public void cancel() {
        if (!isActive(LocalDateTime.now(BAGHDAD))) {
            throw new IllegalStateException(
                    "Only active groups can be cancelled.");
        }

        this.status = GroupStatus.CANCELLED;
    }

    /**
     * Archives the study group.
     * Administrator authorization is checked by the service.
     */
    public void archive() {
        this.status = GroupStatus.ARCHIVED;
    }

    /**
     * Checks whether the group is still active.
     */
    public boolean isActive(LocalDateTime currentTime) {
        return currentTime != null
                && status == GroupStatus.OPEN
                && meetingDateTime.isAfter(currentTime);
    }

    private void validateDetails(
            String courseTopic,
            LocalDateTime meetingDateTime,
            String venue,
            int maxCapacity) {

        if (courseTopic == null || courseTopic.isBlank()) {
            throw new IllegalArgumentException(
                    "Course topic cannot be empty.");
        }

        if (meetingDateTime == null ||
                !meetingDateTime.isAfter(
                        LocalDateTime.now(BAGHDAD))) {
            throw new IllegalArgumentException(
                    "Meeting time must be in the future.");
        }

        if (venue == null || venue.isBlank()) {
            throw new IllegalArgumentException(
                    "Venue cannot be empty.");
        }

        if (maxCapacity < MIN_CAPACITY) {
            throw new IllegalArgumentException(
                    "Capacity must be at least two.");
        }
    }
}
