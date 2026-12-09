package edu.ukh.connect.service;

import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.NoSuchElementException;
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

        Student student = users.findById(studentId)
                .filter(Student.class::isInstance)
                .map(Student.class::cast)
                .orElseThrow(() -> new NoSuchElementException("Student profile not found."));
        student.updateProfile(displayName, department, yearOfStudy, courses, interests);
    }
}
