package edu.ukh.connect.security;

import edu.ukh.connect.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.filter.OncePerRequestFilter;

/** Ends sessions when credentials change or email ownership is unverified. */
final class AccountSessionFilter extends OncePerRequestFilter {
    private final UserRepository users;
    private final SecurityContextLogoutHandler logout = new SecurityContextLogoutHandler();

    AccountSessionFilter(UserRepository users, SecurityContextRepository securityContexts) {
        this.users = users;
        logout.setSecurityContextRepository(securityContexts);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated() && credentialsChanged(authentication)) {
            logout.logout(request, response, authentication);
        }
        chain.doFilter(request, response);
    }

    private boolean credentialsChanged(Authentication authentication) {
        if (authentication.getPrincipal() instanceof AccountSessionPrincipal principal) {
            return !users.existsByUserIdAndCredentialVersionAndEmailVerifiedAtIsNotNull(
                    principal.userId(), principal.credentialVersion());
        }
        // Sessions created before credential versioning used the normalized email as their principal.
        if (authentication.getPrincipal() instanceof String email) {
            return users.findCredentialVersionByNormalizedEmail(email).orElse(-1L) != 0;
        }
        return false;
    }
}
