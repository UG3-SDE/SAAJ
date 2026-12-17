package edu.ukh.connect.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Checks password hashing for US-01 without a database. */
class PasswordHasherTest {
    private static final String PASSWORD = "student-test-passphrase";

    private final PasswordHasher hasher = new PasswordHasher();

    @Test
    void matchesOnlyTheOriginalPassword() {
        String stored = hasher.hash(PASSWORD);

        assertTrue(hasher.matches(PASSWORD, stored));
        assertFalse(hasher.matches("wrong-test-passphrase", stored));
    }

    @Test
    void hashingTwiceGivesDifferentSaltedValues() {
        assertNotEquals(hasher.hash(PASSWORD), hasher.hash(PASSWORD));
    }

    @Test
    void hashRejectsNullPassword() {
        assertThrows(IllegalArgumentException.class, () -> hasher.hash(null));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "",
        "plain-text",
        "pbkdf2_sha256$600000$onlythreeparts",
        "md5$600000$c2FsdA==$aGFzaA==",
        "pbkdf2_sha256$abc$c2FsdA==$aGFzaA==",
        "pbkdf2_sha256$0$c2FsdA==$aGFzaA==",
        "pbkdf2_sha256$1000001$c2FsdA==$aGFzaA==",
        "pbkdf2_sha256$600000$not base64$aGFzaA=="
    })
    void malformedStoredHashNeverMatches(String stored) {
        assertFalse(hasher.matches(PASSWORD, stored));
    }
}
