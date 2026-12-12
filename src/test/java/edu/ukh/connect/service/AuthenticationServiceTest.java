package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Verifies account registration and credential checks against PostgreSQL. */
class AuthenticationServiceTest extends DatabaseTest {
    private static final String PASSWORD = "student-test-passphrase";

    @Autowired private AuthenticationService authentication;
    @Autowired private PasswordHasher hasher;
    @Autowired private UserRepository users;
    @Autowired private AdminService admins;
    @Autowired private JdbcTemplate sql;

    @Test
    void registrationStoresSaltedCredentialsForAnOrdinaryStudent() {
        Student first = register("  First.Student@Example.Invalid  ", PASSWORD);
        Student second = register("second.student@example.invalid", PASSWORD);

        assertFalse(admins.isAdmin(first.getUserId()));
        assertEquals(first.getUserId(), users.findByNormalizedEmail("first.student@example.invalid")
                .orElseThrow().getUserId());
        assertEquals(first.getUserId(), authentication.signIn(" FIRST.student@example.INVALID ",
                PASSWORD).getUserId());
        assertEquals(second.getUserId(),
                authentication.signIn("second.student@example.invalid", PASSWORD).getUserId());

        String firstHash = readHash(first.getUserId());
        String secondHash = readHash(second.getUserId());
        assertTrue(hasher.matches(PASSWORD, firstHash));
        assertFalse(PASSWORD.equals(firstHash));
        assertFalse(firstHash.equals(secondHash));
    }

    @Test
    void caseInsensitiveDuplicateDoesNotReplaceTheExistingAccount() {
        String email = "duplicate.student@example.invalid";
        Student original = register(email, PASSWORD);

        IllegalArgumentException duplicate = assertThrows(IllegalArgumentException.class,
                () -> register("  DUPLICATE.STUDENT@EXAMPLE.INVALID ", "different-test-passphrase"));

        assertEquals("That email is already registered.", duplicate.getMessage());
        assertEquals(original.getUserId(), authentication.signIn(email, PASSWORD).getUserId());
    }

    @Test
    void concurrentRegistrationsForTheSameEmailCreateOneStudent() throws Exception {
        String email = "concurrent.student@example.invalid";
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> registerAfterSignal(email, ready, start));
            var second = executor.submit(() -> registerAfterSignal(
                    "  CONCURRENT.STUDENT@EXAMPLE.INVALID ", ready, start));
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();

            assertTrue(first.get(10, TimeUnit.SECONDS) ^ second.get(10, TimeUnit.SECONDS));
        }

        assertEquals(1, sql.queryForObject("select count(*) from accounts where lower(email) = ?",
                Integer.class, email));
        authentication.signIn(email, PASSWORD);
    }

    @Test
    void invalidRegistrationDoesNotCreateAnAccount() {
        long before = users.count();
        assertThrows(IllegalArgumentException.class, () -> register("invalid", PASSWORD));
        assertThrows(IllegalArgumentException.class,
                () -> register("short.password@example.invalid", "short"));
        assertThrows(IllegalArgumentException.class,
                () -> register("long.password@example.invalid", "x".repeat(129)));
        assertEquals(before, users.count());
    }

    @Test
    void failedSignInsShareOneErrorAndLegacyProfilesCannotSignIn() {
        String email = "known.student@example.invalid";
        register(email, PASSWORD);
        Student legacy = users.saveAndFlush(new Student("Legacy Test Student",
                "Science", 2, List.of(), List.of()));

        assertSignInRejected("unknown.student@example.invalid", PASSWORD);
        assertSignInRejected("invalid-address", PASSWORD);
        assertSignInRejected(legacy.getUserId().toString(), PASSWORD);
        assertSignInRejected(email, "wrong-test-passphrase");
        assertSignInRejected(email, null);
        assertSignInRejected(email, "x".repeat(129));
    }

    private boolean registerAfterSignal(String email, CountDownLatch ready, CountDownLatch start)
            throws InterruptedException {
        ready.countDown();
        assertTrue(start.await(5, TimeUnit.SECONDS));
        try {
            register(email, PASSWORD);
            return true;
        } catch (IllegalArgumentException duplicate) {
            assertEquals("That email is already registered.", duplicate.getMessage());
            return false;
        }
    }

    private Student register(String email, String password) {
        return authentication.register("Test Student", email, password, "Science", 2);
    }

    private String readHash(Long userId) {
        return sql.queryForObject("select password_hash from accounts where user_id = ?", String.class, userId);
    }

    private void assertSignInRejected(String email, String password) {
        SecurityException failure = assertThrows(SecurityException.class,
                () -> authentication.signIn(email, password));
        assertEquals("Invalid email or password.", failure.getMessage());
    }
}
