package edu.ukh.connect.model;

import java.util.List;

/** Student profile fields visible to signed-in students under US-02. */
public record PublicStudentProfile(String displayName, String department, Integer yearOfStudy,
        List<String> courses, List<String> interests) {

    /** Copies the lists so the returned profile cannot be modified. */
    public PublicStudentProfile {
        courses = List.copyOf(courses);
        interests = List.copyOf(interests);
    }
}
