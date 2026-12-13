package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.unauthenticated;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.view;

/** Verifies browser account access and the persisted HTTP identity boundary for US-01. */
@AutoConfigureMockMvc
class AccountAccessControllerTest extends DatabaseTest {

    private static final String FIXTURE_PASSWORD = "sample-http-password";

    @Autowired private MockMvc mockMvc;
    @Autowired private AuthenticationService accountService;
    @Autowired private PasswordHasher passwordHasher;
    @Autowired private AuthenticatedAccountResolver accountResolver;
    @Autowired private UserRepository users;
    @Autowired private AdminService adminService;
    @Autowired private JdbcTemplate sql;

    @Test
    void registrationCreatesAnOrdinaryStudentAndSignsInWithAFreshSession() throws Exception {
        String email = "browser.student@example.test";
        MvcResult form = loadForm("/register");
        MockHttpSession beforeRegistration = sessionOf(form);
        String oldSessionId = beforeRegistration.getId();
        CsrfToken beforeAuthentication = tokenOf(form);

        MvcResult registration = mockMvc.perform(registrationForm(
                        submitForm(form, "/register"), " Browser.Student@Example.Test ", FIXTURE_PASSWORD)
                        .param("role", "ADMIN"))
                .andExpect(redirectedUrl("/"))
                .andExpect(authenticated().withUsername(email).withRoles("STUDENT"))
                .andReturn();

        MockHttpSession signedInSession = sessionOf(registration);
        assertNotEquals(oldSessionId, signedInSession.getId());
        Authentication authentication = sessionAuthentication(signedInSession);
        assertEquals(email, authentication.getName());
        assertNull(authentication.getCredentials());

        Student student = assertInstanceOf(Student.class, users.findByNormalizedEmail(email).orElseThrow());
        assertEquals("Web Student", student.getDisplayName());
        assertFalse(adminService.isAdmin(student.getUserId()));
        assertEquals(student.getUserId(), accountResolver.resolveStudentId(authentication).orElseThrow());

        mockMvc.perform(post("/logout").session(signedInSession)
                        .param(beforeAuthentication.getParameterName(), beforeAuthentication.getToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/admin").session(signedInSession))
                .andExpect(status().isForbidden())
                .andExpect(content().string(containsString("Access Denied")));
    }

    @Test
    void invalidAndDuplicateRegistrationRemainOnTheFormWithoutSigningIn() throws Exception {
        String email = "existing.web.student@example.test";
        Student existing = accountService.register("Existing Web Student", email, FIXTURE_PASSWORD,
                "Engineering", 2);
        long countBefore = users.count();
        MvcResult form = loadForm("/register");

        mockMvc.perform(registrationForm(submitForm(form, "/register"),
                        "fresh.web.student@example.test", "short"))
                .andExpect(status().isOk())
                .andExpect(view().name("register"))
                .andExpect(model().attributeExists("registrationError"))
                .andExpect(content().string(containsString("at least 8 characters")))
                .andExpect(unauthenticated());
        mockMvc.perform(registrationForm(submitForm(form, "/register"),
                        " Existing.Web.Student@Example.Test ", FIXTURE_PASSWORD))
                .andExpect(status().isOk())
                .andExpect(view().name("register"))
                .andExpect(model().attributeExists("registrationError"))
                .andExpect(content().string(containsString("already registered")))
                .andExpect(content().string(not(containsString(FIXTURE_PASSWORD))))
                .andExpect(unauthenticated());

        String overlong = "x".repeat(AuthenticationService.MAX_PASSWORD_LENGTH + 1);
        MvcResult rejected = mockMvc.perform(registrationForm(submitForm(form, "/register"),
                        "overlong.web.student@example.test", overlong))
                .andExpect(status().isOk())
                .andExpect(view().name("register"))
                .andExpect(model().attributeExists("registrationError"))
                .andExpect(model().attributeDoesNotExist("password"))
                .andExpect(content().string(containsString("at most 128 characters")))
                .andExpect(content().string(not(containsString(overlong))))
                .andExpect(unauthenticated())
                .andReturn();
        assertTrue(rejected.getModelAndView().getModel().values().stream()
                .map(String::valueOf).noneMatch(value -> value.contains(overlong)));
        assertTrue(rejected.getFlashMap().isEmpty());

        assertEquals(countBefore, users.count());
        assertEquals(existing.getUserId(), users.findByNormalizedEmail(email).orElseThrow().getUserId());
    }

    @Test
    void loginAndRegistrationRequireCsrfAndInvalidLoginsShareOneResponse() throws Exception {
        String email = "existing.login.student@example.test";
        accountService.register("Existing Login Student", email, FIXTURE_PASSWORD, "Engineering", 2);

        mockMvc.perform(post("/login").param("email", email).param("password", FIXTURE_PASSWORD))
                .andExpect(status().isForbidden())
                .andExpect(unauthenticated());
        mockMvc.perform(registrationForm(post("/register"), "csrf.student@example.test", FIXTURE_PASSWORD))
                .andExpect(status().isForbidden())
                .andExpect(unauthenticated());
        assertTrue(users.findByNormalizedEmail("csrf.student@example.test").isEmpty());

        MvcResult form = loadForm("/login");
        mockMvc.perform(post("/login").session(sessionOf(form))
                        .param(tokenOf(form).getParameterName(), "invalid-csrf-token")
                        .param("email", email).param("password", FIXTURE_PASSWORD))
                .andExpect(status().isForbidden())
                .andExpect(unauthenticated());

        assertFailedLogin(form, email, "wrong-password");
        assertFailedLogin(form, "unknown.login.student@example.test", FIXTURE_PASSWORD);
        assertFailedLogin(form, email, "x".repeat(AuthenticationService.MAX_PASSWORD_LENGTH + 1));

        mockMvc.perform(get("/login").session(sessionOf(form)).param("error", ""))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Invalid email or password.")))
                .andExpect(content().string(not(containsString(email))));
    }

    @Test
    void storedAdminCanLogInAndLogoutInvalidatesTheSession() throws Exception {
        String email = "browser.admin@example.test";
        User admin = new User("Browser Admin");
        admin.setCredentials(email, passwordHasher.hash(FIXTURE_PASSWORD));
        Long adminId = users.saveAndFlush(admin).getUserId();
        sql.update("insert into administrators values (?)", adminId);

        MvcResult form = loadForm("/login");
        String oldSessionId = sessionOf(form).getId();
        MvcResult login = mockMvc.perform(submitForm(form, "/login")
                        .param("email", " Browser.Admin@Example.Test ").param("password", FIXTURE_PASSWORD))
                .andExpect(redirectedUrl("/"))
                .andExpect(authenticated().withUsername(email).withRoles("ADMIN"))
                .andReturn();

        MockHttpSession signedInSession = sessionOf(login);
        assertNotEquals(oldSessionId, signedInSession.getId());
        Authentication authentication = sessionAuthentication(signedInSession);
        assertNull(authentication.getCredentials());
        assertTrue(accountResolver.resolveStudentId(authentication).isEmpty());

        mockMvc.perform(get("/admin").session(signedInSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Administrator Dashboard")));

        mockMvc.perform(post("/admin/clubs").session(signedInSession)
                        .param("name", "Unverified Club").param("category", "Sports")
                        .param("description", "No CSRF token"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/logout").session(signedInSession))
                .andExpect(status().isForbidden())
                .andExpect(authenticated().withUsername(email));

        MvcResult home = mockMvc.perform(get("/").session(signedInSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("action=\"/logout\"")))
                .andExpect(content().string(containsString("name=\"_csrf\"")))
                .andReturn();
        mockMvc.perform(submitForm(home, "/logout"))
                .andExpect(redirectedUrl("/login?logout"))
                .andExpect(unauthenticated());
        assertTrue(signedInSession.isInvalid());
        mockMvc.perform(get("/admin"))
                .andExpect(redirectedUrlPattern("**/login"));
    }

    @Test
    void signInSessionCarriesClubMembershipAndProtectsClubWrites() throws Exception {
        String memberEmail = "club.session.member@example.test";
        String nonmemberEmail = "club.session.visitor@example.test";
        Student member = accountService.register("Session Club Member", memberEmail, FIXTURE_PASSWORD,
                "Engineering", 2);
        Student nonmember = accountService.register("Session Club Visitor", nonmemberEmail, FIXTURE_PASSWORD,
                "Engineering", 2);
        Long clubId = sql.queryForObject("""
                insert into clubs (name, category, description)
                values ('Club Session Fixture', 'Engineering', 'Synthetic test club') returning club_id
                """, Long.class);
        String announcement = "Members-only session announcement";
        sql.update("insert into club_memberships (club_id, student_id) values (?, ?)", clubId, member.getUserId());
        sql.update("""
                insert into announcements (club_id, title, body, created_at)
                values (?, ?, 'Synthetic test announcement', localtimestamp)
                """, clubId, announcement);
        String clubPage = "/clubs/" + clubId;

        MockHttpSession memberSession = signIn(memberEmail);
        mockMvc.perform(get("/clubs").session(memberSession)).andExpect(status().isOk());
        mockMvc.perform(get(clubPage).session(memberSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(announcement)));

        mockMvc.perform(get(clubPage))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(announcement))));

        MockHttpSession nonmemberSession = signIn(nonmemberEmail);
        MvcResult visitorPage = mockMvc.perform(get(clubPage).session(nonmemberSession))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(announcement))))
                .andExpect(content().string(containsString("name=\"_csrf\"")))
                .andReturn();
        mockMvc.perform(post(clubPage + "/join").session(nonmemberSession))
                .andExpect(status().isForbidden());
        assertEquals(0, sql.queryForObject("""
                select count(*) from club_memberships where club_id = ? and student_id = ?
                """, Integer.class, clubId, nonmember.getUserId()));

        mockMvc.perform(submitForm(visitorPage, clubPage + "/join"))
                .andExpect(redirectedUrl(clubPage));
        mockMvc.perform(get(clubPage).session(nonmemberSession))
                .andExpect(content().string(containsString(announcement)));
    }

    private MockHttpSession signIn(String email) throws Exception {
        return sessionOf(mockMvc.perform(submitForm(loadForm("/login"), "/login")
                        .param("email", email).param("password", FIXTURE_PASSWORD))
                .andExpect(redirectedUrl("/"))
                .andExpect(authenticated().withUsername(email))
                .andReturn());
    }

    private void assertFailedLogin(MvcResult form, String email, String password) throws Exception {
        MvcResult rejection = mockMvc.perform(submitForm(form, "/login")
                        .param("email", email).param("password", password))
                .andExpect(redirectedUrl("/login?error"))
                .andExpect(content().string(not(containsString(password))))
                .andExpect(unauthenticated())
                .andReturn();
        assertNull(rejection.getModelAndView());
        assertTrue(rejection.getFlashMap() == null || rejection.getFlashMap().isEmpty());
    }

    private MvcResult loadForm(String path) throws Exception {
        return mockMvc.perform(get(path))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("name=\"_csrf\"")))
                .andReturn();
    }

    private static MockHttpServletRequestBuilder submitForm(MvcResult form, String path) {
        CsrfToken token = tokenOf(form);
        MockHttpSession session = sessionOf(form);
        return post(path).session(session).param(token.getParameterName(), token.getToken())
                .with(request -> {
                    request.setRequestedSessionId(session.getId());
                    request.setRequestedSessionIdValid(true);
                    return request;
                });
    }

    private static MockHttpServletRequestBuilder registrationForm(
            MockHttpServletRequestBuilder request, String email, String password) {
        return request.param("displayName", "Web Student").param("email", email)
                .param("password", password).param("department", "Engineering").param("yearOfStudy", "2");
    }

    private static CsrfToken tokenOf(MvcResult result) {
        return (CsrfToken) result.getRequest().getAttribute(CsrfToken.class.getName());
    }

    private static MockHttpSession sessionOf(MvcResult result) {
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private static Authentication sessionAuthentication(MockHttpSession session) {
        SecurityContext context = (SecurityContext) session.getAttribute(SPRING_SECURITY_CONTEXT_KEY);
        return context.getAuthentication();
    }
}
