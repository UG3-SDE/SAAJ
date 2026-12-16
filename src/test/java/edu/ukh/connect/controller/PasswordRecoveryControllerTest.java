package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.VerifiedAccounts;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static java.util.concurrent.TimeUnit.MILLISECONDS;
import static java.util.concurrent.TimeUnit.SECONDS;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.unauthenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Exercises password recovery over real browser routes with PostgreSQL and captured test mail. */
@SpringBootTest(properties = {
        "ukh.recovery.public-base-url=https://ukh.example.test",
        "ukh.recovery.from=no-reply@example.test"
})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class PasswordRecoveryControllerTest extends DatabaseTest {
    private static final String ORIGINAL_PASSWORD = "sample-original-password";
    private static final String NEW_PASSWORD = "sample-replacement-password";
    private static final Pattern RESET_LINK = Pattern.compile(
            "https://ukh\\.example\\.test/update-password#token=([A-Za-z0-9_-]{43})");

    @Autowired private MockMvc mockMvc;
    @Autowired private AuthenticationService accounts;
    @Autowired private JdbcTemplate sql;

    @MockitoBean private JavaMailSender mailSender;

    private final BlockingQueue<SimpleMailMessage> sentMail = new LinkedBlockingQueue<>();

    @BeforeEach
    void captureMail() {
        doAnswer(invocation -> {
            sentMail.add(new SimpleMailMessage(invocation.getArgument(0, SimpleMailMessage.class)));
            return null;
        }).when(mailSender).send(any(SimpleMailMessage.class));
    }

    @Test
    void emailResetIsSingleUseAndRevokesTheOldSignInSession() throws Exception {
        String email = "reset-flow@example.test";
        Student student = register(email);
        MockHttpSession oldSession = signIn(email, ORIGINAL_PASSWORD);

        requestReset("unknown-recovery@example.test");
        requestReset("  RESET-FLOW@EXAMPLE.TEST ");
        mockMvc.perform(get("/forgot-password").param("sent", ""))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(
                        "If an account exists for that email, we will send a password reset link.")));
        String token = resetTokenFor(email);
        assertTrue(storedDigest(student.getUserId()).equals(digest(token)), "Only the token digest is stored");
        assertTrue(sentMail.poll(250, MILLISECONDS) == null, "Unknown addresses must receive no reset mail");

        mockMvc.perform(reset(token).param("confirmPassword", "different-confirmation").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(model().attributeExists("resetError"))
                .andExpect(model().attributeDoesNotExist("password", "confirmPassword"));
        mockMvc.perform(reset(token).param("confirmPassword", NEW_PASSWORD).with(csrf()))
                .andExpect(redirectedUrl("/login?reset"))
                .andExpect(unauthenticated());

        assertEquals(0, sql.queryForObject(
                "select count(*) from password_recovery where user_id = ?", Integer.class, student.getUserId()));
        mockMvc.perform(reset(token).param("confirmPassword", NEW_PASSWORD).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(model().attributeExists("resetError"));
        mockMvc.perform(get("/groups/new").session(oldSession))
                .andExpect(redirectedUrlPattern("**/login"))
                .andExpect(unauthenticated());
        mockMvc.perform(login(email, ORIGINAL_PASSWORD))
                .andExpect(redirectedUrl("/login?error"))
                .andExpect(unauthenticated());
        signIn(email, NEW_PASSWORD);
    }

    @Test
    void resendHonorsCooldownAndReplacesTheOlderLink() throws Exception {
        String email = "reset-resend@example.test";
        Long userId = register(email).getUserId();

        requestReset(email);
        String previousToken = resetTokenFor(email);
        requestReset(email);
        assertTrue(storedDigest(userId).equals(digest(previousToken)), "The active token survives a rapid resend");
        assertTrue(sentMail.poll(250, MILLISECONDS) == null, "A rapid resend must not send another email");

        sql.update("update password_recovery set requested_at = now() - interval '2 minutes' where user_id = ?", userId);
        requestReset(email);
        String currentToken = resetTokenFor(email);
        assertFalse(previousToken.equals(currentToken));
        mockMvc.perform(reset(previousToken).param("confirmPassword", NEW_PASSWORD).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(model().attributeExists("resetError"));

        sql.update("""
                update password_recovery
                set requested_at = now() - interval '21 minutes', expires_at = now() - interval '1 minute'
                where user_id = ?
                """, userId);
        mockMvc.perform(reset(currentToken).param("confirmPassword", NEW_PASSWORD).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(model().attributeExists("resetError"));
        signIn(email, ORIGINAL_PASSWORD);
    }

    @Test
    void recoveryRequiresCsrfAndConcurrentRedemptionsChangeThePasswordOnce() throws Exception {
        String email = "reset-concurrent@example.test";
        Long userId = register(email).getUserId();

        mockMvc.perform(post("/forgot-password").param("email", email)).andExpect(status().isForbidden());
        mockMvc.perform(get("/update-password"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("Referrer-Policy", "no-referrer"));

        requestReset(email);
        String token = resetTokenFor(email);
        mockMvc.perform(reset(token).param("confirmPassword", NEW_PASSWORD)).andExpect(status().isForbidden());

        CyclicBarrier barrier = new CyclicBarrier(2);
        Callable<Integer> submit = () -> {
            barrier.await(15, SECONDS);
            return mockMvc.perform(reset(token).param("confirmPassword", NEW_PASSWORD).with(csrf()))
                    .andReturn().getResponse().getStatus();
        };
        try (var requests = Executors.newFixedThreadPool(2)) {
            var first = requests.submit(submit);
            var second = requests.submit(submit);
            assertEquals(List.of(200, 302), Stream.of(first.get(20, SECONDS), second.get(20, SECONDS))
                    .sorted().toList());
        }

        assertEquals(1L, sql.queryForObject(
                "select credential_version from accounts where user_id = ?", Long.class, userId));
        signIn(email, NEW_PASSWORD);
    }

    private Student register(String email) {
        return VerifiedAccounts.register(accounts, "Recovery Test Student", email, ORIGINAL_PASSWORD, "Science", 2);
    }

    private void requestReset(String email) throws Exception {
        mockMvc.perform(post("/forgot-password").param("email", email).with(csrf()))
                .andExpect(redirectedUrl("/forgot-password?sent"));
    }

    private String resetTokenFor(String email) throws InterruptedException {
        SimpleMailMessage message = sentMail.poll(10, SECONDS);
        assertNotNull(message, "The application's mail sender should receive a reset message");
        assertArrayEquals(new String[] {email}, message.getTo());
        assertEquals("no-reply@example.test", message.getFrom());
        assertNotNull(message.getText());
        var matcher = RESET_LINK.matcher(message.getText());
        assertTrue(matcher.find(), "The link must use the configured HTTPS origin and a fragment token");
        return matcher.group(1);
    }

    private String storedDigest(Long userId) {
        return sql.queryForObject("select token_digest from password_recovery where user_id = ?", String.class, userId);
    }

    private static String digest(String token) throws Exception {
        byte[] value = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII));
        return HexFormat.of().formatHex(value);
    }

    private MockHttpSession signIn(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(login(email, password))
                .andExpect(redirectedUrl("/"))
                .andExpect(authenticated().withUsername(email))
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private static MockHttpServletRequestBuilder login(String email, String password) {
        return post("/login").param("email", email).param("password", password).with(csrf());
    }

    private static MockHttpServletRequestBuilder reset(String token) {
        return post("/update-password").param("token", token).param("password", NEW_PASSWORD);
    }
}
