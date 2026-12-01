import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * Represents a university campus club in UKH Connect (US-03, US-04, US-05, US-13).
 */
public class Club {

    public static final long MIN_ID = 1L;
    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_CATEGORY_LENGTH = 50;
    public static final int MAX_DESCRIPTION_LENGTH = 500;

    private final Long clubId;
    private String name;
    private String category;
    private String description;
    private boolean archived;
    private final Set<Long> leaderIds;
    private final Set<Long> memberIds;

    public Club(Long clubId, String name, String category, String description) {
        if (isInvalidId(clubId)) {
            throw new IllegalArgumentException("Club ID must be a positive number.");
        }
        validateName(name);
        validateCategory(category);
        validateDescription(description);

        this.clubId = clubId;
        this.name = name.trim();
        this.category = category.trim();
        this.description = description.trim();
        this.archived = false;
        this.leaderIds = new HashSet<>();
        this.memberIds = new HashSet<>();
    }

    public Long getClubId() {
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
        return archived;
    }

    public int getMemberCount() {
        return memberIds.size();
    }

    public Set<Long> getLeaderIds() {
        return Set.copyOf(leaderIds);
    }

    public Set<Long> getMemberIds() {
        return Set.copyOf(memberIds);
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
        this.archived = archived;
    }

    public boolean isLeader(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return leaderIds.contains(studentId);
    }

    public boolean assignLeader(Long studentId) {
        if (archived) {
            throw new IllegalStateException("Cannot assign a leader to an archived club.");
        }
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID must be a positive number.");
        }
        memberIds.add(studentId);
        return leaderIds.add(studentId);
    }

    public boolean removeLeader(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return leaderIds.remove(studentId);
    }

    public boolean isMember(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return memberIds.contains(studentId);
    }

    public boolean addMember(Long studentId) {
        if (archived || isInvalidId(studentId)) {
            return false;
        }
        return memberIds.add(studentId);
    }

    public boolean removeMember(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        // US-04 AC4: assigned leaders cannot leave until leadership is revoked by an admin.
        if (isLeader(studentId)) {
            throw new IllegalStateException("Assigned club leaders cannot leave before reassignment.");
        }
        return memberIds.remove(studentId);
    }

    public void updateDetails(Long requesterId, String newName, String newDescription) {
        if (archived) {
            throw new IllegalStateException("Cannot edit an archived club.");
        }
        if (!isLeader(requesterId)) {
            throw new SecurityException("Only an assigned leader can edit this club.");
        }
        validateName(newName);
        validateDescription(newDescription);
        setName(newName);
        setDescription(newDescription);
    }

    public void archive() {
        this.archived = true;
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < MIN_ID;
    }

    private void validateName(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_NAME_LENGTH) {
            throw new IllegalArgumentException("Club name is invalid.");
        }
    }

    private void validateCategory(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_CATEGORY_LENGTH) {
            throw new IllegalArgumentException("Club category is invalid.");
        }
    }

    private void validateDescription(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_DESCRIPTION_LENGTH) {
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

    @Override
    public String toString() {
        return "Club{clubId=" + clubId
                + ", name='" + name + '\''
                + ", category='" + category + '\''
                + ", archived=" + archived
                + ", memberCount=" + memberIds.size() + '}';
    }
}