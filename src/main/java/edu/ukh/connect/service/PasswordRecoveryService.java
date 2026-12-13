package edu.ukh.connect.service;

import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.PasswordRecoveryRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Issues expiring password-reset links and consumes them as part of changing the password. */
@Service
public class PasswordRecoveryService {
    private static final int TOKEN_BYTES = 32;
    private static final int TOKEN_LIFETIME_MINUTES = 20;
    private static final int REQUEST_COOLDOWN_SECONDS = 60;
    private static final Pattern TOKEN_FORMAT = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final PasswordRecoveryRepository recovery;
    private final PasswordHasher hasher;
    private final ApplicationEventPublisher events;

    /** Creates the recovery service with the same password hasher used for sign-in. */
    public PasswordRecoveryService(PasswordRecoveryRepository recovery, PasswordHasher hasher,
            ApplicationEventPublisher events) {
        this.recovery = recovery;
        this.hasher = hasher;
        this.events = events;
    }

    /** Issues a token for an eligible account without exposing whether the address exists. */
    @Transactional
    public void requestReset(String email) {
        byte[] randomBytes = new byte[TOKEN_BYTES];
        RANDOM.nextBytes(randomBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        recovery.issue(normalizeEmail(email), digest(token), TOKEN_LIFETIME_MINUTES, REQUEST_COOLDOWN_SECONDS)
                .ifPresent(recipient -> events.publishEvent(new ResetRequested(recipient, token)));
    }

    /** Changes the password or rejects an invalid, expired, or already used reset link. */
    @Transactional
    public void resetPassword(String token, String newPassword) {
        if (!isResetToken(token)) {
            throw new IllegalArgumentException("Reset link is invalid or expired.");
        }
        AuthenticationService.requireValidPassword(newPassword);
        Long accountId = recovery.consume(digest(token))
                .orElseThrow(() -> new IllegalArgumentException("Reset link is invalid or expired."));
        recovery.replacePassword(accountId, hasher.hash(newPassword));
    }

    /** Checks the shape of a submitted reset token without looking up the account. */
    public static boolean isResetToken(String token) {
        return token != null && TOKEN_FORMAT.matcher(token).matches();
    }

    private static String normalizeEmail(String email) {
        try {
            return User.normalizeEmail(email);
        } catch (IllegalArgumentException invalidEmail) {
            return null;
        }
    }

    private static String digest(String token) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(bytes);
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException("Reset-token hashing is unavailable.", unavailable);
        }
    }

    /** Carries the reset address and token in memory for delivery after the database transaction commits. */
    public record ResetRequested(String recipient, String token) {
        @Override
        public String toString() {
            return "ResetRequested";
        }
    }
}
