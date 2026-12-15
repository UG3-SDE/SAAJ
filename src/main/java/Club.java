import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/*
  Represents a university campus club in UKH Connect.
  Related requirements: US-03, US-04, US-05, US-13.
 */
public class Club {

    public static final int MIN_ID = 1;
    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_DESCRIPTION_LENGTH = 500;

    private final int clubId;
    private String name;
    private String category;
    private String description;
    private boolean isArchived;
    private final Set<Integer> leaderIds;
    private final Set<Integer> memberIds;

    // Creates a new active university club.
     public Club(int clubId, String name, String category, String description) {
        if (clubId < MIN_ID) {
            throw new IllegalArgumentException("Club ID must be positive.");
        }
        validateName(name);
        validateCategory(category);
        validateDescription(description);

        this.clubId = clubId;
        this.name = name.trim();
        this.category = category.trim();
        this.description = description.trim();
        this.isArchived = false;
        this.leaderIds = new HashSet<>();
        this.memberIds = new HashSet<>();
    }

    // Returns the unique club ID.
    public int getClubId() {
        return clubId;
    }

    // Returns the club name.
    public String getName() {
        return name;
    }

    // Returns the club category (Movie, Engineering, Sports, Medical).
    public String getCategory() {
        return category;
    }

    // Returns the club description.
    public String getDescription() {
        return description;
    }

    // Returns true if the club has been archived by an administrator.
    public boolean isArchived() {
        return isArchived;
    }

    // Returns the current number of club members.
    public int getMemberCount() {
        return memberIds.size();
    }

    // Returns an unmodifiable set of assigned leader student IDs.
    public Set<Integer> getLeaderIds() {
        return Collections.unmodifiableSet(leaderIds);
    }

    // Checks whether the given student is an assigned leader of this club.
    public boolean isLeader(int studentId) {
        return leaderIds.contains(studentId);
    }

    // Assigns a student as a leader of an active club (US-13 AC1).
    public void assignLeader(int studentId) {
        if (isArchived || studentId < MIN_ID) {
            throw new IllegalStateException("Cannot assign a leader to an archived club or invalid ID.");
        }
        memberIds.add(studentId);
        leaderIds.add(studentId);
    }

    //Removes a student's leadership assignment for this club (US-13 AC1).
    public void removeLeader(int studentId) {
        leaderIds.remove(studentId);
    }

    // Checks whether the given student is currently a member of this club.
    public boolean isMember(int studentId) {
        return memberIds.contains(studentId);
    }

    /*
      Adds a student to an active club (US-04 AC1, AC3).
      Rejects invalid IDs, archived clubs, and duplicate memberships.
     */
    public boolean addMember(int studentId) {
        if (isArchived || studentId < MIN_ID) {
            return false;
        }
        return memberIds.add(studentId);
    }

    /*
      Removes an ordinary member from the club (US-04 AC2, AC4).
      Blocks assigned leaders from leaving until leadership is removed.
     */
    public boolean removeMember(int studentId) {
        if (isLeader(studentId)) {
            throw new IllegalStateException("Assigned club leaders cannot leave before reassignment.");
        }
        return memberIds.remove(studentId);
    }

    // Updates the club's name and description when requested by an assigned leader (US-05 AC1, AC2).
    public void updateDetails(int requesterId, String newName, String newDescription) {
        if (!isLeader(requesterId)) {
            throw new SecurityException("Only an assigned leader can edit this club.");
        }
        validateName(newName);
        validateDescription(newDescription);
        this.name = newName.trim();
        this.description = newDescription.trim();
    }
    
    // Archives the club so it is excluded from active discovery and joins (US-03 AC2, US-13 AC1).
    public void archive() {
        this.isArchived = true;
    }

    // Validates that the club name is non-empty and within length limits.
    private void validateName(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_NAME_LENGTH) {
            throw new IllegalArgumentException("Club name is invalid.");
        }
    }

    // Validates that the club category is not empty. 
    private void validateCategory(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Club category cannot be empty.");
        }
    }

     // Validates that the club description is non-null and within length limits.
    private void validateDescription(String value) {
        if (value == null || value.trim().length() > MAX_DESCRIPTION_LENGTH) {
            throw new IllegalArgumentException("Club description is invalid.");
        }
    }
}