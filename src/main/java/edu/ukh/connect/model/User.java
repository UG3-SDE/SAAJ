package edu.ukh.connect.model;

/**
 * Represents a general user of the UKH Connect platform.
 *
 * Stores common information shared by all user types.
 */
public class User {

    private final Long userId;
    private String displayName;

    /**
     * Creates a user with a unique ID and display name.
     *
     * @param userId unique user identifier
     * @param displayName user's displayed name
     */
    public User(Long userId, String displayName) {

        if (userId == null || userId <= 0) {
            throw new IllegalArgumentException(
                "User ID must be positive."
            );
        }

        this.userId = userId;
        setDisplayName(displayName);
    }

    /**
     * Returns the user's ID.
     *
     * @return user ID
     */
    public Long getUserId() {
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
        this.displayName = displayName.trim();
    }
}
