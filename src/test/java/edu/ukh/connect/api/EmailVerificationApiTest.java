package edu.ukh.connect.api;

import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.VerifiedAccounts;
import edu.ukh.connect.service.VerificationMailDelivery;
import edu.ukh.connect.service.EmailVerificationService;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Exercises verification over the real session, CSRF and PostgreSQL paths, replacing only mail delivery. */
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@TestPropertySource(properties = "ukh.ui.mode=spa")
class EmailVerificationApiTest extends DatabaseTest {
    private static final String VERIFICATION = "/api/auth/verification";
    private static final String REGISTER = "/api/auth/register";
    private static final String PASSWORD = "sample-registration-password";
    private static final AtomicInteger CLIENTS = new AtomicInteger();

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate sql;
    @Autowired private AuthenticationService accounts;
    @Autowired private EmailVerificationService verification;
    @MockitoBean private VerificationMailDelivery mail;

    // Keep per-client limits realistic within a test and independent of test execution order.
    private final String client = "192.0.2." + CLIENTS.incrementAndGet();
    private final MockHttpSession session = new MockHttpSession();

    @Test
    void requiresCsrfAndAnExactUniversityDomainBeforeDelivery() throws Exception {
        mvc.perform(post(VERIFICATION + "/request").session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("email", "example@ukh.edu.krd"))))
                .andExpect(status().isForbidden());
        for (String email : new String[]{"example@gmail.com", "example@student.ukh.edu.krd",
                "example@ukh.edu.krd.invalid", "example@notukh.edu.krd", "bad@@ukh.edu.krd"}) {
            submit(session, VERIFICATION + "/request", Map.of("email", email)).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(mail);
        mvc.perform(get(VERIFICATION).session(session)).andExpect(jsonPath("$.step").value("EMAIL"));
    }

    @Test
    void requiresVerificationInTheOriginalSessionBeforeCreatingAnAccount() throws Exception {
        String email = "owner@ukh.edu.krd";
        Map<String, String> direct = Map.of("email", email, "displayName", "Owner", "password", PASSWORD);
        submit(session, REGISTER, direct).andExpect(status().isBadRequest());
        String flow = request(" Owner@UKH.EDU.KRD ");
        String code = deliveredCode(email);
        assertTrue(sql.queryForObject("select octet_length(code_digest) > 6 from email_verifications where email = ?",
                Boolean.class, email));
        mvc.perform(get(VERIFICATION).session(session))
                .andExpect(jsonPath("$.step").value("CODE"))
                .andExpect(jsonPath("$.flowId").value(flow))
                .andExpect(jsonPath("$.maskedEmail").value(not(email)))
                .andExpect(jsonPath("$.code").doesNotExist());
        submit(session, REGISTER, profile(flow)).andExpect(status().isBadRequest());
        submit(session, VERIFICATION + "/verify", Map.of("code", code)).andExpect(status().isBadRequest());
        submit(session, VERIFICATION + "/verify", Map.of("code", code, "flowId", "wrong"))
                .andExpect(status().isBadRequest());
        MockHttpSession other = new MockHttpSession();
        submit(other, VERIFICATION + "/verify", Map.of("code", code, "flowId", flow))
                .andExpect(status().isBadRequest());

        String proof = flowId(check(flow, code).andExpect(status().isOk())
                .andExpect(jsonPath("$.step").value("REGISTER")));
        assertTrue(sql.queryForObject("select code_digest is null from email_verifications where email = ?",
                Boolean.class, email));
        mvc.perform(get("/api/auth/session").session(session)).andExpect(status().isUnauthorized());
        submit(other, REGISTER, profile(proof)).andExpect(status().isBadRequest());
        assertFalse(hasAccount(email));

        String before = session.getId();
        submit(session, REGISTER, profile(proof))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.admin").value(false))
                .andExpect(jsonPath("$.leader").value(false));
        assertNotEquals(before, session.getId());
        assertTrue(isVerified(email));
        mvc.perform(get("/api/profiles/me").session(session)).andExpect(jsonPath("$.email").value(email));
    }

    @Test
    void switchingAddressesInvalidatesThePriorFlow() throws Exception {
        String old = request("first@ukh.edu.krd");
        String code = deliveredCode("first@ukh.edu.krd");
        String next = request("other@ukh.edu.krd");
        assertNotEquals(old, next);
        check(old, code).andExpect(status().isBadRequest());
        String proof = flowId(check(next, deliveredCode("other@ukh.edu.krd"))
                .andExpect(jsonPath("$.step").value("REGISTER")));
        submit(session, REGISTER, Map.of("flowId", proof, "displayName", "Owner", "password", PASSWORD,
                "email", "first@ukh.edu.krd")).andExpect(status().isBadRequest());
        assertFalse(hasAccount("first@ukh.edu.krd"));
        assertFalse(hasAccount("other@ukh.edu.krd"));
    }

    @Test
    void fiveFailedAttemptsBlockEvenTheRightCode() throws Exception {
        String email = "attempts@ukh.edu.krd";
        String flow = request(email);
        String code = deliveredCode(email);
        String wrong = code.equals("000000") ? "000001" : "000000";
        for (int i = 0; i < 5; i++) {
            check(flow, wrong).andExpect(status().isBadRequest());
        }
        check(flow, code).andExpect(status().isBadRequest());
        assertFalse(hasAccount(email));
    }

    @Test
    void resendHasACooldownAndReplacesThePreviousCode() throws Exception {
        String email = "resend@ukh.edu.krd";
        String flow = request(email);
        String previous = deliveredCode(email);
        submit(session, VERIFICATION + "/resend", Map.of("flowId", flow))
                .andExpect(status().isTooManyRequests());
        submit(new MockHttpSession(), VERIFICATION + "/request", Map.of("email", email))
                .andExpect(status().isTooManyRequests());
        verifyNoInteractions(mail);
        sql.update("update email_verifications set sent_at = now() - interval '2 minutes' where email = ?", email);
        String next = flowId(submit(session, VERIFICATION + "/resend", Map.of("flowId", flow))
                .andExpect(status().isOk()).andExpect(jsonPath("$.step").value("CODE")));
        String replacement = deliveredCode(email);
        assertNotEquals(flow, next);
        check(flow, previous).andExpect(status().isBadRequest());
        // Random codes can coincide. In that case the changed flow is the distinguishing factor.
        if (!replacement.equals(previous)) {
            check(next, previous).andExpect(status().isBadRequest());
        }
        check(next, replacement).andExpect(status().isOk()).andExpect(jsonPath("$.step").value("REGISTER"));
        check(next, replacement).andExpect(status().isBadRequest());
    }

    @Test
    void registrationPermissionExpiresEvenAfterACorrectCode() throws Exception {
        String email = "unfinished@ukh.edu.krd";
        String flow = request(email);
        String proof = flowId(check(flow, deliveredCode(email)).andExpect(jsonPath("$.step").value("REGISTER")));
        sql.update("update email_verifications set expires_at = now() - interval '1 second' where email = ?", email);
        submit(session, REGISTER, profile(proof)).andExpect(status().isBadRequest());
        assertFalse(hasAccount(email));
        mvc.perform(get(VERIFICATION).session(session)).andExpect(jsonPath("$.step").value("EMAIL"));
    }

    @Test
    void expiredCodeCannotCreateAnAccount() throws Exception {
        String email = "expired@ukh.edu.krd";
        String flow = request(email);
        sql.update("""
                update email_verifications set sent_at = now() - interval '11 minutes',
                  expires_at = now() - interval '1 minute' where email = ?
                """, email);
        check(flow, deliveredCode(email)).andExpect(status().isBadRequest());
        submit(session, REGISTER, profile(flow)).andExpect(status().isBadRequest());
        assertFalse(hasAccount(email));
    }

    @Test
    void aDeliveryFailureInvalidatesTheCodeAndAllowsRetryAfterCooldown() throws Exception {
        String email = "delivery@ukh.edu.krd";
        doThrow(new MailSendException("Mail unavailable")).doNothing().when(mail).send(eq(email), anyString());
        submit(session, VERIFICATION + "/request", Map.of("email", email)).andExpect(status().isServiceUnavailable());
        deliveredCode(email);
        assertFalse(sql.queryForObject("""
                select exists(select 1 from email_verifications where email = ? and expires_at > now())
                """, Boolean.class, email));
        mvc.perform(get("/api/auth/session").session(session)).andExpect(status().isUnauthorized());
        assertFalse(hasAccount(email));
        sql.update("update email_verifications set sent_at = now() - interval '2 minutes' where email = ?", email);
        String next = request(email);
        check(next, deliveredCode(email)).andExpect(jsonPath("$.step").value("REGISTER"));
    }

    @Test
    void aVerifiedEmailCannotBeRegisteredTwice() throws Exception {
        String email = "duplicate@ukh.edu.krd";
        VerifiedAccounts.register(accounts, "Original", email, PASSWORD, "Science", 2);
        String flow = request(email);
        check(flow, deliveredCode(email)).andExpect(status().isOk()).andExpect(jsonPath("$.step").value("LOGIN"));
        submit(session, REGISTER, profile(flow)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/auth/session").session(session)).andExpect(status().isUnauthorized());
        assertEquals("Original", sql.queryForObject("select display_name from accounts where email = ?", String.class, email));
    }

    @Test
    void aLegacyAccountRequiresBothItsMailboxAndItsExistingPassword() throws Exception {
        String email = "legacy@ukh.edu.krd";
        Long id = VerifiedAccounts.register(accounts, "Existing", email, PASSWORD, "Science", 2).getUserId();
        MockHttpSession oldSession = new MockHttpSession();
        submit(oldSession, "/api/auth/login", Map.of("email", email, "password", PASSWORD))
                .andExpect(status().isOk());
        sql.update("update accounts set email_verified_at = null where user_id = ?", id);
        mvc.perform(get("/api/auth/session").session(oldSession)).andExpect(status().isUnauthorized());
        submit(session, "/api/auth/login", Map.of("email", email, "password", PASSWORD))
                .andExpect(status().isForbidden());
        String flow = request(email);
        String proof = flowId(check(flow, deliveredCode(email)).andExpect(status().isOk())
                .andExpect(jsonPath("$.step").value("EXISTING")));
        assertFalse(isVerified(email));
        mvc.perform(get("/api/auth/session").session(session)).andExpect(status().isUnauthorized());
        submit(session, VERIFICATION + "/activate", Map.of("flowId", proof, "password", "wrong-password"))
                .andExpect(status().is4xxClientError());
        assertFalse(isVerified(email));
        submit(session, VERIFICATION + "/activate", Map.of("flowId", proof, "password", PASSWORD))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.displayName").value("Existing"));
        assertTrue(isVerified(email));
    }

    @Test
    void onlyOneParallelVerificationAndCompletionCanSucceed() throws Exception {
        String email = "parallel@ukh.edu.krd";
        String flow = request(email);
        String code = deliveredCode(email);
        // Separate servlet requests share the browser session, as with a double submission.
        assertOneWinner(() -> verification.verify(code, flow, sameBrowser()));
        assertOneWinner(() -> verification.register("Parallel", PASSWORD, "Engineering", 1, flow, sameBrowser()));
        assertTrue(isVerified(email));
        assertEquals(1, sql.queryForObject("select count(*) from accounts where email = ?", Integer.class, email));
        assertEquals(0, sql.queryForObject("select count(*) from email_verifications where email = ?", Integer.class, email));
    }

    @Test
    void aNewBrowserCannotResetTheHourlySendBudget() throws Exception {
        String email = "budget@ukh.edu.krd";
        request(email);
        deliveredCode(email);
        sql.update("update email_verifications set sends = 5, sent_at = now() - interval '2 minutes' where email = ?", email);
        submit(new MockHttpSession(), VERIFICATION + "/request", Map.of("email", email))
                .andExpect(status().isTooManyRequests());
        verifyNoInteractions(mail);
    }

    @Test
    void unverifiedAccountCannotBeReclaimedThroughAResetLink() throws Exception {
        String email = "disputed@ukh.edu.krd";
        Long id = VerifiedAccounts.register(accounts, "Original", email, PASSWORD, "Science", 2).getUserId();
        sql.update("update accounts set email_verified_at = null where user_id = ?", id);
        submit(session, "/api/auth/recovery", Map.of("email", email)).andExpect(status().isAccepted());
        assertEquals(0, sql.queryForObject("select count(*) from password_recovery where user_id = ?", Integer.class, id));
        assertFalse(isVerified(email));
    }

    private MockHttpServletRequest sameBrowser() {
        var request = new MockHttpServletRequest();
        request.setSession(session);
        return request;
    }

    private static void assertOneWinner(Callable<?> action) throws Exception {
        CyclicBarrier start = new CyclicBarrier(2);
        Callable<Boolean> contender = () -> {
            start.await(10, TimeUnit.SECONDS);
            try {
                action.call();
                return true;
            } catch (IllegalArgumentException rejected) {
                return false;
            }
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(contender);
            var second = executor.submit(contender);
            assertNotEquals(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
        }
    }

    private String request(String email) throws Exception {
        return flowId(submit(session, VERIFICATION + "/request", Map.of("email", email))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.step").value("CODE"))
                .andExpect(jsonPath("$.resendSeconds").value(greaterThan(0)))
                .andExpect(jsonPath("$.expiresSeconds").value(greaterThan(0))));
    }

    private String deliveredCode(String email) {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq(email), code.capture());
        clearInvocations(mail);
        assertTrue(code.getValue().matches("[0-9]{6}"));
        return code.getValue();
    }

    private String flowId(ResultActions actions) throws Exception {
        return body(actions).required("flowId").asText();
    }

    private ResultActions check(String flow, String code) throws Exception {
        return submit(session, VERIFICATION + "/verify", Map.of("flowId", flow, "code", code));
    }

    private Map<String, String> profile(String flow) {
        return Map.of("flowId", flow, "displayName", "Owner", "password", PASSWORD);
    }

    private ResultActions submit(MockHttpSession browser, String path, Map<String, String> payload) throws Exception {
        String csrf = body(mvc.perform(get("/api/auth/csrf").session(browser))).required("token").asText();
        return mvc.perform(post(path).session(browser).with(request -> {
            request.setRemoteAddr(client);
            return request;
        }).header("X-CSRF-TOKEN", csrf).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(payload)));
    }

    private JsonNode body(ResultActions actions) throws Exception {
        return json.readTree(actions.andReturn().getResponse().getContentAsString());
    }

    private boolean hasAccount(String email) {
        return sql.queryForObject("select exists(select 1 from accounts where email = ?)", Boolean.class, email);
    }

    private boolean isVerified(String email) {
        return sql.queryForObject("select email_verified_at is not null from accounts where email = ?", Boolean.class, email);
    }
}
