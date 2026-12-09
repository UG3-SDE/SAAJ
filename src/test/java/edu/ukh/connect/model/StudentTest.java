package edu.ukh.connect.model;

import java.util.ArrayList;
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

    @Test
    void updatesAllProfileFieldsAndCopiesTheLists() {
        Student student = new Student("Demo", "Science", 2, List.of("CSE301"), List.of("Music"));
        List<String> courses = new ArrayList<>(List.of(" CSE307 "));
        List<String> interests = new ArrayList<>(List.of(" Robotics "));

        student.updateProfile(" Example ", " Engineering ", 3, courses, interests);
        courses.clear();
        interests.clear();
        student.getCourses().clear();
        student.getInterests().clear();

        assertEquals("Example", student.getDisplayName());
        assertEquals("Engineering", student.getDepartment());
        assertEquals(3, student.getYearOfStudy());
        assertEquals(List.of("CSE307"), student.getCourses());
        assertEquals(List.of("Robotics"), student.getInterests());
    }

    @Test
    void rejectsInvalidProfileUpdatesWithoutChangingAnyField() {
        Student student = new Student("Demo", "Science", 2, List.of("CSE301"), List.of("Music"));

        assertThrows(IllegalArgumentException.class,
                () -> student.updateProfile("Example", "Engineering", 3, List.of("CSE307"), List.of(" ")));
        assertThrows(IllegalArgumentException.class,
                () -> student.updateProfile(" ", "Engineering", 3, List.of("CSE307"), List.of("Robotics")));

        assertEquals("Demo", student.getDisplayName());
        assertEquals("Science", student.getDepartment());
        assertEquals(2, student.getYearOfStudy());
        assertEquals(List.of("CSE301"), student.getCourses());
        assertEquals(List.of("Music"), student.getInterests());
    }
}
