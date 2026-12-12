package edu.ukh.connect.security;

import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import java.security.Principal;
import java.util.Optional;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

/** Resolves a trusted server principal to an existing account. */
@Component
public class AuthenticatedAccountResolver {
    private final UserRepository users;

    /** Creates a resolver backed by the stored accounts. */
    public AuthenticatedAccountResolver(UserRepository users) {
        this.users = users;
    }

    /**
     * Returns the stored student ID for a Spring-authenticated email principal.
     * Returns empty for missing, anonymous, unauthenticated, invalid, unknown, or non-student identities.
     */
    public Optional<Long> resolveStudentId(Authentication authentication) {
        return resolveAccount(authentication)
                .filter(Student.class::isInstance)
                .map(User::getUserId);
    }

    /**
     * Resolves the request principal for the existing admin controller.
     * Plain servlet principals may name a stored ID or email. Administrator privileges are checked separately.
     */
    public Optional<User> resolveAdminRequestAccount(Principal principal) {
        if (principal instanceof Authentication authentication) {
            return resolveAccount(authentication);
        }
        String name = principal == null ? null : principal.getName();
        if (name == null || name.isBlank()) {
            return Optional.empty();
        }
        String identity = name.trim();
        if (identity.chars().allMatch(Character::isDigit)) {
            try {
                long userId = Long.parseLong(identity);
                return userId > 0 ? users.findById(userId) : Optional.empty();
            } catch (NumberFormatException ex) {
                return Optional.empty();
            }
        }
        return findByEmail(identity);
    }

    /** Resolves only a trusted Spring authentication to its stored account. */
    public Optional<User> resolveAccount(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return Optional.empty();
        }
        return findByEmail(authentication.getName());
    }

    private Optional<User> findByEmail(String email) {
        String normalizedEmail;
        try {
            normalizedEmail = User.normalizeEmail(email);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
        return users.findByNormalizedEmail(normalizedEmail);
    }
}
