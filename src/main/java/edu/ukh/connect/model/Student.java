package edu.ukh.connect.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.DynamicUpdate;

/**
 * Represents a student registered on UKH Connect.
 *
 * Extends User and stores student-specific profile information.
 */
@Entity
@DynamicUpdate
@Table(name = "students")
public class Student extends User {

    protected Student() {
    }

    private String department;
    private Integer yearOfStudy;
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "student_courses", joinColumns = @JoinColumn(name = "user_id"))
    @OrderColumn(name = "position")
    @Column(name = "value")
    private List<String> courses;
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "student_interests", joinColumns = @JoinColumn(name = "user_id"))
    @OrderColumn(name = "position")
    @Column(name = "value")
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
    Student(
            Long userId,
            String displayName,
            String department,
            Integer yearOfStudy,
            List<String> courses,
            List<String> interests) {

        super(userId, displayName);
        initializeProfile(department, yearOfStudy, courses, interests);
    }

    /** Creates a student profile with a database-generated identity. */
    public Student(String displayName, String department, Integer yearOfStudy,
            List<String> courses, List<String> interests) {
        super(displayName);
        initializeProfile(department, yearOfStudy, courses, interests);
    }

    private void initializeProfile(String department, Integer yearOfStudy, List<String> courses, List<String> interests) {

        setDepartment(department);
        setYearOfStudy(yearOfStudy);
        setCourses(courses);
        setInterests(interests);
    }

    /**
     * Updates all editable profile fields after validating the complete change.
     *
     * @throws IllegalArgumentException if any field is invalid
     */
    public void updateProfile(String displayName, String department, Integer yearOfStudy,
            List<String> courses, List<String> interests) {
        String validatedDepartment = validateDepartment(department);
        Integer validatedYear = validateYearOfStudy(yearOfStudy);
        List<String> validatedCourses = validateList(courses, "Courses");
        List<String> validatedInterests = validateList(interests, "Interests");

        setDisplayName(displayName);
        this.department = validatedDepartment;
        this.yearOfStudy = validatedYear;
        this.courses = validatedCourses;
        this.interests = validatedInterests;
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
        this.department = validateDepartment(department);
    }

    private String validateDepartment(String department) {
        if (department == null || department.isBlank()) {
            throw new IllegalArgumentException(
                "Department cannot be empty."
            );
        }

        return department.trim();
    }

    /**
     * Updates the student's year of study.
     *
     * @param yearOfStudy new study year
     */
    public void setYearOfStudy(Integer yearOfStudy) {
        this.yearOfStudy = validateYearOfStudy(yearOfStudy);
    }

    private Integer validateYearOfStudy(Integer yearOfStudy) {
        if (yearOfStudy == null || yearOfStudy <= 0) {
            throw new IllegalArgumentException(
                "Year of study must be a positive number."
            );
        }

        return yearOfStudy;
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
