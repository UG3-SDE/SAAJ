package edu.ukh.connect.controller;

import edu.ukh.connect.service.AuthenticationService;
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

/** Renders account forms and signs in newly registered students. */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
public class AccountController {
    private final AuthenticationService accounts;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContexts;
    private final SessionAuthenticationStrategy sessionAuthentication;

    /** Uses the same authentication and security repositories as form login. */
    public AccountController(AuthenticationService accounts, AuthenticationManager authenticationManager,
            SecurityContextRepository securityContexts, HttpSessionCsrfTokenRepository csrfTokens) {
        this.accounts = accounts;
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

    /** Shows the registration form to guests. */
    @GetMapping("/register")
    public String register(Principal principal) {
        return principal == null ? "register" : "redirect:/";
    }

    /** Creates an ordinary student and starts a signed-in session, or shows validation feedback. */
    @PostMapping("/register")
    public String register(@RequestParam(required = false) String displayName,
            @RequestParam(required = false) String email, @RequestParam(required = false) String password,
            @RequestParam(required = false) String department, @RequestParam(required = false) String yearOfStudy,
            Principal principal, HttpServletRequest request, HttpServletResponse response, Model model) {
        if (principal != null) {
            return "redirect:/";
        }

        try {
            accounts.register(displayName, email, password, department, parseYear(yearOfStudy));
        } catch (IllegalArgumentException ex) {
            model.addAttribute("displayName", displayName);
            model.addAttribute("email", email);
            model.addAttribute("department", department);
            model.addAttribute("yearOfStudy", yearOfStudy);
            model.addAttribute("registrationError", ex.getMessage());
            return "register";
        }

        Authentication authentication = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(email, password));
        sessionAuthentication.onAuthentication(authentication, request, response);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContexts.saveContext(context, request, response);
        return "redirect:/";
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
