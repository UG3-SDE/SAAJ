package edu.ukh.connect.api;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Checks the sign-in and registration rate limiter (NFR-06): an address may
 * try an action only a fixed number of times per window.
 */
class AuthenticationLimitsTest {
    private static final String ACTION = "login";
    private static final String ADDRESS = "10.0.0.1";
    /** Matches {@code AuthenticationLimits.MAX_CLIENTS}. */
    private static final int MAX_TRACKED_CLIENTS = 10_000;

    private AuthenticationLimits limits;

    @BeforeEach
    void setUp() {
        limits = new AuthenticationLimits();
    }

    /** 1 is the lowest limit, 5 is the recovery limit and 12 is the login limit. */
    @ParameterizedTest
    @ValueSource(ints = {1, 5, 12})
    void allowsExactlyTheLimitAndThenBlocks(int limit) {
        for (int attempt = 1; attempt <= limit; attempt++) {
            assertTrue(limits.allow(ACTION, ADDRESS, limit), "attempt " + attempt);
        }

        assertFalse(limits.allow(ACTION, ADDRESS, limit));
        assertFalse(limits.allow(ACTION, ADDRESS, limit));
    }

    @Test
    void countsEachActionAndEachAddressSeparately() {
        assertTrue(limits.allow(ACTION, ADDRESS, 1));
        assertFalse(limits.allow(ACTION, ADDRESS, 1));

        assertTrue(limits.allow("registration", ADDRESS, 1));
        assertTrue(limits.allow(ACTION, "10.0.0.2", 1));
    }

    @Test
    void refusesNewClientsWhenTheTableIsFullButKeepsServingKnownOnes() {
        for (int client = 0; client < MAX_TRACKED_CLIENTS; client++) {
            assertTrue(limits.allow(ACTION, "client-" + client, 5));
        }

        assertFalse(limits.allow(ACTION, "one-client-too-many", 5));
        assertTrue(limits.allow(ACTION, "client-0", 5));
    }
}
