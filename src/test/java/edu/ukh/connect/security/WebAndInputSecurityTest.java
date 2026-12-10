package edu.ukh.connect.security;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.controller.ClubController;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies HTTP authorization, redirect safety, XSS escaping, SQLi resistance, and input boundaries.
 */
@AutoConfigureMockMvc
@Transactional
class WebAndInputSecurityTest extends DatabaseTest {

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

    @Test
    void directClubEditPostByNonLeaderReturnsForbiddenAndPreservesClub() throws Exception {
        Long adminId = createAdmin("Web Security Admin");
        Long leaderId = createStudent("Real Leader");
        Long attackerId = createStudent("Unauthorized Student");

        Club club = adminService.createClub(adminId, "Cloud Club", "Engineering", "Original description.");
        adminService.assignClubLeader(adminId, club.getClubId(), leaderId);
        entityManager.flush();

        MockHttpSession attackerSession = new MockHttpSession();
        attackerSession.setAttribute(ClubController.SESSION_STUDENT_ID, attackerId);

        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .session(attackerSession)
                        .param("name", "Defaced Club")
                        .param("description", "Unauthorized overwrite"))
                .andExpect(status().isForbidden());

        Club unchanged = clubRepository.findById(club.getClubId()).orElseThrow();
        assertEquals("Cloud Club", unchanged.getName());
        assertEquals("Original description.", unchanged.getDescription());
    }

    @Test
    void archivedClubReturnsNotFoundOnViewAndConflictOnEdit() throws Exception {
        Long adminId = createAdmin("Archive Admin");
        Long leaderId = createStudent("Archived Club Leader");

        Club club = adminService.createClub(adminId, "Legacy Club", "Movie", "Archived test club.");
        adminService.assignClubLeader(adminId, club.getClubId(), leaderId);
        assertTrue(adminService.archiveClub(adminId, club.getClubId()));
        entityManager.flush();

        MockHttpSession leaderSession = new MockHttpSession();
        leaderSession.setAttribute(ClubController.SESSION_STUDENT_ID, leaderId);

        mockMvc.perform(get("/clubs/{clubId}", club.getClubId()).session(leaderSession))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/clubs/{clubId}/edit", club.getClubId())
                        .session(leaderSession)
                        .param("name", "Revived Club")
                        .param("description", "Should fail on archived club."))
                .andExpect(status().isConflict());
    }

    @Test
    void sessionSwitcherBlocksOpenRedirectsAndNonClubTargets() throws Exception {
        Long studentId = createStudent("Redirect Tester");

        mockMvc.perform(post("/clubs/session")
                        .param("studentId", studentId.toString())
                        .param("redirectTo", "https://evil.example/phish"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs"));

        mockMvc.perform(post("/clubs/session")
                        .param("studentId", studentId.toString())
                        .param("redirectTo", "//evil.example/phish"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs"));

        mockMvc.perform(post("/clubs/session")
                        .param("studentId", studentId.toString())
                        .param("redirectTo", "/admin"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs"));
    }

    @Test
    void clubDetailEscapesScriptTagsAndSearchResistsSqlInjectionPayloads() throws Exception {
        Long adminId = createAdmin("XSS Admin");
        Long studentId = createStudent("Viewer Student");

        String xssPayload = "<script>alert('xss')</script>";
        Club club = adminService.createClub(
                adminId, "XSS Check Club", "Engineering", "Welcome " + xssPayload);
        Club archivedClub = adminService.createClub(
                adminId, "Hidden Archived Club", "Movie", "Must never leak.");
        assertTrue(adminService.archiveClub(adminId, archivedClub.getClubId()));
        entityManager.flush();

        MockHttpSession session = new MockHttpSession();
        session.setAttribute(ClubController.SESSION_STUDENT_ID, studentId);

        mockMvc.perform(get("/clubs/{clubId}", club.getClubId()).session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;")))
                .andExpect(content().string(not(containsString(xssPayload))));

        mockMvc.perform(get("/clubs")
                        .session(session)
                        .param("keyword", "' OR '1'='1' --"))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("Hidden Archived Club"))));
    }

    @Test
    void domainValidationRejectsOversizedInputsAndMalformedEmails() {
        Long adminId = createAdmin("Boundary Admin");
        Club club = adminService.createClub(adminId, "Valid Club", "Sports", "Valid description.");
        Long studentId = createStudent("Boundary Student");
        adminService.assignClubLeader(adminId, club.getClubId(), studentId);
        entityManager.flush();

        String oversizedName = "A".repeat(Club.MAX_NAME_LENGTH + 1);
        String oversizedCategory = "C".repeat(Club.MAX_CATEGORY_LENGTH + 1);
        String oversizedDescription = "D".repeat(Club.MAX_DESCRIPTION_LENGTH + 1);
        String oversizedReason = "R".repeat(AdminService.MAX_REASON_LENGTH + 1);
        String oversizedEmail = "a".repeat(245) + "@ukh.edu.krd";

        assertThrows(IllegalArgumentException.class, () -> adminService.createClub(
                adminId, oversizedName, "Sports", "Valid description."));
        assertThrows(IllegalArgumentException.class, () -> adminService.createClub(
                adminId, "Valid Club 2", oversizedCategory, "Valid description."));
        assertThrows(IllegalArgumentException.class, () -> adminService.createClub(
                adminId, "Valid Club 3", "Sports", oversizedDescription));
        assertThrows(IllegalArgumentException.class, () -> adminService.hideAnnouncement(
                adminId, 1L, oversizedReason));
        assertThrows(IllegalArgumentException.class, () -> adminService.hideAnnouncement(
                adminId, 1L, "   "));
        assertThrows(IllegalArgumentException.class, () -> User.normalizeEmail("not-an-email"));
        assertThrows(IllegalArgumentException.class, () -> User.normalizeEmail(oversizedEmail));
    }

    private Long createAdmin(String displayName) {
        User admin = userRepository.saveAndFlush(new User(displayName));
        jdbcTemplate.update("insert into administrators(user_id) values (?)", admin.getUserId());
        return admin.getUserId();
    }

    private Long createStudent(String displayName) {
        Student student = userRepository.saveAndFlush(
                new Student(displayName, "Engineering", 2, List.of("CSE301"), List.of("Web")));
        return student.getUserId();
    }
}