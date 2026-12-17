package edu.ukh.connect.service;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Boundary tests for the US-01 password length rule. */
class PasswordRulesTest {
    @ParameterizedTest
    @ValueSource(ints = {8, 128})
    void acceptsLengthsOnTheBoundaries(int length) {
        assertDoesNotThrow(() -> AuthenticationService.requireValidPassword("x".repeat(length)));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 7, 129})
    void rejectsLengthsOutsideTheBoundaries(int length) {
        assertThrows(IllegalArgumentException.class,
                () -> AuthenticationService.requireValidPassword("x".repeat(length)));
    }
}
