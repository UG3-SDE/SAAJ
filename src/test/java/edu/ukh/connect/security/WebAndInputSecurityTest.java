package edu.ukh.connect.security;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import jakarta.persistence.EntityManager;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.anyOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies HTTP authorization, CSRF enforcement, principal trust, XSS escaping, SQLi resistance, and input boundaries.
 */
@AutoConfigureMockMvc
@Transactional
class WebAndInputSecurityTest extends DatabaseTest {

    private static final String TEST_PASSWORD_HASH =
            "pbkdf2$210000$syntheticSaltValue0000000000000000$syntheticHashValue0000000000000000";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubRepository clubRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    private record AuthenticatedAccount(Long id, String email, Authentication auth) {
        RequestPostProcessor authenticated() {
            return authentication(auth);
        }
    }

    @Test
    void directClubEditPostByNonLeaderReturnsForbiddenAndPreservesClub() throws Exception {
        AuthenticatedAccount admin = createAdmin("Web Security Admin");
        AuthenticatedAccount leader = createStudent("Real Leader");
        AuthenticatedAccount attacker = createStudent("Unauthorized Student");

        Club club = adminService.createClub(admin.id(), "Cloud Club", "Engineering", "Original description.");
        adminService.assignClubLeader(admin.id(), club.getClubId(), leader.id());
        entityManager.flush();

        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .with(attacker.authenticated())
                        .with(csrf())
                        .param("name", "Defaced Club")
                        .param("description", "Unauthorized overwrite"))
                .andExpect(status().isForbidden());

        Club unchanged = clubRepository.findById(club.getClubId()).orElseThrow();
        assertEquals("Cloud Club", unchanged.getName());
        assertEquals("Original description.", unchanged.getDescription());
    }

    @Test
    void archivedClubReturnsNotFoundOnViewAndConflictOnEdit() throws Exception {
        AuthenticatedAccount admin = createAdmin("Archive Admin");
        AuthenticatedAccount leader = createStudent("Archived Club Leader");

        Club club = adminService.createClub(admin.id(), "Legacy Club", "Movie", "Archived test club.");
        adminService.assignClubLeader(admin.id(), club.getClubId(), leader.id());
        assertTrue(adminService.archiveClub(admin.id(), club.getClubId()));
        entityManager.flush();

        mockMvc.perform(get("/clubs/{clubId}", club.getClubId())
                        .with(leader.authenticated()))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .with(leader.authenticated())
                        .with(csrf())
                        .param("name", "Revived Club")
                        .param("description", "Should fail on archived club."))
                .andExpect(status().isConflict());
    }

    @Test
    void clubPostRoutesRequireCsrfAndAuthenticatedStudentAndRejectSessionSwitcher() throws Exception {
        AuthenticatedAccount admin = createAdmin("Policy Admin");
        AuthenticatedAccount leader = createStudent("Target Leader");
        Club club = adminService.createClub(admin.id(), "Cyber Club", "Engineering", "Protected club.");
        adminService.assignClubLeader(admin.id(), club.getClubId(), leader.id());
        entityManager.flush();

        mockMvc.perform(post("/clubs/session")
                        .with(leader.authenticated())
                        .with(csrf())
                        .param("studentId", leader.id().toString())
                        .param("redirectTo", "/clubs"))
                .andExpect(status().is(anyOf(is(404), is(405))));

        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .with(leader.authenticated())
                        .param("name", "Missing CSRF Edit")
                        .param("description", "Must fail without CSRF token"))
                .andExpect(status().isForbidden());

        MockHttpSession forgedSession = new MockHttpSession();
        forgedSession.setAttribute("currentStudentId", leader.id());

        mockMvc.perform(post("/clubs/{clubId}/join", club.getClubId())
                        .session(forgedSession)
                        .with(csrf()))
                .andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(post("/clubs/{clubId}/leave", club.getClubId())
                        .session(forgedSession)
                        .with(csrf()))
                .andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .session(forgedSession)
                        .with(csrf())
                        .param("name", "Forged Session Edit")
                        .param("description", "Must fail without trusted authentication"))
                .andExpect(redirectedUrlPattern("**/login"));

        Authentication anonymousToken = new AnonymousAuthenticationToken(
                "anon-key", leader.email(), List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS")));
        Authentication unauthenticatedToken = UsernamePasswordAuthenticationToken.unauthenticated(
                leader.email(), null);

        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .with(authentication(anonymousToken))
                        .with(csrf())
                        .param("name", "Anon Edit").param("description", "Must fail"))
                .andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .with(authentication(unauthenticatedToken))
                        .with(csrf())
                        .param("name", "Unauth Edit").param("description", "Must fail"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/clubs/{clubId}/join", club.getClubId())
                        .with(admin.authenticated())
                        .with(csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    void clubDetailEscapesScriptTagsAndSearchResistsSqlInjectionPayloads() throws Exception {
        AuthenticatedAccount admin = createAdmin("XSS Admin");
        AuthenticatedAccount student = createStudent("Viewer Student");

        String xssPayload = "<script>alert('xss')</script>";
        Club club = adminService.createClub(
                admin.id(), "XSS Check Club", "Engineering", "Welcome " + xssPayload);
        Club archivedClub = adminService.createClub(
                admin.id(), "Hidden Archived Club", "Movie", "Must never leak.");
        assertTrue(adminService.archiveClub(admin.id(), archivedClub.getClubId()));
        entityManager.flush();

        mockMvc.perform(get("/clubs/{clubId}", club.getClubId())
                        .with(student.authenticated()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;")))
                .andExpect(content().string(not(containsString(xssPayload))));

        mockMvc.perform(get("/clubs")
                        .with(student.authenticated())
                        .param("keyword", "' OR '1'='1' --"))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("Hidden Archived Club"))));
    }

    @Test
    void domainValidationRejectsOversizedInputsAndMalformedEmails() {
        AuthenticatedAccount admin = createAdmin("Boundary Admin");
        Club club = adminService.createClub(admin.id(), "Valid Club", "Sports", "Valid description.");
        AuthenticatedAccount student = createStudent("Boundary Student");
        adminService.assignClubLeader(admin.id(), club.getClubId(), student.id());
        entityManager.flush();

        String oversizedName = "A".repeat(Club.MAX_NAME_LENGTH + 1);
        String oversizedCategory = "C".repeat(Club.MAX_CATEGORY_LENGTH + 1);
        String oversizedDescription = "D".repeat(Club.MAX_DESCRIPTION_LENGTH + 1);
        String oversizedReason = "R".repeat(AdminService.MAX_REASON_LENGTH + 1);
        String oversizedEmail = "a".repeat(245) + "@ukh.edu.krd";

        assertThrows(IllegalArgumentException.class, () -> adminService.createClub(
                admin.id(), oversizedName, "Sports", "Valid description."));
        assertThrows(IllegalArgumentException.class, () -> adminService.createClub(
                admin.id(), "Valid Club 2", oversizedCategory, "Valid description."));
        assertThrows(IllegalArgumentException.class, () -> adminService.createClub(
                admin.id(), "Valid Club 3", "Sports", oversizedDescription));
        assertThrows(IllegalArgumentException.class, () -> adminService.hideAnnouncement(
                admin.id(), 1L, oversizedReason));
        assertThrows(IllegalArgumentException.class, () -> adminService.hideAnnouncement(
                admin.id(), 1L, "   "));
        assertThrows(IllegalArgumentException.class, () -> User.normalizeEmail("not-an-email"));
        assertThrows(IllegalArgumentException.class, () -> User.normalizeEmail(oversizedEmail));
    }

    private AuthenticatedAccount createAdmin(String displayName) {
        User admin = userRepository.saveAndFlush(new User(displayName));
        String email = "web.admin." + admin.getUserId() + "@ukh.edu.krd";
        jdbcTemplate.update("insert into administrators(user_id) values (?)", admin.getUserId());
        jdbcTemplate.update("update accounts set email = ?, password_hash = ?, email_verified_at = now() where user_id = ?",
                email, TEST_PASSWORD_HASH, admin.getUserId());
        entityManager.flush();
        entityManager.clear();
        return new AuthenticatedAccount(
                admin.getUserId(),
                email,
                UsernamePasswordAuthenticationToken.authenticated(
                        email, null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    private AuthenticatedAccount createStudent(String displayName) {
        Student student = userRepository.saveAndFlush(
                new Student(displayName, "Engineering", 2, List.of("CSE301"), List.of("Web")));
        String email = "web.student." + student.getUserId() + "@ukh.edu.krd";
        jdbcTemplate.update("update accounts set email = ?, password_hash = ?, email_verified_at = now() where user_id = ?",
                email, TEST_PASSWORD_HASH, student.getUserId());
        entityManager.flush();
        entityManager.clear();
        return new AuthenticatedAccount(
                student.getUserId(),
                email,
                UsernamePasswordAuthenticationToken.authenticated(
                        email, null, List.of(new SimpleGrantedAuthority("ROLE_STUDENT"))));
    }
}