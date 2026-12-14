package edu.ukh.connect.controller;

import edu.ukh.connect.model.DashboardDetails;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.DashboardService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.server.ResponseStatusException;

/** Renders club activity and upcoming study groups for the signed-in student (US-06, US-12). */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
public class DashboardController {

    private final DashboardService dashboard;
    private final AuthenticatedAccountResolver accounts;

    /** Creates the controller with the existing club feed and account resolver. */
    public DashboardController(DashboardService dashboard, AuthenticatedAccountResolver accounts) {
        this.dashboard = dashboard;
        this.accounts = accounts;
    }

    /** Shows the student's dashboard or rejects an unrecognized student identity. */
    @GetMapping("/dashboard")
    public String viewDashboard(Authentication authentication, Model model) {
        Long studentId = accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Student sign-in is required."));
        DashboardDetails details = dashboard.getDashboard(studentId);
        model.addAttribute("studentId", studentId);
        model.addAttribute("joinedClubs", details.clubFeed().joinedClubs());
        model.addAttribute("announcements", details.clubFeed().announcements());
        model.addAttribute("upcomingGroups", details.upcomingGroups());
        return "dashboard";
    }
}
