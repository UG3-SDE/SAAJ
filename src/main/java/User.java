
/**
 * Represents a general user of the UKH Connect platform.
 *
 * Stores common information shared by all user types.
 */
public class User {

    private final String userId;
    private String displayName;

    /**
     * Creates a user with a unique ID and display name.
     *
     * @param userId unique user identifier
     * @param displayName user's displayed name
     */
    public User(String userId, String displayName) {

        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException(
                "User ID cannot be empty."
            );
        }

        this.userId = userId.trim();
        setDisplayName(displayName);
    }

    /**
     * Returns the user's ID.
     *
     * @return user ID
     */
    public String getUserId() {
        return userId;
    }

    /**
     * Returns the user's display name.
     *
     * @return display name
     */
    public String getDisplayName() {
        return displayName;
    }

    /**
     * Updates the user's display name.
     *
     * @param displayName new display name
     */
    public void setDisplayName(String displayName) {

        if (displayName == null || displayName.isBlank()) {
            throw new IllegalArgumentException(
                "Display name cannot be empty."
            );
        }
    }  
}
