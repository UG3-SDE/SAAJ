package edu.ukh.connect.model;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Tests validation and normalization before an account lookup. */
class AccountEmailTest {
    @Test
    void normalizesCaseAndSurroundingWhitespace() {
        assertEquals("student+club@example.invalid", User.normalizeEmail("  Student+Club@Example.INVALID  "));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "student", "a..b@example.invalid", "student@-example.invalid",
            "student@localhost", "student @example.invalid"})
    void rejectsInvalidEmail(String email) {
        assertThrows(IllegalArgumentException.class, () -> User.normalizeEmail(email));
    }

    @Test
    void rejectsEmailLongerThanTheAccountLimit() {
        String email = "student@" + ("example.".repeat(31)) + "invalid";
        assertThrows(IllegalArgumentException.class, () -> User.normalizeEmail(email));
    }
}
