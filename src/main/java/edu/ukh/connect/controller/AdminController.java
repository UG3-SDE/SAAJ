package edu.ukh.connect.controller;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.ClubService;
import jakarta.servlet.http.HttpSession;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * Handles the administrator governance and direct moderation dashboard (US-13, US-14, NFR-06).
 */
@Controller
@RequestMapping("/admin")
public class AdminController {

    public static final String SESSION_USER_ID = "currentAdminUserId";

    private final AdminService adminService;
    private final ClubService clubService;
    private final UserRepository userRepository;

    /** Read-only view model for a club row on the administrator dashboard. */
    public record AdminClubView(
            Long clubId,
            String name,
            String category,
            String description,
            boolean archived,
            int memberCount,
            List<Student> leaders) {
    }

    /** Creates an AdminController backed by admin, club, and user stores. */
    public AdminController(
            AdminService adminService,
            ClubService clubService,
            UserRepository userRepository) {
        this.adminService = Objects.requireNonNull(adminService, "AdminService cannot be null.");
        this.clubService = Objects.requireNonNull(clubService, "ClubService cannot be null.");
        this.userRepository = Objects.requireNonNull(userRepository, "UserRepository cannot be null.");
    }

    /** Renders the administrator dashboard; rejects non-admin callers with HTTP 403. */
    @GetMapping
    public String dashboard(HttpSession session, Model model) {
        List<User> accounts = findAllAccounts();
        User currentUser = resolveDashboardUser(session, accounts)
                .filter(user -> adminService.isAdmin(user.getUserId()))
                .orElseThrow(() -> new SecurityException("Administrator privileges are required."));

        Long adminId = currentUser.getUserId();
        List<Student> students = accounts.stream()
                .filter(Student.class::isInstance)
                .map(Student.class::cast)
                .toList();
        List<Club> clubs = adminService.getAllClubs(adminId);
        int activeClubCount = (int) clubs.stream().filter(club -> !club.isArchived()).count();

        model.addAttribute("accounts", accounts);
        model.addAttribute("currentUser", currentUser);
        model.addAttribute("students", students);
        model.addAttribute("categories", ClubController.CATEGORIES);
        model.addAttribute("clubs", buildClubViews(clubs, students));
        model.addAttribute("activeClubCount", activeClubCount);
        model.addAttribute("archivedClubCount", clubs.size() - activeClubCount);
        return "admin-dashboard";
    }

    /** Switches the active demo account in the HTTP session until login is integrated. */
    @PostMapping("/session")
    public String switchDemoAccount(@RequestParam Long userId, HttpSession session) {
        if (userId != null && userId >= Club.MIN_ID && userRepository.findById(userId).isPresent()) {
            session.setAttribute(SESSION_USER_ID, userId);
        }
        return "redirect:/admin";
    }

    /** Creates a new active club (US-13 AC1); rejects non-admins with HTTP 403. */
    @PostMapping("/clubs")
    public String createClub(
            @RequestParam String name,
            @RequestParam String category,
            @RequestParam String description,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Long adminId = requireSessionAdmin(session);
        try {
            Club created = adminService.createClub(adminId, name, category, description);
            redirectAttributes.addFlashAttribute(
                    "successMessage", "Created club: " + created.getName() + ".");
        } catch (IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/admin";
    }

    /** Updates an active club's details (US-13 AC1); rejects non-admins (403) and missing clubs (404). */
    @PostMapping("/clubs/{clubId}/edit")
    public String editClub(
            @PathVariable Long clubId,
            @RequestParam String name,
            @RequestParam String category,
            @RequestParam String description,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Long adminId = requireSessionAdmin(session);
        try {
            Club updated = adminService.editClub(adminId, clubId, name, category, description);
            redirectAttributes.addFlashAttribute(
                    "successMessage", "Updated club: " + updated.getName() + ".");
        } catch (IllegalArgumentException | IllegalStateException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/admin";
    }

    /** Archives an active club (US-13 AC1); rejects non-admins (403) and missing clubs (404). */
    @PostMapping("/clubs/{clubId}/archive")
    public String archiveClub(
            @PathVariable Long clubId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Long adminId = requireSessionAdmin(session);
        try {
            boolean archived = adminService.archiveClub(adminId, clubId);
            String key = archived ? "successMessage" : "errorMessage";
            String message = archived ? "Club archived successfully." : "Club is already archived.";
            redirectAttributes.addFlashAttribute(key, message);
        } catch (IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/admin";
    }

    /** Assigns an existing student as club leader (US-13 AC1); rejects non-admins (403) and missing targets (404). */
    @PostMapping("/clubs/{clubId}/leaders")
    public String assignLeader(
            @PathVariable Long clubId,
            @RequestParam Long studentId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Long adminId = requireSessionAdmin(session);
        try {
            boolean assigned = adminService.assignClubLeader(adminId, clubId, studentId);
            String key = assigned ? "successMessage" : "errorMessage";
            String message = assigned
                    ? "Club leader assigned."
                    : "Student is already a leader of this club.";
            redirectAttributes.addFlashAttribute(key, message);
        } catch (IllegalArgumentException | IllegalStateException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/admin";
    }

    /** Removes a student's club leadership (US-13 AC1); rejects non-admins (403) and missing clubs (404). */
    @PostMapping("/clubs/{clubId}/leaders/remove")
    public String removeLeader(
            @PathVariable Long clubId,
            @RequestParam Long studentId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Long adminId = requireSessionAdmin(session);
        try {
            boolean removed = adminService.removeClubLeader(adminId, clubId, studentId);
            String key = removed ? "successMessage" : "errorMessage";
            String message = removed
                    ? "Club leader removed."
                    : "Student is not currently a leader of this club.";
            redirectAttributes.addFlashAttribute(key, message);
        } catch (IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/admin";
    }

    /** Returns HTTP 403 and the access-denied page for unauthorized admin requests. */
    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public String handleForbidden(HttpSession session, Model model) {
        List<User> accounts = findAllAccounts();
        Object storedId = session.getAttribute(SESSION_USER_ID);
        User currentUser = storedId instanceof Long id
                ? userRepository.findById(id).orElse(null)
                : null;
        model.addAttribute("accounts", accounts);
        model.addAttribute("currentUser", currentUser);
        return "admin-forbidden";
    }

    /** Returns HTTP 404 when a target club, announcement, or study group does not exist. */
    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<String> handleNotFound(NoSuchElementException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ex.getMessage());
    }

    private Long requireSessionAdmin(HttpSession session) {
        Object storedId = session.getAttribute(SESSION_USER_ID);
        if (!(storedId instanceof Long userId) || !adminService.isAdmin(userId)) {
            throw new SecurityException("Administrator privileges are required for this action.");
        }
        return userId;
    }

    private Optional<User> resolveDashboardUser(HttpSession session, List<User> accounts) {
        Object storedId = session.getAttribute(SESSION_USER_ID);
        if (storedId instanceof Long userId) {
            return userRepository.findById(userId);
        }
        for (User account : accounts) {
            if (adminService.isAdmin(account.getUserId())) {
                session.setAttribute(SESSION_USER_ID, account.getUserId());
                return Optional.of(account);
            }
        }
        return Optional.empty();
    }

    private List<User> findAllAccounts() {
        return userRepository.findAll().stream()
                .sorted(Comparator.comparing(User::getUserId))
                .toList();
    }

    private List<AdminClubView> buildClubViews(List<Club> clubs, List<Student> students) {
        List<AdminClubView> views = new ArrayList<>();
        for (Club club : clubs) {
            List<Student> leaders = students.stream()
                    .filter(s -> clubService.isLeader(s.getUserId(), club.getClubId()))
                    .toList();
            views.add(new AdminClubView(
                    club.getClubId(),
                    club.getName(),
                    club.getCategory(),
                    club.getDescription(),
                    club.isArchived(),
                    clubService.getMemberCount(club.getClubId()),
                    leaders));
        }
        return views;
    }
}