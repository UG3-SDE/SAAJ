package edu.ukh.connect.security;

import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AuthenticationService;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

/** Authenticates stored accounts for Spring Security. */
final class AccountAuthenticationProvider implements AuthenticationProvider {
    private final AuthenticationService accounts;
    private final AdminService admins;

    AccountAuthenticationProvider(AuthenticationService accounts, AdminService admins) {
        this.accounts = accounts;
        this.admins = admins;
    }

    /** Verifies credentials and returns the stored identity with its server-assigned roles. */
    @Override
    public Authentication authenticate(Authentication authentication) {
        String email = authentication.getName();
        String password = Objects.toString(authentication.getCredentials(), "");
        User account;
        try {
            account = accounts.signIn(email, password);
        } catch (AuthenticationService.VerificationRequired ex) {
            throw new DisabledException(ex.getMessage());
        } catch (SecurityException ex) {
            throw new BadCredentialsException("Invalid email or password.");
        }

        List<GrantedAuthority> authorities = new ArrayList<>();
        if (account instanceof Student) {
            authorities.add(new SimpleGrantedAuthority("ROLE_STUDENT"));
        }
        if (admins.isAdmin(account.getUserId())) {
            authorities.add(new SimpleGrantedAuthority("ROLE_ADMIN"));
        }
        return UsernamePasswordAuthenticationToken.authenticated(
                new AccountSessionPrincipal(account.getUserId(), User.normalizeEmail(email),
                        account.getCredentialVersion()), null, authorities);
    }

    /** Supports username and password authentication tokens. */
    @Override
    public boolean supports(Class<?> authentication) {
        return UsernamePasswordAuthenticationToken.class.isAssignableFrom(authentication);
    }
}
