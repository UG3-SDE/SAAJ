package edu.ukh.connect.controller;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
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

    public static final String SESSION_STUDENT_ID = "currentStudentId";
    public static final List<String> CATEGORIES = List.of("Movie", "Engineering", "Sports", "Medical");

    private final ClubService clubService;
    private final GroupService groupService;
    private final AnnouncementRepository announcementRepository;
    private final UserRepository userRepository;

    /**
     * Creates a ClubController backed by club, group, announcement, and user stores.
     */
    public ClubController(
            ClubService clubService,
            GroupService groupService,
            AnnouncementRepository announcementRepository,
            UserRepository userRepository) {
        this.clubService = Objects.requireNonNull(clubService, "ClubService cannot be null.");
        this.groupService = Objects.requireNonNull(groupService, "GroupService cannot be null.");
        this.announcementRepository = Objects.requireNonNull(
                announcementRepository, "AnnouncementRepository cannot be null.");
        this.userRepository = Objects.requireNonNull(userRepository, "UserRepository cannot be null.");
    }

    /**
     * Renders the active club directory with optional category and keyword filtering (US-03).
     */
    @GetMapping
    public String listClubs(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String keyword,
            HttpSession session,
            Model model) {
        String normalizedCategory = normalizeText(category);
        String normalizedKeyword = normalizeText(keyword);

        List<Student> students = findAllStudents();
        Student currentStudent = resolveStudent(session, students).orElse(null);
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
        model.addAttribute("students", students);
        model.addAttribute("currentStudent", currentStudent);
        model.addAttribute("joinedClubIds", joinedClubIds);
        return "clubs";
    }

    /**
     * Switches the active demo student stored in the HTTP session until login is integrated.
     */
    @PostMapping("/session")
    public String switchDemoStudent(
            @RequestParam Long studentId,
            @RequestParam(required = false) String redirectTo,
            HttpSession session) {
        Optional<Student> selected = findStudentById(studentId);
        if (selected.isPresent()) {
            session.setAttribute(SESSION_STUDENT_ID, selected.get().getUserId());
        }
        return "redirect:" + safeClubRedirect(redirectTo);
    }

    /**
     * Renders an active club's detail page; returns 404 if the club is missing or archived.
     */
    @GetMapping("/{clubId}")
    public String viewClub(@PathVariable Long clubId, HttpSession session, Model model) {
        Club club = clubService.getActiveClubById(clubId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Club not found."));
        populateClubDetailModel(club, session, model);
        return "club-detail";
    }

    /**
     * Joins the active session student to the target club; rejects duplicates or archived clubs (US-04).
     */
    @PostMapping("/{clubId}/join")
    public String joinClub(
            @PathVariable Long clubId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Optional<Student> student = resolveStudent(session, findAllStudents());
        if (student.isEmpty()) {
            redirectAttributes.addFlashAttribute("errorMessage", "No student account is available.");
            return "redirect:/clubs";
        }

        ClubService.JoinClubResult result = clubService.joinClub(student.get().getUserId(), clubId);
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
     * Removes the active session student from the club; blocks assigned club leaders (US-04 AC4).
     */
    @PostMapping("/{clubId}/leave")
    public String leaveClub(
            @PathVariable Long clubId,
            HttpSession session,
            RedirectAttributes redirectAttributes) {
        Optional<Student> student = resolveStudent(session, findAllStudents());
        if (student.isEmpty()) {
            redirectAttributes.addFlashAttribute("errorMessage", "No student account is available.");
            return "redirect:/clubs";
        }

        ClubService.LeaveClubResult result = clubService.leaveClub(student.get().getUserId(), clubId);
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
     * Rejects non-leaders with HTTP 403, missing clubs with 404, archived clubs with 409,
     * and invalid fields with HTTP 400 without modifying the saved club.
     */
    @PostMapping("/{clubId}/edit")
    public String editClub(
            @PathVariable Long clubId,
            @RequestParam String name,
            @RequestParam String description,
            HttpSession session,
            HttpServletResponse response,
            Model model,
            RedirectAttributes redirectAttributes) {
        Student currentStudent = resolveStudent(session, findAllStudents())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Only an assigned leader can edit this club."));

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
            populateClubDetailModel(club, session, model);
            model.addAttribute("errorMessage", ex.getMessage());
            return "club-detail";
        }
    }

    private void populateClubDetailModel(Club club, HttpSession session, Model model) {
        List<Student> students = findAllStudents();
        Student currentStudent = resolveStudent(session, students).orElse(null);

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
        model.addAttribute("students", students);
        model.addAttribute("currentStudent", currentStudent);
        model.addAttribute("isMember", isMember);
        model.addAttribute("isLeader", isLeader);
        model.addAttribute("announcements", announcements);
        model.addAttribute("linkedGroups", linkedGroups);
    }

    private List<Student> findAllStudents() {
        return userRepository.findAll().stream()
                .filter(Student.class::isInstance)
                .map(Student.class::cast)
                .sorted(Comparator.comparing(Student::getUserId))
                .toList();
    }

    private Optional<Student> findStudentById(Long studentId) {
        if (studentId == null || studentId < Club.MIN_ID) {
            return Optional.empty();
        }
        return userRepository.findById(studentId)
                .filter(Student.class::isInstance)
                .map(Student.class::cast);
    }

    private Optional<Student> resolveStudent(HttpSession session, List<Student> students) {
        Object storedId = session.getAttribute(SESSION_STUDENT_ID);
        if (storedId instanceof Long studentId) {
            Optional<Student> match = findStudentById(studentId);
            if (match.isPresent()) {
                return match;
            }
        }
        if (students.isEmpty()) {
            return Optional.empty();
        }
        Student fallback = students.get(0);
        session.setAttribute(SESSION_STUDENT_ID, fallback.getUserId());
        return Optional.of(fallback);
    }

    private String normalizeText(String value) {
        return value == null ? "" : value.trim();
    }

    private String safeClubRedirect(String redirectTo) {
        if (redirectTo != null && redirectTo.startsWith("/clubs") && !redirectTo.startsWith("//")) {
            return redirectTo;
        }
        return "/clubs";
    }
}