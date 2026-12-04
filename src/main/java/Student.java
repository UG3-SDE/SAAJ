import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Represents a student on UKH Connect (US-01, US-02).
 *
 * <p>Extends {@link User} with the profile other students can see:
 * department, year of study, courses and interest tags.
 *
 * <p>Privacy (NFR-07): use {@link #toPublicProfile()} whenever a profile
 * is shown to someone else. It never contains the email.
 */
public class Student extends User {

    public static final int MIN_YEAR_OF_STUDY = 1;
    public static final int MAX_YEAR_OF_STUDY = 6;
    public static final int MAX_DEPARTMENT_LENGTH = 100;
    public static final int MAX_LIST_SIZE = 20;
    public static final int MAX_LIST_ITEM_LENGTH = 50;

    /**
     * The part of a student profile that other students may see.
     * It has no email field on purpose.
     */
    public record PublicProfile(
            Long userId,
            String displayName,
            String department,
            int yearOfStudy,
            List<String> courses,
            List<String> interests) {
    }

    private String department;
    private int yearOfStudy;
    private List<String> courses;
    private List<String> interests;

    /**
     * Creates a student account with a complete profile.
     *
     * @param userId unique positive identifier
     * @param email private sign-in email
     * @param passwordHash already hashed password
     * @param displayName name shown to other students
     * @param department student's department
     * @param yearOfStudy current study year
     * @param courses course names or codes
     * @param interests interest tags
     * @throws IllegalArgumentException if any value is invalid
     */
    public Student(
            Long userId,
            String email,
            String passwordHash,
            String displayName,
            String department,
            int yearOfStudy,
            List<String> courses,
            List<String> interests) {

        super(userId, email, passwordHash, displayName);

        this.department = validateDepartment(department);
        this.yearOfStudy = validateYearOfStudy(yearOfStudy);
        this.courses = validateList(courses, "Courses");
        this.interests = validateList(interests, "Interests");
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
     * Returns the student's year of study.
     *
     * @return study year
     */
    public int getYearOfStudy() {
        return yearOfStudy;
    }

    /**
     * Returns the student's courses.
     *
     * @return read-only copy of the course list
     */
    public List<String> getCourses() {
        return List.copyOf(courses);
    }

    /**
     * Returns the student's interest tags.
     *
     * @return read-only copy of the interest list
     */
    public List<String> getInterests() {
        return List.copyOf(interests);
    }

    /**
     * Updates the whole profile in one step (US-02 AC1). Every value is
     * checked first, so if one is invalid the profile stays unchanged.
     * The service must check that the requester owns this profile.
     *
     * @param displayName new display name
     * @param department new department
     * @param yearOfStudy new study year
     * @param courses new course list
     * @param interests new interest list
     * @throws IllegalArgumentException if any value is invalid
     */
    public void updateProfile(
            String displayName,
            String department,
            int yearOfStudy,
            List<String> courses,
            List<String> interests) {

        String checkedName = validateDisplayName(displayName);
        String checkedDepartment = validateDepartment(department);
        int checkedYear = validateYearOfStudy(yearOfStudy);
        List<String> checkedCourses = validateList(courses, "Courses");
        List<String> checkedInterests =
            validateList(interests, "Interests");

        setDisplayName(checkedName);
        this.department = checkedDepartment;
        this.yearOfStudy = checkedYear;
        this.courses = checkedCourses;
        this.interests = checkedInterests;
    }

    /**
     * Builds the profile that other students can see (US-02 AC2).
     *
     * @return public profile without the email
     */
    public PublicProfile toPublicProfile() {
        return new PublicProfile(
            getUserId(),
            getDisplayName(),
            department,
            yearOfStudy,
            getCourses(),
            getInterests());
    }

    private static String validateDepartment(String department) {
        if (department == null || department.isBlank()) {
            throw new IllegalArgumentException(
                "Department cannot be empty.");
        }

        String trimmed = department.trim();

        if (trimmed.length() > MAX_DEPARTMENT_LENGTH) {
            throw new IllegalArgumentException(
                "Department cannot be longer than "
                + MAX_DEPARTMENT_LENGTH + " characters.");
        }

        return trimmed;
    }

    private static int validateYearOfStudy(int yearOfStudy) {
        if (yearOfStudy < MIN_YEAR_OF_STUDY
                || yearOfStudy > MAX_YEAR_OF_STUDY) {
            throw new IllegalArgumentException(
                "Year of study must be between " + MIN_YEAR_OF_STUDY
                + " and " + MAX_YEAR_OF_STUDY + ".");
        }

        return yearOfStudy;
    }

    /**
     * Trims every value, drops duplicates (ignoring case) and returns a
     * new list, so the caller's list can never change the profile.
     */
    private static List<String> validateList(
            List<String> values,
            String fieldName) {

        if (values == null) {
            throw new IllegalArgumentException(
                fieldName + " cannot be null.");
        }

        List<String> checked = new ArrayList<>();
        Set<String> seen = new HashSet<>();

        for (String value : values) {
            String trimmed = validateListItem(value, fieldName);

            if (seen.add(trimmed.toLowerCase(Locale.ROOT))) {
                checked.add(trimmed);
            }
        }

        if (checked.size() > MAX_LIST_SIZE) {
            throw new IllegalArgumentException(
                fieldName + " cannot have more than "
                + MAX_LIST_SIZE + " items.");
        }

        return Collections.unmodifiableList(checked);
    }

    private static String validateListItem(
            String value,
            String fieldName) {

        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(
                fieldName + " cannot contain empty values.");
        }

        String trimmed = value.trim();

        if (trimmed.length() > MAX_LIST_ITEM_LENGTH) {
            throw new IllegalArgumentException(
                fieldName + " items cannot be longer than "
                + MAX_LIST_ITEM_LENGTH + " characters.");
        }

        return trimmed;
    }
}
