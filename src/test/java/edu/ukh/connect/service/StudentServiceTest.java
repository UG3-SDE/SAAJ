package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Verifies owner-only profile updates and durable validation for US-02. */
class StudentServiceTest extends DatabaseTest {
    @Autowired private StudentService students;
    @Autowired private UserRepository users;

    private Long studentId;

    @BeforeEach
    void createStudentProfile() {
        studentId = users.saveAndFlush(new Student("Test student", "Science", 2,
                List.of("Biology"), List.of("Chess"))).getUserId();
    }

    @Test
    void ownerCanPersistAllEditableProfileFields() {
        students.updateProfile(studentId, studentId, " Updated student ", " Engineering ", 3,
                List.of(" Robotics ", "Math"), List.of(" Music ", "Coding"));

        Student saved = loadStudent();
        assertEquals("Updated student", saved.getDisplayName());
        assertEquals("Engineering", saved.getDepartment());
        assertEquals(3, saved.getYearOfStudy());
        assertEquals(List.of("Robotics", "Math"), saved.getCourses());
        assertEquals(List.of("Music", "Coding"), saved.getInterests());
    }

    @Test
    void anotherStudentAndAnAbsentRequesterCannotChangeTheProfile() {
        Long otherId = users.saveAndFlush(new Student("Other test student", "Arts", 1,
                List.of(), List.of())).getUserId();

        assertThrows(SecurityException.class, () -> students.updateProfile(studentId, otherId,
                "Changed", "Engineering", 3, List.of("Math"), List.of("Music")));
        assertThrows(SecurityException.class, () -> students.updateProfile(studentId, null,
                "Changed", "Engineering", 3, List.of("Math"), List.of("Music")));
        assertOriginalProfile();
    }

    @Test
    void invalidFieldLeavesEveryPersistedFieldUnchanged() {
        assertThrows(IllegalArgumentException.class, () -> students.updateProfile(studentId, studentId,
                "Changed", "Engineering", 3, List.of("Math"), List.of("  ")));

        assertOriginalProfile();
    }

    @Test
    void cannotUpdateAnAccountWithoutAStudentProfile() {
        Long accountId = users.saveAndFlush(new User("Test account")).getUserId();

        assertThrows(NoSuchElementException.class, () -> students.updateProfile(accountId, accountId,
                "Changed", "Engineering", 3, List.of(), List.of()));
        assertEquals("Test account", users.findById(accountId).orElseThrow().getDisplayName());
    }

    private Student loadStudent() {
        return (Student) users.findById(studentId).orElseThrow();
    }

    private void assertOriginalProfile() {
        Student saved = loadStudent();
        assertEquals("Test student", saved.getDisplayName());
        assertEquals("Science", saved.getDepartment());
        assertEquals(2, saved.getYearOfStudy());
        assertEquals(List.of("Biology"), saved.getCourses());
        assertEquals(List.of("Chess"), saved.getInterests());
    }
}
