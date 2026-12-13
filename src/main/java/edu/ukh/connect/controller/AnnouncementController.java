package edu.ukh.connect.controller;

import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AnnouncementService;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Handles browser requests to publish club announcements (US-06). */
@Controller
public class AnnouncementController {

    private final AnnouncementService announcements;
    private final AuthenticatedAccountResolver accounts;

    /** Creates the controller with the publishing service and signed-in account resolver. */
    public AnnouncementController(AnnouncementService announcements, AuthenticatedAccountResolver accounts) {
        this.announcements = announcements;
        this.accounts = accounts;
    }

    /** Publishes for the assigned leader and redirects to the club page with feedback. */
    @PostMapping("/clubs/{clubId}/announcements")
    public String publish(
            @PathVariable Long clubId,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String body,
            Authentication authentication,
            RedirectAttributes redirectAttributes) {
        Long studentId = accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Student sign-in is required."));

        try {
            announcements.publish(clubId, studentId, title, body);
            redirectAttributes.addFlashAttribute("successMessage", "Announcement published.");
        } catch (SecurityException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage(), ex);
        } catch (NoSuchElementException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage(), ex);
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage(), ex);
        } catch (IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/clubs/" + clubId;
    }
}
