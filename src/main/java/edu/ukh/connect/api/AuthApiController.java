package edu.ukh.connect.api;

import edu.ukh.connect.model.PublicStudentProfile;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.security.AuthenticationLimits;
import edu.ukh.connect.service.EmailVerificationService;
import edu.ukh.connect.service.EmailVerificationService.Status;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.PasswordRecoveryService;
import edu.ukh.connect.service.StudentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST adapter for account lifecycle and authenticated student profiles backed by SAAJ services. */
@RestController
@RequestMapping("/api")
public class AuthApiController {
    public record Register(String flowId, String password, String displayName, String department, Integer yearOfStudy,
                           String email) {}
    public record Flow(String flowId) {}
    public record Verification(String flowId, String code) {}
    public record Activation(String flowId, String password) {}
    public record Login(String email, String password) {}
    public record Recovery(String email) {}
    public record Reset(String token, String password) {}
    public record Edit(String displayName, String department, Integer yearOfStudy,
                       List<String> courses, List<String> interests) {}
    public record PublicProfileView(String id, String displayName, String department, Integer yearOfStudy,
                                    List<String> courses, List<String> interests) {}
    public record PrivateProfile(PublicProfileView profile, String email) {}
    public record Session(String id, String displayName, boolean admin, boolean leader) {}

    private final EmailVerificationService verification;
    private final PasswordRecoveryService recoveryService;
    private final StudentService studentService;
    private final AuthenticatedAccountResolver accounts;
    private final AuthenticationManager authenticationManager;
    private final PortalReads reads;
    private final UserRepository users;
    private final AdminService admins;
    private final ClubService clubs;
    private final AuthenticationLimits limits;
    private final SecurityContextRepository contexts;
    private final HttpSessionCsrfTokenRepository csrfTokens;

    public AuthApiController(EmailVerificationService verification,
            PasswordRecoveryService recoveryService,
            StudentService studentService,
            AuthenticatedAccountResolver accounts,
            AuthenticationManager authenticationManager,
            PortalReads reads,
            UserRepository users,
            AdminService admins,
            ClubService clubs,
            AuthenticationLimits limits,
            SecurityContextRepository contexts,
            HttpSessionCsrfTokenRepository csrfTokens) {
        this.verification = verification;
        this.recoveryService = recoveryService;
        this.studentService = studentService;
        this.accounts = accounts;
        this.authenticationManager = authenticationManager;
        this.reads = reads;
        this.users = users;
        this.admins = admins;
        this.clubs = clubs;
        this.limits = limits;
        this.contexts = contexts;
        this.csrfTokens = csrfTokens;
    }

    @GetMapping("/auth/csrf")
    public CsrfToken csrf(CsrfToken token) {
        return token;
    }

    @GetMapping("/auth/verification")
    public Status verification(HttpServletRequest request) {
        return verification.status(request);
    }

    @PostMapping("/auth/verification/request")
    public Status requestVerification(@RequestBody Recovery input, HttpServletRequest request) {
        return verification.requestCode(input.email(), request);
    }

    @PostMapping("/auth/verification/resend")
    public Status resend(@RequestBody Flow input, HttpServletRequest request) {
        return verification.resend(input.flowId(), request);
    }

    @PostMapping("/auth/verification/verify")
    public Status checkCode(@RequestBody Verification input, HttpServletRequest request) {
        return verification.verify(input.code(), input.flowId(), request);
    }

    @PostMapping("/auth/verification/activate")
    public Session activate(@RequestBody Activation input, HttpServletRequest request, HttpServletResponse response) {
        String email = verification.activate(input.password(), input.flowId(), request);
        return signIn(email, input.password(), request, response);
    }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public Session register(@RequestBody Register input, HttpServletRequest request, HttpServletResponse response) {
        limit(request, "registration", 8);
        if (input.email() != null) {
            throw new IllegalArgumentException("Use the verified address. Please restart registration.");
        }
        String department = (input.department() == null || input.department().isBlank())
                ? "Undeclared" : input.department().trim();
        Integer year = input.yearOfStudy() == null ? 1 : input.yearOfStudy();
        String email = verification.register(input.displayName(), input.password(), department, year,
                input.flowId(), request);
        return signIn(email, input.password(), request, response);
    }

    @PostMapping("/auth/login")
    public Session login(@RequestBody Login input, HttpServletRequest request, HttpServletResponse response) {
        limit(request, "login", 12);
        return signIn(input.email() == null ? "" : input.email(), input.password(), request, response);
    }

    private Session signIn(String email, String password, HttpServletRequest request, HttpServletResponse response) {
        Authentication authenticated = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(email, password));
        User user = accounts.resolveAccount(authenticated)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        csrfTokens.saveToken(null, request, response);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authenticated);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return toSession(user);
    }

    @GetMapping("/auth/session")
    public Session session(Authentication authentication) {
        User user = requireAccount(authentication);
        return toSession(user);
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        var existing = request.getSession(false);
        if (existing != null) {
            existing.invalidate();
        }
        SecurityContextHolder.clearContext();
    }

    @PostMapping("/auth/recovery")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void recovery(@RequestBody Recovery input, HttpServletRequest request) {
        limit(request, "recovery", 5);
        recoveryService.requestReset(input.email());
    }

    @PostMapping("/auth/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reset(@RequestBody Reset input, HttpServletRequest request) {
        limit(request, "reset", 8);
        recoveryService.resetPassword(input.token(), input.password());
    }

    @GetMapping("/profiles/me")
    @Transactional(readOnly = true)
    public PrivateProfile ownProfile(Authentication authentication) {
        User account = requireAccount(authentication);
        Student student = requireStudent(account.getUserId());
        return new PrivateProfile(toPublicProfileView(student), reads.accountEmail(account.getUserId()));
    }

    @GetMapping("/profiles/{id}")
    @Transactional(readOnly = true)
    public PublicProfileView peerProfile(Authentication authentication, @PathVariable Long id) {
        User requester = requireAccount(authentication);
        if (admins.isAdmin(requester.getUserId()) && !(requester instanceof Student)) {
            return toPublicProfileView(requireStudent(id));
        }
        PublicStudentProfile profile = studentService.getPublicProfile(id, requester.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student profile not found."));
        return new PublicProfileView(id.toString(), profile.displayName(), profile.department(),
                profile.yearOfStudy(), profile.courses(), profile.interests());
    }

    @PutMapping("/profiles/me")
    @Transactional
    public PublicProfileView edit(Authentication authentication, @RequestBody Edit input) {
        Long studentId = accounts.resolveStudentId(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student profile not found."));
        studentService.updateProfile(studentId, studentId, input.displayName(), input.department(),
                input.yearOfStudy(), input.courses(), input.interests());
        return toPublicProfileView(requireStudent(studentId));
    }

    private Session toSession(User user) {
        Long id = user.getUserId();
        return new Session(id.toString(), user.getDisplayName(), admins.isAdmin(id),
                !clubs.getLedClubs(id).isEmpty());
    }

    private User requireAccount(Authentication authentication) {
        return accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
    }

    private Student requireStudent(Long id) {
        return users.findById(id).filter(Student.class::isInstance).map(Student.class::cast)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Student profile not found."));
    }

    private static PublicProfileView toPublicProfileView(Student student) {
        return new PublicProfileView(student.getUserId().toString(), student.getDisplayName(),
                student.getDepartment(), student.getYearOfStudy(), student.getCourses(), student.getInterests());
    }

    private void limit(HttpServletRequest request, String action, int threshold) {
        if (!limits.allow(action, request.getRemoteAddr(), threshold)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Try again in one minute.");
        }
    }
}
