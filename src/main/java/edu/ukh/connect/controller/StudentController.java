package edu.ukh.connect.controller;

import edu.ukh.connect.model.PublicStudentProfile;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.StudentService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;

/** Renders public student profile fields for signed-in students (US-02). */
@Controller
public class StudentController {
    private final StudentService students;
    private final AuthenticatedAccountResolver accounts;

    /** Creates the controller with the existing profile service and account resolver. */
    public StudentController(StudentService students, AuthenticatedAccountResolver accounts) {
        this.students = students;
        this.accounts = accounts;
    }

    /** Renders a stored student's profile and rejects an unrecognized requester or target. */
    @GetMapping("/students/{studentId}")
    public String viewProfile(@PathVariable Long studentId, Authentication authentication, Model model) {
        Long requesterId = accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Student sign-in is required."));

        try {
            PublicStudentProfile profile = students.getPublicProfile(studentId, requesterId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student profile not found."));
            model.addAttribute("profile", profile);
            return "student-profile";
        } catch (SecurityException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage(), ex);
        }
    }
}
