package edu.ukh.connect.controller;

import edu.ukh.connect.service.EmailVerificationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.security.Principal;
import java.util.List;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

/** Renders account forms and starts sessions only after verified registration or activation. */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
public class AccountController {
    private final EmailVerificationService verification;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContexts;
    private final SessionAuthenticationStrategy sessionAuthentication;

    /** Uses the same authentication and security repositories as form login. */
    public AccountController(EmailVerificationService verification, AuthenticationManager authenticationManager,
            SecurityContextRepository securityContexts, HttpSessionCsrfTokenRepository csrfTokens) {
        this.verification = verification;
        this.authenticationManager = authenticationManager;
        this.securityContexts = securityContexts;
        this.sessionAuthentication = new CompositeSessionAuthenticationStrategy(List.of(
                new ChangeSessionIdAuthenticationStrategy(), new CsrfAuthenticationStrategy(csrfTokens)));
    }

    /** Shows the sign-in form to guests. */
    @GetMapping("/login")
    public String login(Principal principal) {
        return principal == null ? "login" : "redirect:/";
    }

    /** Resumes the current verification step or lets the student enter another address. */
    @GetMapping("/register")
    public String register(@RequestParam(defaultValue = "false") boolean change, Principal principal,
            HttpServletRequest request, Model model) {
        if (principal != null) {
            return "redirect:/";
        }
        return showStep(request, model, change);
    }

    /** Advances a server-controlled registration flow. Only the initial request accepts an address. */
    @PostMapping("/register")
    public String register(@RequestParam(defaultValue = "") String action,
            @RequestParam(required = false) String flowId,
            @RequestParam(required = false) String email, @RequestParam(required = false) String code,
            @RequestParam(required = false) String displayName, @RequestParam(required = false) String password,
            @RequestParam(required = false) String department, @RequestParam(required = false) String yearOfStudy,
            Principal principal, HttpServletRequest request, HttpServletResponse response, Model model) {
        if (principal != null) {
            return "redirect:/";
        }

        String verifiedEmail;
        try {
            switch (action) {
                case "request" -> {
                    verification.requestCode(email, request);
                    return "redirect:/register";
                }
                case "resend" -> {
                    verification.resend(flowId, request);
                    return "redirect:/register";
                }
                case "verify" -> {
                    verification.verify(code, flowId, request);
                    return "redirect:/register";
                }
                case "register" -> verifiedEmail = verification.register(displayName, password, department,
                        parseYear(yearOfStudy), flowId, request);
                case "activate" -> verifiedEmail = verification.activate(password, flowId, request);
                default -> throw new IllegalArgumentException("Verify your UKH email before continuing.");
            }
        } catch (IllegalArgumentException | ResponseStatusException ex) {
            model.addAttribute("registrationError",
                    ex instanceof ResponseStatusException error ? error.getReason() : ex.getMessage());
            if ("request".equals(action)) {
                model.addAttribute("email", email);
            } else if ("register".equals(action)) {
                model.addAttribute("displayName", displayName);
                model.addAttribute("department", department);
                model.addAttribute("yearOfStudy", yearOfStudy);
            }
            return showStep(request, model, "request".equals(action));
        }

        Authentication authentication = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(verifiedEmail, password));
        sessionAuthentication.onAuthentication(authentication, request, response);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContexts.saveContext(context, request, response);
        return "redirect:/";
    }

    private String showStep(HttpServletRequest request, Model model, boolean change) {
        var status = verification.status(request);
        model.addAttribute("verification", status);
        model.addAttribute("step", change ? "EMAIL" : status.step());
        return "register";
    }

    private static Integer parseYear(String yearOfStudy) {
        if (yearOfStudy == null || yearOfStudy.isBlank()) {
            return null;
        }
        try {
            return Integer.valueOf(yearOfStudy.strip());
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Year of study must be a positive number.");
        }
    }
}
