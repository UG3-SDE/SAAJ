package edu.ukh.connect.service;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.stereotype.Component;

/**
 * Hashes and checks passwords with salted PBKDF2 (NFR-06).
 *
 * <p>A stored hash looks like {@code pbkdf2_sha256$iterations$salt$hash}.
 * The plain password is never stored or logged.
 */
@Component
public class PasswordHasher {
    private static final String ALGORITHM = "PBKDF2WithHmacSHA256";
    private static final String PREFIX = "pbkdf2_sha256";
    private static final String SEPARATOR = "$";
    private static final int ITERATIONS = 600_000;
    private static final int MAX_ACCEPTED_ITERATIONS = 1_000_000;
    private static final int SALT_BYTES = 16;
    private static final int KEY_BITS = 256;
    private static final int HASH_PARTS = 4;

    private final SecureRandom random = new SecureRandom();

    /**
     * Hashes a password with a new random salt.
     *
     * @param password plain password
     * @return text to store in the account's password hash column
     * @throws IllegalArgumentException if the password is null
     */
    public String hash(String password) {
        if (password == null) {
            throw new IllegalArgumentException("Password is required.");
        }

        byte[] salt = new byte[SALT_BYTES];
        random.nextBytes(salt);
        byte[] key = derive(password, salt, ITERATIONS);

        return String.join(SEPARATOR, PREFIX, String.valueOf(ITERATIONS),
                encode(salt), encode(key));
    }

    /**
     * Checks a password against a stored hash.
     *
     * @param password plain password typed by the user
     * @param storedHash value created earlier by {@link #hash(String)}
     * @return true only if the password matches; false for any bad input
     */
    public boolean matches(String password, String storedHash) {
        if (password == null || storedHash == null) {
            return false;
        }

        String[] parts = storedHash.split("\\" + SEPARATOR, -1);

        if (parts.length != HASH_PARTS || !PREFIX.equals(parts[0])) {
            return false;
        }

        try {
            int iterations = Integer.parseInt(parts[1]);

            if (iterations < 1 || iterations > MAX_ACCEPTED_ITERATIONS) {
                return false;
            }

            byte[] salt = Base64.getDecoder().decode(parts[2]);
            byte[] expected = Base64.getDecoder().decode(parts[3]);
            if (salt.length != SALT_BYTES || expected.length != KEY_BITS / Byte.SIZE) {
                return false;
            }
            byte[] actual = derive(password, salt, iterations);

            return MessageDigest.isEqual(expected, actual);
        } catch (IllegalArgumentException malformedHash) {
            return false;
        }
    }

    private static byte[] derive(String password, byte[] salt, int iterations) {
        PBEKeySpec spec = new PBEKeySpec(
                password.toCharArray(), salt, iterations, KEY_BITS);

        try {
            return SecretKeyFactory.getInstance(ALGORITHM)
                    .generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Password hashing is unavailable.", e);
        } finally {
            spec.clearPassword();
        }
    }

    private static String encode(byte[] bytes) {
        return new String(Base64.getEncoder().encode(bytes), StandardCharsets.US_ASCII);
    }
}
