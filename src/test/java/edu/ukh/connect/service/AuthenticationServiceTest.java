package edu.ukh.connect.service;

import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies registration and sign-in rules for US-01 without a database.
 * The repository is an in-memory stand-in that keeps saved accounts in a list.
 */
class AuthenticationServiceTest {
    private static final String EMAIL = "sina@example.com";
    private static final String PASSWORD = "Secret123";
    private static final String SIGN_IN_ERROR = "Invalid email or password.";

    private final List<User> saved = new ArrayList<>();
    private boolean failSaveAsDuplicate;
    private PasswordHasher hasher;
    private AuthenticationService service;

    @BeforeEach
    void createService() {
        hasher = new PasswordHasher();
        service = new AuthenticationService(fakeRepository(), hasher);
    }

    private Student registerSina() {
        return service.register("Sina", EMAIL, PASSWORD, "Computer Science", 3);
    }

    /** US-01 AC1: a valid registration creates a student with a stored hash. */
    @Test
    void registrationCreatesAStudentAndStoresOnlyAPasswordHash() {
        Student student = registerSina();

        assertNotNull(student.getUserId());
        assertEquals(1, saved.size());
        assertTrue(student.hasStoredCredentials());
        assertTrue(student.matchesPasswordHash(hash -> !hash.contains(PASSWORD)));
        assertTrue(student.matchesPasswordHash(hash -> hasher.matches(PASSWORD, hash)));
    }

    /** US-01 AC3: there is no role input, so the new account is a student. */
    @Test
    void registrationAlwaysCreatesAStudentAccount() {
        assertTrue(Student.class.isInstance(registerSina()));
    }

    /** US-01 AC1: the password must have at least eight characters. */
    @Test
    void shortOrMissingPasswordsAreRejectedAndNothingIsSaved() {
        assertThrows(IllegalArgumentException.class,
                () -> service.register("Sina", EMAIL, "1234567", "CS", 1));
        assertThrows(IllegalArgumentException.class,
                () -> service.register("Sina", EMAIL, null, "CS", 1));
        assertThrows(IllegalArgumentException.class, () -> service.register(
                "Sina", EMAIL, "a".repeat(AuthenticationService.MAX_PASSWORD_LENGTH + 1), "CS", 1));

        assertTrue(saved.isEmpty());
    }

    /** US-01 AC2: duplicate and invalid emails give clear errors. */
    @Test
    void duplicateAndInvalidEmailsAreRejected() {
        registerSina();

        IllegalArgumentException duplicate = assertThrows(IllegalArgumentException.class,
                () -> service.register("Other", " SINA@Example.COM ", PASSWORD, "CS", 1));
        assertEquals("That email is already registered.", duplicate.getMessage());
        assertThrows(IllegalArgumentException.class,
                () -> service.register("Other", "not-an-email", PASSWORD, "CS", 1));
        assertEquals(1, saved.size());
    }

    @Test
    void duplicateEmailDetectedByTheDatabaseIsReportedTheSameWay() {
        failSaveAsDuplicate = true;

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                this::registerSina);

        assertEquals("That email is already registered.", error.getMessage());
    }

    @Test
    void invalidProfileFieldsStopRegistrationBeforeAnythingIsSaved() {
        assertThrows(IllegalArgumentException.class,
                () -> service.register(" ", EMAIL, PASSWORD, "CS", 1));
        assertThrows(IllegalArgumentException.class,
                () -> service.register("Sina", EMAIL, PASSWORD, " ", 1));
        assertThrows(IllegalArgumentException.class,
                () -> service.register("Sina", EMAIL, PASSWORD, "CS", 0));

        assertTrue(saved.isEmpty());
    }

    @Test
    void registeredStudentCanSignInWithAnyEmailCase() {
        Student student = registerSina();

        User account = service.signIn("  Sina@EXAMPLE.com ", PASSWORD);

        assertEquals(student.getUserId(), account.getUserId());
    }

    /** All sign-in failures use one message so emails cannot be discovered. */
    @Test
    void everySignInFailureGivesTheSameMessage() {
        registerSina();
        saved.add(newAccountWithoutCredentials());

        List<String> messages = new ArrayList<>();
        messages.add(failureMessage(EMAIL, "wrong-password"));
        messages.add(failureMessage("nobody@example.com", PASSWORD));
        messages.add(failureMessage("not-an-email", PASSWORD));
        messages.add(failureMessage(EMAIL, null));
        messages.add(failureMessage(null, PASSWORD));
        messages.add(failureMessage("seed@example.com", PASSWORD));

        for (String message : messages) {
            assertEquals(SIGN_IN_ERROR, message);
        }
    }

    @Test
    void signInDoesNotSucceedWithTheStoredHashInPlaceOfThePassword() {
        Student student = registerSina();
        String[] storedHash = new String[1];
        student.matchesPasswordHash(hash -> {
            storedHash[0] = hash;
            return true;
        });

        assertFalse(storedHash[0].isBlank());
        assertThrows(SecurityException.class, () -> service.signIn(EMAIL, storedHash[0]));
    }

    private String failureMessage(String email, String password) {
        return assertThrows(SecurityException.class,
                () -> service.signIn(email, password)).getMessage();
    }

    private static User newAccountWithoutCredentials() {
        User account = new User("Seed account");
        setField(account, "userId", 99L);
        return account;
    }

    private UserRepository fakeRepository() {
        InvocationHandler handler = (proxy, method, args) -> {
            switch (method.getName()) {
                case "findByEmail":
                    return InvocationHandler.invokeDefault(proxy, method, args);
                case "findByNormalizedEmail":
                    return findSavedByEmail((String) args[0]);
                case "saveAndFlush":
                    return save((User) args[0]);
                default:
                    throw new UnsupportedOperationException(method.getName());
            }
        };

        return (UserRepository) Proxy.newProxyInstance(
                UserRepository.class.getClassLoader(),
                new Class<?>[] {UserRepository.class}, handler);
    }

    private Optional<User> findSavedByEmail(String email) {
        return saved.stream().filter(user -> email.equals(readField(user, "email"))).findFirst();
    }

    private User save(User user) {
        if (failSaveAsDuplicate) {
            throw new DataIntegrityViolationException("accounts_email");
        }

        setField(user, "userId", saved.size() + 1L);
        saved.add(user);
        return user;
    }

    private static Object readField(User user, String name) {
        try {
            Field field = User.class.getDeclaredField(name);
            field.setAccessible(true);
            return field.get(user);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void setField(User user, String name, Object value) {
        try {
            Field field = User.class.getDeclaredField(name);
            field.setAccessible(true);
            field.set(user, value);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }
}
