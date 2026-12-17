package edu.ukh.connect.service;

import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.Optional;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registers students and checks sign-in details for US-01.
 *
 * <p>Registration has no role input, so every new account is a student
 * (US-01 AC3). Administrator and club leader rights are granted only
 * through {@link AdminService}. Sessions are the web layer's job.
 */
@Service
public class AuthenticationService {
    /** Shortest password accepted at registration (US-01 AC1). */
    public static final int MIN_PASSWORD_LENGTH = 8;
    /** Longest password accepted, so huge inputs cannot slow hashing down. */
    public static final int MAX_PASSWORD_LENGTH = 128;

    private static final String SIGN_IN_FAILED = "Invalid email or password.";
    private static final String DUPLICATE_EMAIL = "That email is already registered.";
    private static final String EMAIL_INDEX = "accounts_email";
    private static final String UNUSED_PASSWORD = "not-a-real-password";

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final String unusedHash;

    /** Creates the service with the account repository and password hasher. */
    public AuthenticationService(UserRepository users, PasswordHasher hasher) {
        this.users = users;
        this.hasher = hasher;
        this.unusedHash = hasher.hash(UNUSED_PASSWORD);
    }

    /**
     * Creates a student account and stores the hashed password.
     *
     * <p>The schema requires a department and study year for every student,
     * so they are collected here with the email and password.
     *
     * @return the new student, saved with a generated ID
     * @throws IllegalArgumentException if the email is invalid or already
     *         registered, the password is too short or long, or a profile
     *         field is invalid; no account is created in these cases
     */
    @Transactional
    Student register(String displayName, String email, String password,
            String department, Integer yearOfStudy) {
        requireValidPassword(password);
        String normalizedEmail = User.normalizeEmail(email);

        if (users.findByNormalizedEmail(normalizedEmail).isPresent()) {
            throw new IllegalArgumentException(DUPLICATE_EMAIL);
        }
        Student student = new Student(displayName, department, yearOfStudy,
                List.of(), List.of());
        student.setCredentials(normalizedEmail, hasher.hash(password));
        student.markEmailVerified();

        try {
            return users.saveAndFlush(student);
        } catch (DataIntegrityViolationException failure) {
            // The unique index also catches competing signups after the initial lookup.
            if (failure.getCause() instanceof ConstraintViolationException violation
                    && EMAIL_INDEX.equals(violation.getConstraintName())) {
                throw new IllegalArgumentException(DUPLICATE_EMAIL);
            }
            throw failure;
        }
    }

    /**
     * Checks an email and password and returns the matching account.
     *
     * <p>An unknown email, a wrong password and an account without a stored
     * password all give the same error, so the message never reveals which
     * emails are registered.
     *
     * @throws SecurityException if the email or password is wrong
     */
    @Transactional(readOnly = true)
    public User signIn(String email, String password) {
        User user = checkCredentials(email, password);
        if (!user.isEmailVerified()) {
            throw new VerificationRequired();
        }
        return user;
    }

    /** Raised only after the password was checked, so email lookups remain private. */
    public static final class VerificationRequired extends SecurityException {
        private VerificationRequired() {
            super("Verify your UKH email before signing in.");
        }
    }

    /** Called only while consuming a verified email proof in the same transaction. */
    void activate(String email, String password) {
        User user;
        try {
            user = checkCredentials(email, password);
        } catch (SecurityException incorrect) {
            throw new IllegalArgumentException("Enter the current password for this account.");
        }
        if (users.activate(user.getUserId(), email, user.getCredentialVersion()) != 1) {
            throw new IllegalArgumentException("This account has changed. Please sign in again.");
        }
    }

    private User checkCredentials(String email, String password) {
        if (password == null || password.length() > MAX_PASSWORD_LENGTH) {
            throw new SecurityException(SIGN_IN_FAILED);
        }

        Optional<User> account = findAccount(email).filter(User::hasStoredCredentials);
        if (account.isEmpty()) {
            hasher.matches(password, unusedHash);
            throw new SecurityException(SIGN_IN_FAILED);
        }

        User user = account.orElseThrow();
        if (!user.matchesPasswordHash(hash -> hasher.matches(password, hash))) {
            throw new SecurityException(SIGN_IN_FAILED);
        }
        return user;
    }

    private Optional<User> findAccount(String email) {
        String normalizedEmail;
        try {
            normalizedEmail = User.normalizeEmail(email);
        } catch (IllegalArgumentException invalidEmail) {
            return Optional.empty();
        }
        return users.findByNormalizedEmail(normalizedEmail);
    }

    static void requireValidPassword(String password) {
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("Password must be at least "
                    + MIN_PASSWORD_LENGTH + " characters.");
        }

        if (password.length() > MAX_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("Password must be at most "
                    + MAX_PASSWORD_LENGTH + " characters.");
        }
    }
}
