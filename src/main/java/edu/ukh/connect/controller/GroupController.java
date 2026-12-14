package edu.ukh.connect.controller;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.GroupDetails;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/** Presents study groups and passes the signed-in student's identity to the group service. */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
@RequestMapping("/groups")
public class GroupController {
    private final GroupService groups;
    private final ClubService clubs;
    private final AuthenticatedAccountResolver accounts;

    /** Uses the existing group, club, and stored-account contracts. */
    public GroupController(GroupService groups, ClubService clubs, AuthenticatedAccountResolver accounts) {
        this.groups = groups;
        this.clubs = clubs;
        this.accounts = accounts;
    }

    /** Lists upcoming study groups with optional course, club, and availability filters. */
    @GetMapping
    public String directory(@RequestParam(defaultValue = "") String keyword,
            @RequestParam(required = false) Long clubId,
            @RequestParam(defaultValue = "false") boolean availableOnly,
            Authentication authentication, Model model) {
        User viewer = accounts.resolveAccount(authentication).orElse(null);
        addViewer(model, viewer);
        model.addAttribute("groups", groups.searchUpcomingGroupSummaries(keyword, clubId, availableOnly));
        model.addAttribute("clubs", clubs.getActiveClubs());
        model.addAttribute("keyword", keyword);
        model.addAttribute("clubId", clubId);
        model.addAttribute("availableOnly", availableOnly);
        return "groups";
    }

    /** Shows creation fields and the signed-in student's active club choices. */
    @GetMapping("/new")
    public String newGroup(Authentication authentication, Model model) {
        Long studentId = requireStudent(authentication);
        model.addAttribute("form", new GroupForm(null, null, null, null, null, null));
        return createForm(studentId, model);
    }

    /** Creates a study group and reserves the organizer's first seat. */
    @PostMapping
    public String create(@ModelAttribute("form") GroupForm form, Authentication authentication, Model model) {
        Long studentId = requireStudent(authentication);
        try {
            GroupDetailsInput details = form.parseDetails();
            Group group = groups.createGroup(details.courseTopic(), details.meetingTime(), details.venue(),
                    details.capacity(), studentId, parseClubId(form.clubId()), details.description());
            return redirectToGroup(group.getId());
        } catch (IllegalArgumentException rejected) {
            model.addAttribute("groupError", rejected.getMessage());
            return createForm(studentId, model);
        }
    }

    /** Displays group details with only the roster information available to this viewer. */
    @GetMapping("/{groupId}")
    public String detail(@PathVariable Long groupId, Authentication authentication, Model model) {
        User viewer = accounts.resolveAccount(authentication).orElse(null);
        Long viewerId = viewer == null ? null : viewer.getUserId();
        GroupDetails details = groups.getGroupDetails(groupId, viewerId)
                .orElseThrow(GroupController::missingGroup);
        Long clubId = details.group().getClubId();
        Club club = clubId == null ? null : clubs.getActiveClubById(clubId).orElse(null);
        addViewer(model, viewer);
        model.addAttribute("details", details);
        model.addAttribute("club", club);
        return "group-detail";
    }

    /** Reserves a seat for the signed-in student and reports any rejection. */
    @PostMapping("/{groupId}/join")
    public String join(@PathVariable Long groupId, Authentication authentication, RedirectAttributes flash) {
        GroupService.JoinResult result = groups.joinGroupWithResult(groupId, requireStudent(authentication));
        switch (result) {
            case JOINED -> flash.addFlashAttribute("groupMessage", "You joined the study group.");
            case GROUP_NOT_FOUND, ARCHIVED -> throw missingGroup();
            case INVALID_STUDENT -> throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            case ACTIVE_CLUB_MEMBERSHIP_REQUIRED ->
                flash.addFlashAttribute("groupError", "Membership in the associated club is required.");
            case FULL -> flash.addFlashAttribute("groupError", "This group is full.");
            case CANCELLED -> flash.addFlashAttribute("groupError", "This group was cancelled.");
            case PAST -> flash.addFlashAttribute("groupError", "This meeting is in the past.");
            case ALREADY_JOINED -> flash.addFlashAttribute("groupError", "You already joined this group.");
        }
        return redirectToGroup(groupId);
    }

    /** Releases the student's own seat if the group is still active and they are not the organizer. */
    @PostMapping("/{groupId}/leave")
    public String leave(@PathVariable Long groupId, Authentication authentication, RedirectAttributes flash) {
        GroupService.LeaveResult result = groups.leaveGroupWithResult(groupId, requireStudent(authentication));
        switch (result) {
            case LEFT -> flash.addFlashAttribute("groupMessage", "You left the study group.");
            case GROUP_UNAVAILABLE -> flash.addFlashAttribute("groupError", "This group is no longer active.");
            case ORGANIZER_CANNOT_LEAVE ->
                flash.addFlashAttribute("groupError", "The organizer must cancel the group to leave it.");
            case NOT_PARTICIPANT -> flash.addFlashAttribute("groupError", "You have not joined this group.");
        }
        return redirectToGroup(groupId);
    }

    /** Updates an active group when the signed-in student is its organizer. */
    @PostMapping("/{groupId}/edit")
    public String edit(@PathVariable Long groupId, @ModelAttribute("form") GroupForm form,
            Authentication authentication, RedirectAttributes flash) {
        Long studentId = requireStudent(authentication);
        try {
            GroupDetailsInput details = form.parseDetails();
            GroupService.EditResult result = groups.editGroupWithResult(groupId, studentId, details.courseTopic(),
                    details.meetingTime(), details.venue(), details.capacity(), details.description());
            switch (result) {
                case UPDATED -> flash.addFlashAttribute("groupMessage", "Study group updated.");
                case GROUP_UNAVAILABLE ->
                    flash.addFlashAttribute("groupError", "Only the organizer can edit an active group.");
                case CAPACITY_BELOW_OCCUPANCY ->
                    flash.addFlashAttribute("groupError", "Capacity cannot be below the participant count.");
                case INVALID_DETAILS ->
                    flash.addFlashAttribute("groupError",
                            "Enter a topic, venue, future meeting time, and capacity of at least two.");
            }
        } catch (IllegalArgumentException rejected) {
            flash.addFlashAttribute("groupError", rejected.getMessage());
        }
        return redirectToGroup(groupId);
    }

    /** Cancels an active group when requested by its organizer. */
    @PostMapping("/{groupId}/cancel")
    public String cancel(@PathVariable Long groupId, Authentication authentication, RedirectAttributes flash) {
        if (groups.cancelGroup(groupId, requireStudent(authentication))) {
            flash.addFlashAttribute("groupMessage", "Study group cancelled.");
        } else {
            flash.addFlashAttribute("groupError", "Only the organizer can cancel an active group.");
        }
        return redirectToGroup(groupId);
    }

    /** Removes a confirmed participant target from the organizer's active group. */
    @PostMapping("/{groupId}/participants/{participantId}/remove")
    public String remove(@PathVariable Long groupId, @PathVariable Long participantId,
            Authentication authentication, RedirectAttributes flash) {
        if (groups.removeParticipant(groupId, requireStudent(authentication), participantId)) {
            flash.addFlashAttribute("groupMessage", "Participant removed.");
        } else {
            flash.addFlashAttribute("groupError", "This participant cannot be removed by you.");
        }
        return redirectToGroup(groupId);
    }

    private String createForm(Long studentId, Model model) {
        model.addAttribute("clubs", clubs.getJoinedClubs(studentId).stream()
                .filter(club -> !club.isArchived()).toList());
        return "group-create";
    }

    private Long requireStudent(Authentication authentication) {
        return accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN));
    }

    private static void addViewer(Model model, User viewer) {
        model.addAttribute("signedIn", viewer != null);
        model.addAttribute("signedInStudent", viewer instanceof Student);
    }

    private static LocalDateTime parseMeetingTime(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Enter a meeting date and time in Baghdad.");
        }
        try {
            return LocalDateTime.parse(value.strip());
        } catch (DateTimeParseException invalid) {
            throw new IllegalArgumentException("Enter a valid meeting date and time in Baghdad.");
        }
    }

    private static int parseCapacity(String value) {
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException invalid) {
            throw new IllegalArgumentException("Enter a whole number for capacity.");
        }
    }

    private static Long parseClubId(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Long.valueOf(value);
        } catch (NumberFormatException invalid) {
            throw new IllegalArgumentException("Choose a club from the available options.");
        }
    }

    private static String redirectToGroup(Long groupId) {
        return "redirect:/groups/" + groupId;
    }

    private static ResponseStatusException missingGroup() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    /** Binds scheduling inputs without accepting an identity or role from the request. */
    public record GroupForm(String courseTopic, String meetingDateTime, String venue,
            String maxCapacity, String clubId, String description) {
        private GroupDetailsInput parseDetails() {
            return new GroupDetailsInput(courseTopic, parseMeetingTime(meetingDateTime), venue,
                    parseCapacity(maxCapacity), description);
        }
    }

    private record GroupDetailsInput(String courseTopic, LocalDateTime meetingTime, String venue,
            int capacity, String description) {
    }
}
