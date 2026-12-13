package edu.ukh.connect.controller;

import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.DashboardService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.server.ResponseStatusException;

/** Renders club announcement activity for the signed-in student (US-06). */
@Controller
public class DashboardController {

    private final DashboardService dashboard;
    private final AuthenticatedAccountResolver accounts;

    /** Creates the controller with the existing club feed and account resolver. */
    public DashboardController(DashboardService dashboard, AuthenticatedAccountResolver accounts) {
        this.dashboard = dashboard;
        this.accounts = accounts;
    }

    /** Shows the student's member-visible announcement feed or rejects an unrecognized student identity. */
    @GetMapping("/dashboard")
    public String viewDashboard(Authentication authentication, Model model) {
        Long studentId = accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Student sign-in is required."));
        model.addAttribute("studentId", studentId);
        model.addAttribute("announcements", dashboard.getClubFeed(studentId).announcements());
        return "dashboard";
    }
}
