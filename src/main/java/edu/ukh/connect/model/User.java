package edu.ukh.connect.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Inheritance;
import jakarta.persistence.InheritanceType;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Locale;
import org.hibernate.annotations.DynamicUpdate;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * Represents a general user of the UKH Connect platform.
 *
 * Stores common information shared by all user types.
 */
@Entity
@DynamicUpdate
@Table(name = "accounts")
@Inheritance(strategy = InheritanceType.JOINED)
public class User {
    private static final int MAX_EMAIL_LENGTH = 254;
    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*"
                    + "@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?");

    protected User() {
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long userId;
    private String displayName;
    @JsonIgnore
    @Column(name = "email")
    private String email;
    @JsonIgnore
    @Column(name = "password_hash")
    private String passwordHash;
    @JsonIgnore
    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    /** Returns whether this account has proven control of its current email. */
    @JsonIgnore
    public boolean isEmailVerified() {
        return emailVerifiedAt != null;
    }

    /** Records the completion of an email verification challenge. */
    public void markEmailVerified() {
        emailVerifiedAt = Instant.now();
    }

    @Column(name = "credential_version", insertable = false, updatable = false)
    private long credentialVersion;

    /**
     * Creates a user with a unique ID and display name.
     *
     * @param userId unique user identifier
     * @param displayName user's displayed name
     */
    User(Long userId, String displayName) {

        this(displayName);
        if (userId == null || userId <= 0) {
            throw new IllegalArgumentException(
                "User ID must be positive."
            );
        }

        this.userId = userId;
    }

    /** Creates an account with a database-generated identity. */
    public User(String displayName) {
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

    /** Returns the current credential version for session validation. */
    @JsonIgnore
    public long getCredentialVersion() {
        return credentialVersion;
    }

    /** Indicates whether the account has both credential fields stored. */
    public boolean hasStoredCredentials() {
        return email != null && passwordHash != null;
    }

    /**
     * Stores the sign-in email and the hashed password together. The
     * database requires both or neither, so they are always set as a pair.
     *
     * @param email sign-in email; stored trimmed and lower case
     * @param passwordHash hashed password, never the plain text
     * @throws IllegalArgumentException if the email is invalid or the hash is blank
     */
    public void setCredentials(String email, String passwordHash) {
        String normalizedEmail = normalizeEmail(email);

        if (passwordHash == null || passwordHash.isBlank()) {
            throw new IllegalArgumentException("Password hash is required.");
        }

        if (!normalizedEmail.equals(this.email)) {
            emailVerifiedAt = null;
        }
        this.email = normalizedEmail;
        this.passwordHash = passwordHash;
    }

    /**
     * Runs a check against the stored password hash without exposing it.
     *
     * @param check test that receives the stored hash
     * @return false when no credentials are stored, otherwise the check result
     */
    public boolean matchesPasswordHash(Predicate<String> check) {
        return passwordHash != null && check.test(passwordHash);
    }

    /**
     * Trims and lowercases an account email for identity lookup.
     *
     * @throws IllegalArgumentException if the email is missing or malformed
     */
    public static String normalizeEmail(String email) {
        if (email == null) {
            throw new IllegalArgumentException("Email is required.");
        }
        String normalized = email.strip().toLowerCase(Locale.ROOT);
        if (normalized.length() > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("Enter a valid email address.");
        }
        return normalized;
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

