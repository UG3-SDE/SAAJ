package edu.ukh.connect.service;

import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.EmailVerificationRepository;
import edu.ukh.connect.security.AuthenticationLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Owns the shared, session-bound email proof used by both registration interfaces. */
@Service
public class EmailVerificationService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String FLOW = EmailVerificationService.class.getName() + ".flow";
    private static final String DOMAIN = "ukh.edu.krd";
    private static final String EXPIRED = "Verification expired or changed. Request a new code.";
    private static final int SEND_LIMIT_PER_MINUTE = 8;
    private static final int ACTIVATION_LIMIT_PER_MINUTE = 5;
    private final EmailVerificationRepository challenges;
    private final VerificationMailDelivery mail;
    private final AuthenticationService accounts;
    private final AuthenticationLimits limits;

    /** Only the opaque flow identifier and a masked destination are shared with the browser. */
    public record Status(String step, String maskedEmail, int resendSeconds, int expiresSeconds, String flowId) {}
    private static final Status INITIAL = new Status("EMAIL", "", 0, 0, "");

    // This key lives only in the server-side session. A database dump alone cannot test six-digit guesses.
    private record Flow(UUID id, byte[] key) implements Serializable {
        byte[] digest(String code) {
            try {
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(key, "HmacSHA256"));
                return mac.doFinal(code.getBytes(StandardCharsets.US_ASCII));
            } catch (GeneralSecurityException ex) {
                throw new IllegalStateException("Verification is unavailable.", ex);
            }
        }
    }

    public EmailVerificationService(EmailVerificationRepository challenges, VerificationMailDelivery mail,
            AuthenticationService accounts, AuthenticationLimits limits) {
        this.challenges = challenges;
        this.mail = mail;
        this.accounts = accounts;
        this.limits = limits;
    }

    /** Resumes a registration on refresh without storing credentials on the client. */
    public Status status(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session == null || !(session.getAttribute(FLOW) instanceof Flow flow)) {
            return INITIAL;
        }
        return status(flow);
    }

    private Status status(Flow flow) {
        return challenges.status(flow.id()).map(row ->
                new Status(row.step(), row.email().substring(0, 1) + "•••@" + DOMAIN,
                        row.cooldown(), row.expires(), flow.id().toString())).orElse(INITIAL);
    }

    /** Sends the same code message for new and existing eligible addresses. */
    public Status requestCode(String email, HttpServletRequest request) {
        String destination = universityEmail(email);
        limit(request, "email-code", SEND_LIMIT_PER_MINUTE);
        byte[] key = new byte[32];
        RANDOM.nextBytes(key);
        Flow flow = new Flow(UUID.randomUUID(), key);
        String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        if (!challenges.issue(destination, flow.id(), flow.digest(code))) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Please wait before requesting another code. You can request five per hour.");
        }
        try {
            // issue() committed before this call. No database locks are held during SMTP.
            mail.send(destination, code);
        } catch (MailException failure) {
            challenges.deliveryFailed(flow.id());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "We couldn't send the email. Please try again in a minute.");
        }
        request.getSession().setAttribute(FLOW, flow);
        return status(flow);
    }

    /** Rotates the code and its session key. A stale tab cannot request a different destination. */
    public Status resend(String flowId, HttpServletRequest request) {
        Flow flow = requireFlow(flowId, request);
        var current = challenges.status(flow.id()).filter(row -> "CODE".equals(row.step()))
                .orElseThrow(() -> new IllegalArgumentException(EXPIRED));
        return requestCode(current.email(), request);
    }

    /** Verifies once, leaving a short-lived proof for a separate, atomic completion. */
    public Status verify(String code, String flowId, HttpServletRequest request) {
        Flow flow = requireFlow(flowId, request);
        if (code == null || !code.matches("[0-9]{6}")) {
            throw new IllegalArgumentException("Enter the six-digit code.");
        }
        if (!challenges.verify(flow.id(), flow.digest(code))) {
            throw new IllegalArgumentException("Invalid or expired code. After five attempts, request a new code.");
        }
        return status(flow);
    }

    /** Creates a student with the address from the consumed proof. Failed form validation rolls back consumption. */
    @Transactional
    public String register(String displayName, String password, String department, Integer yearOfStudy,
            String flowId, HttpServletRequest request) {
        String email = consume(flowId, request);
        accounts.register(displayName, email, password, department, yearOfStudy);
        return email;
    }

    /** Existing users prove both mailbox access and knowledge of the account password. */
    @Transactional
    public String activate(String password, String flowId, HttpServletRequest request) {
        limit(request, "email-activation", ACTIVATION_LIMIT_PER_MINUTE);
        String email = consume(flowId, request);
        accounts.activate(email, password);
        return email;
    }

    private String consume(String flowId, HttpServletRequest request) {
        return challenges.consume(requireFlow(flowId, request).id())
                .map(EmailVerificationService::universityEmail)
                .orElseThrow(() -> new IllegalArgumentException(EXPIRED));
    }

    private static String universityEmail(String email) {
        String address = User.normalizeEmail(email);
        if (!address.endsWith("@" + DOMAIN)) {
            throw new IllegalArgumentException("Use your UKH-issued email ending in @" + DOMAIN + ".");
        }
        return address;
    }

    private static Flow requireFlow(String flowId, HttpServletRequest request) {
        var session = request.getSession(false);
        if (session == null || !(session.getAttribute(FLOW) instanceof Flow flow)
                || !flow.id().toString().equals(flowId)) {
            throw new IllegalArgumentException(EXPIRED);
        }
        return flow;
    }

    private void limit(HttpServletRequest request, String action, int threshold) {
        if (!limits.allow(action, request.getRemoteAddr(), threshold)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Please try again in one minute.");
        }
    }
}
