package edu.ukh.connect.model;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.PropertyAccessor;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Checks the student profile rules from US-02: a student can manage the
 * profile fields and the email address is never part of the profile.
 */
class StudentProfileTest {

    private static final Long USER_ID = 1L;
    private static final int STUDY_YEAR = 3;

    private Student createStudent() {
        return new Student(USER_ID, "Sina", "Computer Science", STUDY_YEAR,
                List.of("CSE301"), List.of("Gaming"));
    }

    /** US-02 AC1: every profile field can be updated. */
    @Test
    void studentCanUpdateEveryProfileField() {
        Student student = createStudent();

        student.setDisplayName(" Sina A ");
        student.setDepartment(" Engineering ");
        student.setYearOfStudy(4);
        student.setCourses(List.of(" CSE204 ", "CSE307"));
        student.setInterests(List.of("Music"));

        assertEquals("Sina A", student.getDisplayName());
        assertEquals("Engineering", student.getDepartment());
        assertEquals(Integer.valueOf(4), student.getYearOfStudy());
        assertEquals(List.of("CSE204", "CSE307"), student.getCourses());
        assertEquals(List.of("Music"), student.getInterests());
    }

    /** US-02 AC2: serialization excludes account credentials even with field visibility enabled. */
    @Test
    void studentProfileDoesNotSerializeCredentials() {
        ObjectMapper mapper = new ObjectMapper()
                .setVisibility(PropertyAccessor.FIELD, JsonAutoDetect.Visibility.ANY);
        JsonNode profile = mapper.valueToTree(createStudent());

        assertEquals("Sina", profile.path("displayName").asText());
        assertFalse(profile.has("email"));
        assertFalse(profile.has("passwordHash"));
    }

    /** US-02 AC1: an invalid update is rejected and the old value stays. */
    @Test
    void invalidProfileUpdatesAreRejectedAndKeepTheOldValues() {
        Student student = createStudent();

        assertThrows(IllegalArgumentException.class,
                () -> student.setDepartment(" "));
        assertThrows(IllegalArgumentException.class,
                () -> student.setYearOfStudy(0));
        assertThrows(IllegalArgumentException.class,
                () -> student.setYearOfStudy(null));
        assertThrows(IllegalArgumentException.class,
                () -> student.setCourses(List.of("CSE204", " ")));
        assertThrows(IllegalArgumentException.class,
                () -> student.setInterests(null));

        assertEquals("Computer Science", student.getDepartment());
        assertEquals(Integer.valueOf(STUDY_YEAR), student.getYearOfStudy());
        assertEquals(List.of("CSE301"), student.getCourses());
        assertEquals(List.of("Gaming"), student.getInterests());
    }

    /** Changing a list from outside must not change the saved profile. */
    @Test
    void changingReturnedOrSuppliedListsDoesNotChangeTheProfile() {
        List<String> courses = new ArrayList<>(List.of("CSE301"));
        Student student = new Student(USER_ID, "Sina", "Computer Science",
                STUDY_YEAR, courses, List.of());

        courses.add("CSE999");
        student.getCourses().add("CSE888");

        assertEquals(List.of("CSE301"), student.getCourses());
    }
}
