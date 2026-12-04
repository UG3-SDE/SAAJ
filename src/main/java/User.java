import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Represents a registered account on UKH Connect (US-01, US-02).
 *
 * <p>Holds the data every account shares: identifier, private email,
 * password hash, display name and role. Student-specific profile data
 * lives in {@link Student}.
 *
 * <p>Privacy (NFR-07): the email is only readable through
 * {@link #getEmail()} for the owner's own account screens. It is never
 * part of {@link #toString()} and never part of a public profile.
 *
 * <p>Security (NFR-06): this class only enforces data rules. Services
 * must check that the requester is allowed to edit an account.
 */
public class User {

    public static final long MIN_ID = 1L;
    public static final int MAX_EMAIL_LENGTH = 254;
    public static final int MAX_DISPLAY_NAME_LENGTH = 50;
    public static final int MIN_PASSWORD_LENGTH = 8;

    private static final Pattern EMAIL_PATTERN =
        Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    /** Roles a user can hold. Club leadership itself is stored per club. */
    public enum Role {
        STUDENT,
        CLUB_LEADER,
        ADMIN
    }

    private final Long userId;
    private final String email;
    private String passwordHash;
    private String displayName;
    private Role role;

    /**
     * Creates a new account. Every new account starts as a STUDENT,
     * because sign-up requests must never choose a role (US-01 AC3).
     *
     * @param userId unique positive identifier
     * @param email unique sign-in email; stored trimmed and lower case
     * @param passwordHash already hashed password, never the plain text
     * @param displayName name shown to other students
     * @throws IllegalArgumentException if any value is missing or invalid
     */
    public User(
            Long userId,
            String email,
            String passwordHash,
            String displayName) {

        if (isInvalidId(userId)) {
            throw new IllegalArgumentException(
                "User ID must be a positive number.");
        }

        this.userId = userId;
        this.email = validateEmail(email);
        this.passwordHash = validatePasswordHash(passwordHash);
        this.displayName = validateDisplayName(displayName);
        this.role = Role.STUDENT;
    }

    /**
     * Returns the unique user identifier.
     *
     * @return user ID
     */
    public Long getUserId() {
        return userId;
    }

    /**
     * Returns the private sign-in email. Never show this on public
     * profiles, club pages or study group cards.
     *
     * @return email address in lower case
     */
    public String getEmail() {
        return email;
    }

    /**
     * Returns the stored password hash for the sign-in check.
     *
     * @return password hash
     */
    public String getPasswordHash() {
        return passwordHash;
    }

    /**
     * Returns the name shown to other students.
     *
     * @return display name
     */
    public String getDisplayName() {
        return displayName;
    }

    /**
     * Returns the account role.
     *
     * @return current role
     */
    public Role getRole() {
        return role;
    }

    /**
     * Checks whether this account has the given role.
     *
     * @param expectedRole role to compare with
     * @return true if the roles match
     */
    public boolean hasRole(Role expectedRole) {
        return role == expectedRole;
    }

    /**
     * Checks whether the given ID belongs to this account. Services use
     * this to reject edits of another user's profile (US-02 AC3).
     *
     * @param requesterId ID of the user making the request
     * @return true only when the IDs match
     */
    public boolean isSameUser(Long requesterId) {
        return userId.equals(requesterId);
    }

    /**
     * Updates the display name. The old name is kept if the new one is
     * invalid.
     *
     * @param displayName new display name
     * @throws IllegalArgumentException if the name is empty or too long
     */
    public void setDisplayName(String displayName) {
        this.displayName = validateDisplayName(displayName);
    }

    /**
     * Replaces the password hash after a password change or reset.
     *
     * @param passwordHash new hashed password
     * @throws IllegalArgumentException if the hash is empty
     */
    public void setPasswordHash(String passwordHash) {
        this.passwordHash = validatePasswordHash(passwordHash);
    }

    /**
     * Changes the account role. Only the administrator service may call
     * this, and it must check administrator permission first.
     *
     * @param newRole role to assign
     * @throws IllegalArgumentException if the role is null
     */
    public void setRole(Role newRole) {
        if (newRole == null) {
            throw new IllegalArgumentException("Role is required.");
        }

        this.role = newRole;
    }

    /**
     * Checks a plain password against the registration rule. Services
     * call this before hashing and creating the account (US-01 AC1).
     *
     * @param plainPassword password typed by the user
     * @return true if it is long enough
     */
    public static boolean isValidPassword(String plainPassword) {
        return plainPassword != null
            && plainPassword.length() >= MIN_PASSWORD_LENGTH;
    }

    /**
     * Validates a display name and returns the trimmed value.
     *
     * @param displayName value to check
     * @return trimmed display name
     * @throws IllegalArgumentException if empty or too long
     */
    protected static String validateDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank()) {
            throw new IllegalArgumentException(
                "Display name cannot be empty.");
        }

        String trimmed = displayName.trim();

        if (trimmed.length() > MAX_DISPLAY_NAME_LENGTH) {
            throw new IllegalArgumentException(
                "Display name cannot be longer than "
                + MAX_DISPLAY_NAME_LENGTH + " characters.");
        }

        return trimmed;
    }

    private static String validateEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email cannot be empty.");
        }

        String normalized = email.trim().toLowerCase(Locale.ROOT);

        if (normalized.length() > MAX_EMAIL_LENGTH
                || !EMAIL_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("Email is not valid.");
        }

        return normalized;
    }

    private static String validatePasswordHash(String passwordHash) {
        if (passwordHash == null || passwordHash.isBlank()) {
            throw new IllegalArgumentException(
                "Password hash cannot be empty.");
        }

        return passwordHash;
    }

    private static boolean isInvalidId(Long id) {
        return id == null || id < MIN_ID;
    }

    /**
     * Two users are equal when they have the same user ID.
     */
    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }

        if (other == null || getClass() != other.getClass()) {
            return false;
        }

        return userId.equals(((User) other).userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId);
    }

    /**
     * Describes the user without the email or password hash.
     */
    @Override
    public String toString() {
        return getClass().getSimpleName()
            + "{userId=" + userId
            + ", displayName=" + displayName
            + ", role=" + role + "}";
    }
}
