package edu.ukh.connect.controller;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import jakarta.servlet.http.HttpServletResponse;
import java.security.Principal;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * Handles club directory browsing, membership actions, and leader-scoped club edits
 * (US-03, US-04, US-05, NFR-06, NFR-07).
 */
@Controller
@RequestMapping("/clubs")
public class ClubController {

    public static final List<String> CATEGORIES = List.of("Movie", "Engineering", "Sports", "Medical");

    private final ClubService clubService;
    private final GroupService groupService;
    private final AnnouncementRepository announcementRepository;
    private final UserRepository userRepository;
    private final AuthenticatedAccountResolver accountResolver;

    /**
     * Creates a ClubController backed by club, group, announcement, user, and principal resolution stores.
     */
    public ClubController(
            ClubService clubService,
            GroupService groupService,
            AnnouncementRepository announcementRepository,
            UserRepository userRepository,
            AuthenticatedAccountResolver accountResolver) {
        this.clubService = Objects.requireNonNull(clubService, "ClubService cannot be null.");
        this.groupService = Objects.requireNonNull(groupService, "GroupService cannot be null.");
        this.announcementRepository = Objects.requireNonNull(
                announcementRepository, "AnnouncementRepository cannot be null.");
        this.userRepository = Objects.requireNonNull(userRepository, "UserRepository cannot be null.");
        this.accountResolver = Objects.requireNonNull(accountResolver, "Account resolver cannot be null.");
    }

    /**
     * Renders the active club directory with optional category and keyword filtering (US-03).
     */
    @GetMapping
    public String listClubs(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String keyword,
            Principal principal,
            Model model) {
        String normalizedCategory = normalizeText(category);
        String normalizedKeyword = normalizeText(keyword);

        Student currentStudent = resolveAuthenticatedStudent(principal).orElse(null);
        List<Club> clubs = clubService.searchActiveClubs(normalizedCategory, normalizedKeyword);
        Set<Long> joinedClubIds = currentStudent == null
                ? Set.of()
                : clubService.getJoinedClubs(currentStudent.getUserId()).stream()
                        .map(Club::getClubId)
                        .collect(Collectors.toSet());

        model.addAttribute("clubs", clubs);
        model.addAttribute("categories", CATEGORIES);
        model.addAttribute("selectedCategory", normalizedCategory);
        model.addAttribute("keyword", normalizedKeyword);
        model.addAttribute("hasFilters", !normalizedCategory.isEmpty() || !normalizedKeyword.isEmpty());
        model.addAttribute("currentStudent", currentStudent);
        model.addAttribute("joinedClubIds", joinedClubIds);
        return "clubs";
    }

    /**
     * Renders an active club's detail page; returns 404 if the club is missing or archived.
     */
    @GetMapping("/{clubId}")
    public String viewClub(@PathVariable Long clubId, Principal principal, Model model) {
        Club club = clubService.getActiveClubById(clubId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found."));
        populateClubDetailModel(club, principal, model);
        return "club-detail";
    }

    /**
     * Joins the authenticated student to the target club; rejects anonymous/non-student callers with HTTP 403 (US-04).
     */
    @PostMapping("/{clubId}/join")
    public String joinClub(
            @PathVariable Long clubId,
            Principal principal,
            RedirectAttributes redirectAttributes) {
        Student currentStudent = requireAuthenticatedStudent(
                principal, "Student authentication is required to join a club.");

        ClubService.JoinClubResult result = clubService.joinClub(currentStudent.getUserId(), clubId);
        if (result.isSuccess()) {
            redirectAttributes.addFlashAttribute("successMessage", result.getMessage());
            return "redirect:/clubs/" + clubId;
        }

        redirectAttributes.addFlashAttribute("errorMessage", result.getMessage());
        if (result.getStatus() == ClubRepository.JoinStatus.ARCHIVED
                || result.getStatus() == ClubRepository.JoinStatus.NOT_FOUND) {
            return "redirect:/clubs";
        }
        return "redirect:/clubs/" + clubId;
    }

    /**
     * Removes the authenticated student from the club; blocks assigned club leaders (US-04 AC4).
     */
    @PostMapping("/{clubId}/leave")
    public String leaveClub(
            @PathVariable Long clubId,
            Principal principal,
            RedirectAttributes redirectAttributes) {
        Student currentStudent = requireAuthenticatedStudent(
                principal, "Student authentication is required to leave a club.");

        ClubService.LeaveClubResult result = clubService.leaveClub(currentStudent.getUserId(), clubId);
        if (result.isSuccess()) {
            redirectAttributes.addFlashAttribute("successMessage", result.getMessage());
            return "redirect:/clubs/" + clubId;
        }

        redirectAttributes.addFlashAttribute("errorMessage", result.getMessage());
        if (result.getStatus() == ClubService.LeaveStatus.NOT_FOUND) {
            return "redirect:/clubs";
        }
        return "redirect:/clubs/" + clubId;
    }

    /**
     * Updates club details when requested by an assigned leader (US-05).
     * Rejects unauthenticated callers and non-leaders with HTTP 403, missing clubs with 404,
     * archived clubs with 409, and invalid fields with HTTP 400 without modifying the saved club.
     */
    @PostMapping("/{clubId}/edit")
    public String editClub(
            @PathVariable Long clubId,
            @RequestParam String name,
            @RequestParam String description,
            Principal principal,
            HttpServletResponse response,
            Model model,
            RedirectAttributes redirectAttributes) {
        Student currentStudent = requireAuthenticatedStudent(
                principal, "Only an assigned leader can edit this club.");

        try {
            clubService.updateClubDetails(clubId, currentStudent.getUserId(), name, description);
            redirectAttributes.addFlashAttribute("successMessage", "Club details updated successfully.");
            return "redirect:/clubs/" + clubId;
        } catch (SecurityException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage(), ex);
        } catch (NoSuchElementException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage(), ex);
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage(), ex);
        } catch (IllegalArgumentException ex) {
            Club club = clubService.getActiveClubById(clubId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found."));
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            populateClubDetailModel(club, principal, model);
            model.addAttribute("errorMessage", ex.getMessage());
            return "club-detail";
        }
    }

    private void populateClubDetailModel(Club club, Principal principal, Model model) {
        Student currentStudent = resolveAuthenticatedStudent(principal).orElse(null);

        boolean isMember = false;
        boolean isLeader = false;
        List<Announcement> announcements = List.of();
        if (currentStudent != null) {
            Long studentId = currentStudent.getUserId();
            isMember = clubService.isMember(studentId, club.getClubId());
            isLeader = clubService.isLeader(studentId, club.getClubId());
            if (isMember) {
                announcements = announcementRepository.findVisibleForMember(club.getClubId(), studentId);
            }
        }

        List<Group> linkedGroups = groupService.searchGroups("", club.getClubId(), false);
        model.addAttribute("club", club);
        model.addAttribute("currentStudent", currentStudent);
        model.addAttribute("isMember", isMember);
        model.addAttribute("isLeader", isLeader);
        model.addAttribute("announcements", announcements);
        model.addAttribute("linkedGroups", linkedGroups);
    }

    private Student requireAuthenticatedStudent(Principal principal, String message) {
        return resolveAuthenticatedStudent(principal)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, message));
    }

    private Optional<Student> resolveAuthenticatedStudent(Principal principal) {
        if (!(principal instanceof Authentication authentication)) {
            return Optional.empty();
        }
        return accountResolver.resolveStudentId(authentication)
                .flatMap(this::findStudentById);
    }

    private Optional<Student> findStudentById(Long studentId) {
        if (studentId == null || studentId < Club.MIN_ID) {
            return Optional.empty();
        }
        return userRepository.findById(studentId)
                .filter(Student.class::isInstance)
                .map(Student.class::cast);
    }

    private String normalizeText(String value) {
        return value == null ? "" : value.trim();
    }
}