import java.time.LocalDateTime;
import java.time.ZoneId;

public class Group {

    private static final ZoneId BAGHDAD =
        ZoneId.of("Asia/Baghdad");

    public static final int MIN_CAPACITY = 2;

    private Long id;
    private String courseTopic;
    private LocalDateTime meetingDateTime;
    private String venue;
    private int maxCapacity;
    private Long organizerId;
    private Long clubId;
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

        setCourseTopic(courseTopic);
        setMeetingDateTime(meetingDateTime);
        setVenue(venue);
        setMaxCapacity(maxCapacity);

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
        this.status = GroupStatus.ACTIVE;
    }

    public enum GroupStatus {
        ACTIVE,
        CANCELLED
    }


    // GETTERS

    public Long getId() {
        return id;
    }

    public String getCourseTopic() {
        return courseTopic;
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

    public GroupStatus getStatus() {
        return status;
    }

    
    // SETTERS

     public void setId(Long id) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException(
                    "Group ID must be positive");
        }

        this.id = id;
    }

    public void setCourseTopic(String courseTopic) {
        if (courseTopic == null || courseTopic.isBlank()) {
            throw new IllegalArgumentException(
                    "Course topic cannot be empty");
        }

        this.courseTopic = courseTopic;
    }

    public void setMeetingDateTime(
        LocalDateTime meetingDateTime) {

    if (meetingDateTime == null ||
            !meetingDateTime.isAfter(
                    LocalDateTime.now(BAGHDAD))) {

        throw new IllegalArgumentException(
                "Meeting time must be in the future.");
    }

    this.meetingDateTime = meetingDateTime;
    }

    public void setVenue(String venue) {
        if (venue == null || venue.isBlank()) {
            throw new IllegalArgumentException(
                    "Venue cannot be empty");
        }

        this.venue = venue;
    }

    public void setMaxCapacity(int maxCapacity) {
    if (maxCapacity < MIN_CAPACITY) {
        throw new IllegalArgumentException(
                "Capacity must be at least two.");
    }

    this.maxCapacity = maxCapacity;
    }


    // BUSINESS LOGIC

    // Checks whether the group can accept another participant.
    public boolean hasAvailableSeat(int currentParticipants) {
        return currentParticipants >= 0
                && currentParticipants < maxCapacity;
    }

    // Checks whether the group is active and has not ended.
    public boolean isJoinable(
            int currentParticipants,
            LocalDateTime currentTime) {

        return status == GroupStatus.ACTIVE
                && meetingDateTime.isAfter(currentTime)
                && hasAvailableSeat(currentParticipants);
    }

    // Update the study group's information.
    public void updateDetails(
            String courseTopic,
            LocalDateTime meetingDateTime,
            String venue,
            int maxCapacity) {

        setCourseTopic(courseTopic);
        setMeetingDateTime(meetingDateTime);
        setVenue(venue);
        setMaxCapacity(maxCapacity);
    }

    // Cancel the study group
    public void cancel() {
        this.status = GroupStatus.CANCELLED;
    }
}
