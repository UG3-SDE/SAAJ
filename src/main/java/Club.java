import java.util.Collections;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * Represents a university campus club in UKH Connect (US-03, US-04, US-05, US-13).
 */
public class Club {

    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_DESCRIPTION_LENGTH = 500;

    private final String clubId;
    private String name;
    private String category;
    private String description;
    private boolean isArchived;
    private final Set<String> leaderIds;
    private final Set<String> memberIds;

    public Club(String clubId, String name, String category, String description) {
        if (isInvalidId(clubId)) {
            throw new IllegalArgumentException("Club ID cannot be empty.");
        }

        this.clubId = clubId.trim();
        this.isArchived = false;
        this.leaderIds = new HashSet<>();
        this.memberIds = new HashSet<>();

        setName(name);
        setCategory(category);
        setDescription(description);
    }

    public String getClubId() {
        return clubId;
    }

    public String getName() {
        return name;
    }

    public String getCategory() {
        return category;
    }

    public String getDescription() {
        return description;
    }

    public boolean isArchived() {
        return isArchived;
    }

    public int getMemberCount() {
        return memberIds.size();
    }

    public Set<String> getLeaderIds() {
        return Collections.unmodifiableSet(leaderIds);
    }

    public Set<String> getMemberIds() {
        return Collections.unmodifiableSet(memberIds);
    }

    public void setName(String name) {
        validateName(name);
        this.name = name.trim();
    }

    public void setCategory(String category) {
        validateCategory(category);
        this.category = category.trim();
    }

    public void setDescription(String description) {
        validateDescription(description);
        this.description = description.trim();
    }

    public void setArchived(boolean archived) {
        this.isArchived = archived;
    }

    public boolean isLeader(String studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return leaderIds.contains(studentId.trim());
    }

    public void assignLeader(String studentId) {
        if (isArchived) {
            throw new IllegalStateException("Cannot assign a leader to an archived club.");
        }
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID cannot be empty.");
        }
        String normalizedId = studentId.trim();
        memberIds.add(normalizedId);
        leaderIds.add(normalizedId);
    }

    public void removeLeader(String studentId) {
        if (!isInvalidId(studentId)) {
            leaderIds.remove(studentId.trim());
        }
    }

    public boolean isMember(String studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return memberIds.contains(studentId.trim());
    }

    public boolean addMember(String studentId) {
        if (isArchived || isInvalidId(studentId)) {
            return false;
        }
        return memberIds.add(studentId.trim());
    }

    public boolean removeMember(String studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        // US-04 AC4: assigned leaders cannot leave until leadership is revoked by an admin.
        if (isLeader(studentId)) {
            throw new IllegalStateException("Assigned club leaders cannot leave before reassignment.");
        }
        return memberIds.remove(studentId.trim());
    }

    public void updateDetails(String requesterId, String newName, String newDescription) {
        if (!isLeader(requesterId)) {
            throw new SecurityException("Only an assigned leader can edit this club.");
        }
        validateName(newName);
        validateDescription(newDescription);
        setName(newName);
        setDescription(newDescription);
    }

    public void archive() {
        this.isArchived = true;
    }

    private boolean isInvalidId(String id) {
        return id == null || id.isBlank();
    }

    private void validateName(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_NAME_LENGTH) {
            throw new IllegalArgumentException("Club name is invalid.");
        }
    }

    private void validateCategory(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Club category cannot be empty.");
        }
    }

    private void validateDescription(String value) {
        if (value == null || value.trim().length() > MAX_DESCRIPTION_LENGTH) {
            throw new IllegalArgumentException("Club description is invalid.");
        }
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj) {
            return true;
        }
        if (!(obj instanceof Club)) {
            return false;
        }
        Club other = (Club) obj;
        return Objects.equals(clubId, other.clubId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(clubId);
    }
}