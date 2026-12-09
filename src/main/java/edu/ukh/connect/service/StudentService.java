package edu.ukh.connect.service;

import edu.ukh.connect.model.PublicStudentProfile;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Manages student profile operations for US-02. */
@Service
public class StudentService {
    private final UserRepository users;

    /** Creates the service with the existing account repository. */
    public StudentService(UserRepository users) {
        this.users = users;
    }

    /**
     * Updates all editable profile fields for the student who owns the profile.
     * The caller supplies the signed-in student's ID as requesterId.
     *
     * @throws SecurityException if the requester is absent, invalid or not the target student
     * @throws NoSuchElementException if no student profile exists for the target
     * @throws IllegalArgumentException if any profile field is invalid
     */
    @Transactional
    public void updateProfile(Long studentId, Long requesterId, String displayName, String department,
            Integer yearOfStudy, List<String> courses, List<String> interests) {
        if (requesterId == null || requesterId <= 0 || !requesterId.equals(studentId)) {
            throw new SecurityException("Only the student can edit their own profile.");
        }

        Student student = findStudent(studentId)
                .orElseThrow(() -> new NoSuchElementException("Student profile not found."));
        student.updateProfile(displayName, department, yearOfStudy, courses, interests);
    }

    /**
     * Returns the target's public profile, or empty if no student profile exists for that ID.
     * The caller supplies the signed-in student's ID as requesterId.
     *
     * @throws SecurityException if the requester does not have a student profile
     */
    @Transactional(readOnly = true)
    public Optional<PublicStudentProfile> getPublicProfile(Long studentId, Long requesterId) {
        if (findStudent(requesterId).isEmpty()) {
            throw new SecurityException("Only a signed-in student can view student profiles.");
        }
        return findStudent(studentId).map(student -> new PublicStudentProfile(
                student.getDisplayName(), student.getDepartment(), student.getYearOfStudy(),
                student.getCourses(), student.getInterests()));
    }

    private Optional<Student> findStudent(Long studentId) {
        if (studentId == null || studentId <= 0) {
            return Optional.empty();
        }
        return users.findById(studentId).filter(Student.class::isInstance).map(Student.class::cast);
    }
}
