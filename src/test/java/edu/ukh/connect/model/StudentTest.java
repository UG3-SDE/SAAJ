package edu.ukh.connect.model;

import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Checks the shared identity contract used by Student. */
class StudentTest {

    @Test
    void studentRetainsInheritedIdentityAndValidatedDisplayName() {
        User student = new Student(1L, " Demo ", "Engineering", 3,
                List.of("CSE301"), List.of());

        assertEquals(Long.valueOf(1), student.getUserId());
        assertEquals("Demo", student.getDisplayName());
        student.setDisplayName(" Example ");
        assertThrows(IllegalArgumentException.class, () -> student.setDisplayName(" "));
        assertEquals("Example", student.getDisplayName());
    }

    @Test
    void rejectsMissingAndNonpositiveUserIds() {
        assertThrows(IllegalArgumentException.class, () -> new User(null, "Demo"));
        assertThrows(IllegalArgumentException.class, () -> new User(0L, "Demo"));
    }
}
