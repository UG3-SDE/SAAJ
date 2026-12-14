package edu.ukh.connect.security;

import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AuthenticationService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.DelegatingSecurityContextRepository;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

/** Configures authenticated browser sessions for account, dashboard, admin, club, and study-group pages. */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
public class AccountSecurityConfiguration {
    @Bean
    AuthenticationManager accountAuthenticationManager(AuthenticationService accounts, AdminService admins) {
        return new ProviderManager(new AccountAuthenticationProvider(accounts, admins));
    }

    @Bean
    SecurityContextRepository accountSecurityContexts() {
        return new DelegatingSecurityContextRepository(
                new RequestAttributeSecurityContextRepository(), new HttpSessionSecurityContextRepository());
    }

    @Bean
    HttpSessionCsrfTokenRepository accountCsrfTokens() {
        return new HttpSessionCsrfTokenRepository();
    }

    @Bean
    @Order(2)
    @ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "thymeleaf")
    SecurityFilterChain accountSecurityFilterChain(HttpSecurity http, AuthenticationManager authenticationManager,
            SecurityContextRepository securityContexts, HttpSessionCsrfTokenRepository csrfTokens,
            UserRepository users) throws Exception {
        return http
                .securityMatcher("/", "/about", "/login", "/register", "/logout",
                        "/forgot-password", "/update-password", "/admin", "/admin/**", "/clubs", "/clubs/**",
                        "/groups", "/groups/**", "/dashboard", "/students/**")
                .authenticationManager(authenticationManager)
                .securityContext(context -> context.securityContextRepository(securityContexts))
                .addFilterAfter(new AccountSessionFilter(users, securityContexts), SecurityContextHolderFilter.class)
                .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers("/admin", "/admin/**", "/groups/new", "/dashboard", "/students/**")
                                .authenticated()
                        .requestMatchers(HttpMethod.POST, "/clubs/**", "/groups", "/groups/**").authenticated()
                        .anyRequest().permitAll())
                .formLogin(login -> login.loginPage("/login")
                        .usernameParameter("email")
                        .defaultSuccessUrl("/", true)
                        .failureUrl("/login?error"))
                .logout(logout -> logout.logoutSuccessUrl("/login?logout"))
                .build();
    }
}
