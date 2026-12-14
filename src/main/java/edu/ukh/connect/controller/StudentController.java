package edu.ukh.connect.controller;

import edu.ukh.connect.model.PublicStudentProfile;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.StudentService;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Renders student profiles and handles owner-only profile updates (US-02). */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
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
        Long requesterId = requireStudentId(authentication);

        try {
            PublicStudentProfile profile = students.getPublicProfile(studentId, requesterId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student profile not found."));
            model.addAttribute("profile", profile);
            boolean canEdit = studentId.equals(requesterId);
            model.addAttribute("canEdit", canEdit);
            if (canEdit) {
                model.addAttribute("studentId", studentId);
                model.addAttribute("coursesText", String.join("\n", profile.courses()));
                model.addAttribute("interestsText", String.join("\n", profile.interests()));
            }
            return "student-profile";
        } catch (SecurityException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage(), ex);
        }
    }

    /** Saves profile fields for the owner and redirects to the profile with feedback. */
    @PostMapping("/students/{studentId}/edit")
    public String editProfile(
            @PathVariable Long studentId,
            @RequestParam String displayName,
            @RequestParam String department,
            @RequestParam Integer yearOfStudy,
            @RequestParam String courses,
            @RequestParam String interests,
            Authentication authentication,
            RedirectAttributes redirectAttributes) {
        Long requesterId = requireStudentId(authentication);
        try {
            students.updateProfile(studentId, requesterId, displayName, department, yearOfStudy,
                    profileEntries(courses), profileEntries(interests));
            redirectAttributes.addFlashAttribute("successMessage", "Profile updated.");
        } catch (SecurityException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage(), ex);
        } catch (NoSuchElementException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage(), ex);
        } catch (IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/students/" + studentId;
    }

    private Long requireStudentId(Authentication authentication) {
        return accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Student sign-in is required."));
    }

    private List<String> profileEntries(String text) {
        return text.lines().filter(line -> !line.isBlank()).toList();
    }
}
