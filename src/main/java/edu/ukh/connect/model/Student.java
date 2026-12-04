package edu.ukh.connect.model;

import java.util.ArrayList;
import java.util.List;

/**
 * Represents a student registered on UKH Connect.
 *
 * Extends User and stores student-specific profile information.
 */
public class Student extends User {

    private String department;
    private Integer yearOfStudy;
    private List<String> courses;
    private List<String> interests;

    /**
     * Creates a student with their profile information.
     *
     * @param userId unique user identifier
     * @param displayName student's display name
     * @param department student's department
     * @param yearOfStudy student's current study year
     * @param courses student's courses
     * @param interests student's interest tags
     */
    public Student(
            Long userId,
            String displayName,
            String department,
            Integer yearOfStudy,
            List<String> courses,
            List<String> interests) {

        super(userId, displayName);

        setDepartment(department);
        setYearOfStudy(yearOfStudy);
        setCourses(courses);
        setInterests(interests);
    }

    /**
     * Returns the student's department.
     *
     * @return department
     */
    public String getDepartment() {
        return department;
    }

    /**
     * Returns the student's study year.
     *
     * @return year of study
     */
    public Integer getYearOfStudy() {
        return yearOfStudy;
    }

    /**
     * Returns the student's courses.
     *
     * @return a copy of the courses list
     */
    public List<String> getCourses() {
        return new ArrayList<>(courses);
    }

    /**
     * Returns the student's interests.
     *
     * @return a copy of the interests list
     */
    public List<String> getInterests() {
        return new ArrayList<>(interests);
    }

    /**
     * Updates the student's department.
     *
     * @param department new department
     */
    public void setDepartment(String department) {

        if (department == null || department.isBlank()) {
            throw new IllegalArgumentException(
                "Department cannot be empty."
            );
        }

        this.department = department.trim();
    }

    /**
     * Updates the student's year of study.
     *
     * @param yearOfStudy new study year
     */
    public void setYearOfStudy(Integer yearOfStudy) {

        if (yearOfStudy == null || yearOfStudy <= 0) {
            throw new IllegalArgumentException(
                "Year of study must be a positive number."
            );
        }

        this.yearOfStudy = yearOfStudy;
    }

    /**
     * Updates the student's courses.
     *
     * @param courses new course list
     */
    public void setCourses(List<String> courses) {

        this.courses = validateList(courses, "Courses");
    }

    /**
     * Updates the student's interests.
     *
     * @param interests new interest list
     */
    public void setInterests(List<String> interests) {

        this.interests = validateList(interests, "Interests");
    }

    /**
     * Validates and copies a list of profile values.
     *
     * @param values list to validate
     * @param fieldName name of the field
     * @return validated list
     */
    private List<String> validateList(
            List<String> values,
            String fieldName) {

        if (values == null) {
            throw new IllegalArgumentException(
                fieldName + " cannot be null."
            );
        }

        List<String> validatedValues = new ArrayList<>();

        for (String value : values) {

            if (value == null || value.isBlank()) {
                throw new IllegalArgumentException(
                    fieldName + " cannot contain empty values."
                );
            }

            validatedValues.add(value.trim());
        }

        return validatedValues;
    }
}
