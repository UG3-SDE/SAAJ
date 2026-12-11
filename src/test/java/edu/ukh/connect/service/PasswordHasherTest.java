package edu.ukh.connect.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Verifies that passwords are salted, hashed and checked safely (NFR-06). */
class PasswordHasherTest {
    private static final String PASSWORD = "correct horse battery";

    private final PasswordHasher hasher = new PasswordHasher();

    @Test
    void hashedPasswordMatchesOnlyTheOriginalPassword() {
        String stored = hasher.hash(PASSWORD);

        assertTrue(hasher.matches(PASSWORD, stored));
        assertFalse(hasher.matches("wrong password", stored));
        assertFalse(hasher.matches("", stored));
    }

    @Test
    void storedHashNeverContainsThePlainPassword() {
        assertFalse(hasher.hash(PASSWORD).contains(PASSWORD));
    }

    @Test
    void samePasswordGetsADifferentSaltEachTime() {
        assertNotEquals(hasher.hash(PASSWORD), hasher.hash(PASSWORD));
    }

    @Test
    void malformedOrMissingHashesNeverMatch() {
        assertFalse(hasher.matches(PASSWORD, null));
        assertFalse(hasher.matches(null, hasher.hash(PASSWORD)));
        assertFalse(hasher.matches(PASSWORD, ""));
        assertFalse(hasher.matches(PASSWORD, PASSWORD));
        assertFalse(hasher.matches(PASSWORD, "pbkdf2_sha256$x$AAAA$AAAA"));
        assertFalse(hasher.matches(PASSWORD, "pbkdf2_sha256$999999999$AAAA$AAAA"));
        assertFalse(hasher.matches(PASSWORD, "pbkdf2_sha256$1$!!!$!!!"));
        assertFalse(hasher.matches(PASSWORD, "other$1$AAAA$AAAA"));
    }

    @Test
    void nullPasswordCannotBeHashed() {
        assertThrows(IllegalArgumentException.class, () -> hasher.hash(null));
    }
}
