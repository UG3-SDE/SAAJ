package edu.ukh.connect.model;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Verifies credential mapping against the existing PostgreSQL account schema. */
class AccountPersistenceTest extends DatabaseTest {
    @Autowired private UserRepository users;
    @Autowired private JdbcTemplate sql;
    @Autowired private ObjectMapper json;

    @Test
    void profileOnlyStudentKeepsGeneratedIdentity() {
        Long id = createStudent();
        assertNotNull(id);

        User loaded = users.findById(id).orElseThrow();
        assertEquals(id, loaded.getUserId());
        assertFalse(loaded.hasStoredCredentials());
    }

    @Test
    void profileUpdatePreservesStoredCredentialsAndKeepsThemPrivate() {
        Long id = createStudent();
        // Synthetic column values exercise persistence without supplying a password or real hash.
        assertEquals(1, sql.update("""
                update accounts
                set email = 'test-' || user_id || '@example.invalid',
                    password_hash = 'mapping-fixture-' || user_id
                where user_id = ?
                """, id));

        User loaded = users.findById(id).orElseThrow();
        assertTrue(loaded.hasStoredCredentials());
        loaded.setDisplayName("Updated Test Student");
        users.saveAndFlush(loaded);

        assertEquals(Boolean.TRUE, sql.queryForObject("""
                select email = ('test-' || user_id || '@example.invalid')
                    and password_hash = ('mapping-fixture-' || user_id)
                from accounts where user_id = ?
                """, Boolean.class, id));
        User updated = users.findById(id).orElseThrow();
        assertEquals("Updated Test Student", updated.getDisplayName());
        JsonNode profile = json.valueToTree(updated);
        assertFalse(profile.has("email"));
        assertFalse(profile.has("passwordHash"));
    }

    @Test
    void emailLookupUsesTheCaseInsensitiveIdentity() {
        Long id = createStudent();
        String email = "Account-" + id + "@example.invalid";
        storeTestCredentials(id, email);

        assertEquals(id, users.findByEmail("  " + email + "  ").orElseThrow().getUserId());
        assertTrue(users.findByEmail("unknown@example.invalid").isEmpty());

        Long otherId = createStudent();
        assertThrows(DuplicateKeyException.class,
                () -> storeTestCredentials(otherId, User.normalizeEmail(email)));
        assertFalse(users.findById(otherId).orElseThrow().hasStoredCredentials());
    }

    private void storeTestCredentials(Long id, String email) {
        sql.update("""
                update accounts set email = ?, password_hash = 'lookup-fixture-' || user_id
                where user_id = ?
                """, email, id);
    }

    private Long createStudent() {
        return users.saveAndFlush(new Student("Test Student", "Science", 2, List.of(), List.of())).getUserId();
    }
}
