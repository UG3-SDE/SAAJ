package edu.ukh.connect.controller;

import edu.ukh.connect.service.PasswordRecoveryService;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Objects;
import org.springframework.http.HttpHeaders;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Handles password recovery forms without exposing account existence or reset links in request URLs. */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
public class PasswordRecoveryController {
    private static final String UPDATE_PASSWORD_VIEW = "update-password";

    private final PasswordRecoveryService recovery;

    /** Uses the existing password recovery service for issuing and redeeming links. */
    public PasswordRecoveryController(PasswordRecoveryService recovery) {
        this.recovery = recovery;
    }

    /** Shows the form for requesting a password reset email. */
    @GetMapping("/forgot-password")
    public String forgotPassword() {
        return "forgot-password";
    }

    /** Returns the same confirmation for every reset email request. */
    @PostMapping("/forgot-password")
    public String requestReset(@RequestParam(required = false) String email) {
        recovery.requestReset(email);
        return "redirect:/forgot-password?sent";
    }

    /** Shows the reset form and lets the browser read the token from the link fragment. */
    @GetMapping("/update-password")
    public String updatePassword(HttpServletResponse response) {
        protectResetPage(response);
        return UPDATE_PASSWORD_VIEW;
    }

    /** Resets the password for a valid token or explains how to correct an invalid submission. */
    @PostMapping("/update-password")
    public String resetPassword(@RequestParam(required = false) String token,
            @RequestParam(required = false) String password,
            @RequestParam(required = false) String confirmPassword,
            HttpServletResponse response, Model model) {
        protectResetPage(response);
        if (!Objects.equals(password, confirmPassword)) {
            return showResetError(model, token, "Passwords do not match.");
        }

        try {
            recovery.resetPassword(token, password);
        } catch (IllegalArgumentException invalidInput) {
            return showResetError(model, token, invalidInput.getMessage());
        }
        return "redirect:/login?reset";
    }

    private static String showResetError(Model model, String token, String error) {
        if (PasswordRecoveryService.isResetToken(token)) {
            model.addAttribute("resetToken", token);
        }
        model.addAttribute("resetError", error);
        return UPDATE_PASSWORD_VIEW;
    }

    private static void protectResetPage(HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setHeader("Referrer-Policy", "no-referrer");
    }
}
