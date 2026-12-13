package edu.ukh.connect.controller;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import java.security.Principal;
import java.util.List;
import java.util.Objects;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Handles the UKH Connect home overview and prototype disclaimer pages (NFR-08).
 */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
public class HomeController {

    private final ClubService clubService;
    private final GroupService groupService;

    /**
     * Creates a HomeController backed by club and study group services.
     */
    public HomeController(ClubService clubService, GroupService groupService) {
        this.clubService = Objects.requireNonNull(clubService, "ClubService cannot be null.");
        this.groupService = Objects.requireNonNull(groupService, "GroupService cannot be null.");
    }

    /**
     * Renders the landing page with live active club and upcoming study group counts.
     */
    @GetMapping("/")
    public String home(Principal principal, Model model) {
        model.addAttribute("signedIn", principal != null);
        List<Club> activeClubs = clubService.getActiveClubs();
        int upcomingGroupCount = groupService.searchGroups("").size();

        model.addAttribute("activeClubs", activeClubs);
        model.addAttribute("activeClubCount", activeClubs.size());
        model.addAttribute("upcomingGroupCount", upcomingGroupCount);
        return "home";
    }

    /**
     * Renders the student prototype disclaimer and project scope page (NFR-08).
     */
    @GetMapping("/about")
    public String about() {
        return "about";
    }
}