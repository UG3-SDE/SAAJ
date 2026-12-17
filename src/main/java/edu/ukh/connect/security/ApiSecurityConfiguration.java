package edu.ukh.connect.security;

import edu.ukh.connect.repository.UserRepository;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

/** Configures REST API and React SPA security chains backed by SAAJ's authoritative authentication layer. */
@Configuration(proxyBeanMethods = false)
public class ApiSecurityConfiguration {

    @Bean
    @Order(1)
    SecurityFilterChain apiSecurityFilterChain(HttpSecurity http, AuthenticationManager authenticationManager,
            SecurityContextRepository securityContexts, HttpSessionCsrfTokenRepository csrfTokens,
            UserRepository users) throws Exception {
        CsrfTokenRequestAttributeHandler requestHandler = new CsrfTokenRequestAttributeHandler();
        requestHandler.setCsrfRequestAttributeName(null);

        return http
                .securityMatcher("/api/**")
                .authenticationManager(authenticationManager)
                .securityContext(context -> context.securityContextRepository(securityContexts))
                .addFilterAfter(new AccountSessionFilter(users, securityContexts), SecurityContextHolderFilter.class)
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokens)
                        .csrfTokenRequestHandler(requestHandler))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/api/auth/verification").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login",
                                "/api/auth/verification/request", "/api/auth/verification/resend",
                                "/api/auth/verification/verify", "/api/auth/verification/activate",
                                "/api/auth/recovery", "/api/auth/reset").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, ex) ->
                                writeProblem(response, HttpServletResponse.SC_UNAUTHORIZED, "Unauthorized",
                                        "Sign in to continue."))
                        .accessDeniedHandler((request, response, ex) ->
                                writeProblem(response, HttpServletResponse.SC_FORBIDDEN, "Forbidden",
                                        "Access denied or invalid CSRF token.")))
                .build();
    }

    @Bean
    @Order(2)
    @ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "spa", matchIfMissing = true)
    SecurityFilterChain spaSecurityFilterChain(HttpSecurity http, SecurityContextRepository securityContexts,
            UserRepository users) throws Exception {
        return http
                .securityMatcher("/**")
                .securityContext(context -> context.securityContextRepository(securityContexts))
                .addFilterAfter(new AccountSessionFilter(users, securityContexts), SecurityContextHolderFilter.class)
                .csrf(csrf -> csrf.disable())
                .authorizeHttpRequests(requests -> requests.anyRequest().permitAll())
                .build();
    }

    private static void writeProblem(HttpServletResponse response, int status, String title, String detail)
            throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getWriter().write("{\"type\":\"about:blank\",\"title\":\"" + title + "\",\"status\":" + status
                + ",\"detail\":\"" + detail + "\"}");
    }
}
