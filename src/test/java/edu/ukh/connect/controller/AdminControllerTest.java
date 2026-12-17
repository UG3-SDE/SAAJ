package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests administrator dashboard governance, moderation, and backend authorization (US-13, US-14, NFR-06). */
@AutoConfigureMockMvc
class AdminControllerTest extends DatabaseTest {

    private static final int GROUP_CAPACITY = 5;
    private static final int DAYS_AHEAD = 3;
    private static final int ONE_PARTICIPANT = 1;

    @Autowired private MockMvc mockMvc;
    @Autowired private AdminService adminService;
    @Autowired private ClubService clubService;
    @Autowired private GroupService groupService;
    @Autowired private AnnouncementRepository announcementRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private JdbcTemplate sql;

    private Long createStudent(String name) {
        return createAccount(new Student(name, "Engineering", 2, List.of(), List.of()));
    }

    private Long createAdmin(String name) {
        Long id = createAccount(new User(name));
        sql.update("insert into administrators values (?)", id);
        return id;
    }

    private Long createAccount(User account) {
        String email = account.getDisplayName().toLowerCase(Locale.ROOT).replace(' ', '.') + "@example.test";
        account.setCredentials(email, "unused-test-hash");
        account.markEmailVerified();
        return userRepository.saveAndFlush(account).getUserId();
    }

    private RequestPostProcessor authenticatedAs(Long userId) {
        String email = sql.queryForObject("select email from accounts where user_id = ?", String.class, userId);
        return authentication(UsernamePasswordAuthenticationToken.authenticated(email, null, List.of()));
    }

    @Test
    void anonymousDashboardAndMutationRequestsRequireSignIn() throws Exception {
        MockHttpSession freshSession = new MockHttpSession();

        mockMvc.perform(get("/admin").session(freshSession))
                .andExpect(redirectedUrlPattern("**/login"));
        assertNull(freshSession.getAttribute(SPRING_SECURITY_CONTEXT_KEY));

        mockMvc.perform(post("/admin/clubs")
                        .session(freshSession)
                        .param("name", "Anonymous Club").param("category", "Sports")
                        .param("description", "Unauthenticated attempt"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/admin/clubs")
                        .session(freshSession).with(csrf())
                        .param("name", "Anonymous Club").param("category", "Sports")
                        .param("description", "Unauthenticated attempt"))
                .andExpect(redirectedUrlPattern("**/login"));

        mockMvc.perform(post("/admin/announcements/1/hide")
                        .session(freshSession).with(csrf())
                        .param("reason", "Anonymous hide"))
                .andExpect(redirectedUrlPattern("**/login"));

        mockMvc.perform(post("/admin/groups/1/cancel")
                        .session(freshSession).with(csrf())
                        .param("reason", "Anonymous cancel"))
                .andExpect(redirectedUrlPattern("**/login"));
        assertNull(freshSession.getAttribute(SPRING_SECURITY_CONTEXT_KEY));
    }

    @Test
    void identitySwitchingAndBrowserSuppliedAccountIdsCannotGrantAdminAccess() throws Exception {
        Long adminId = createAdmin("Protected Admin");
        Long studentId = createStudent("Standard Student");

        mockMvc.perform(post("/admin/session")
                        .with(authenticatedAs(studentId)).with(csrf())
                        .param("userId", String.valueOf(adminId)))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/admin")
                        .with(authenticatedAs(studentId))
                        .param("userId", String.valueOf(adminId)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/admin/clubs")
                        .with(authenticatedAs(studentId)).with(csrf())
                        .param("userId", String.valueOf(adminId))
                        .param("name", "Spoofed Club").param("category", "Sports")
                        .param("description", "Attempted privilege escalation"))
                .andExpect(status().isForbidden());

        MockHttpSession forgedSession = new MockHttpSession();
        forgedSession.setAttribute("currentAdminUserId", adminId);
        mockMvc.perform(get("/admin").session(forgedSession)
                        .param("userId", String.valueOf(adminId)))
                .andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(post("/admin/clubs")
                        .session(forgedSession).with(csrf())
                        .param("name", "Forged Session Club").param("category", "Sports")
                        .param("description", "Unauthenticated session attribute"))
                .andExpect(redirectedUrlPattern("**/login"));
    }

    @Test
    void nonAdminPrincipalIsRejectedFromDashboardAndModerationEndpoints() throws Exception {
        Long studentId = createStudent("Regular Student");

        mockMvc.perform(get("/admin").with(authenticatedAs(studentId)))
                .andExpect(status().isForbidden())
                .andExpect(content().string(containsString("Access Denied")));

        mockMvc.perform(post("/admin/clubs")
                        .with(authenticatedAs(studentId)).with(csrf())
                        .param("name", "Student Club").param("category", "Sports")
                        .param("description", "Non-admin attempt"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/admin/announcements/1/hide")
                        .with(authenticatedAs(studentId)).with(csrf())
                        .param("reason", "Unauthorized hide"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/admin/groups/1/cancel")
                        .with(authenticatedAs(studentId)).with(csrf())
                        .param("reason", "Unauthorized cancel"))
                .andExpect(status().isForbidden());
    }

    @Test
    void administratorRoleMustComeFromStoredAssignment() throws Exception {
        createAdmin("Email Principal Admin");
        String adminEmail = "email.principal.admin@example.test";

        var authenticated = UsernamePasswordAuthenticationToken.authenticated(adminEmail, null, List.of());
        mockMvc.perform(get("/admin").with(authentication(authenticated)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Email Principal Admin")));

        var anonymous = new AnonymousAuthenticationToken(
                "test", adminEmail, AuthorityUtils.createAuthorityList("ROLE_ANONYMOUS"));
        mockMvc.perform(get("/admin").with(authentication(anonymous)))
                .andExpect(redirectedUrlPattern("**/login"));

        createStudent("Claiming Student");
        var unsupportedAdminClaim = UsernamePasswordAuthenticationToken.authenticated(
                "claiming.student@example.test", null, AuthorityUtils.createAuthorityList("ROLE_ADMIN"));
        mockMvc.perform(get("/admin").with(authentication(unsupportedAdminClaim)))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCreatesEditsManagesLeadersAndArchivesClub() throws Exception {
        Long adminId = createAdmin("Governance Admin");
        Long studentId = createStudent("Future Leader");

        mockMvc.perform(post("/admin/clubs")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("name", "UKH Debate Club").param("category", "Medical")
                        .param("description", "Structured campus debates"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/admin"))
                .andExpect(flash().attributeExists("successMessage"));

        Long clubId = clubService.searchActiveClubs("Medical", "UKH Debate Club")
                .stream().findFirst().orElseThrow().getClubId();

        mockMvc.perform(post("/admin/clubs/" + clubId + "/edit")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("name", "").param("category", "Engineering")
                        .param("description", "Blank name should fail"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("errorMessage"));
        assertEquals("UKH Debate Club", clubService.getClubById(clubId).orElseThrow().getName());

        mockMvc.perform(post("/admin/clubs/" + clubId + "/edit")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("name", "UKH Debate Society").param("category", "Engineering")
                        .param("description", "Weekly formal campus debates"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertEquals("UKH Debate Society", clubService.getClubById(clubId).orElseThrow().getName());

        mockMvc.perform(post("/admin/clubs/" + clubId + "/leaders")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("studentId", String.valueOf(studentId)))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.isLeader(studentId, clubId));

        mockMvc.perform(post("/admin/clubs/" + clubId + "/leaders/remove")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("studentId", String.valueOf(studentId)))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertFalse(clubService.isLeader(studentId, clubId));

        mockMvc.perform(post("/admin/clubs/" + clubId + "/archive")
                        .with(authenticatedAs(adminId)).with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.getActiveClubById(clubId).isEmpty());
    }

    @Test
    void adminModeratesAnnouncementAndStudyGroupAndViewsAuditLog() throws Exception {
        Long adminId = createAdmin("Moderation Admin");
        Long organizerId = createStudent("Group Organizer");

        Club club = adminService.createClub(
                adminId, "Campus Media Club", "Movie", "Student filming and editing");
        clubService.joinClub(organizerId, club.getClubId());

        Announcement announcement = announcementRepository.saveAndFlush(
                new Announcement(club.getClubId(), "Spam Post", "Unrelated advertisement"));
        Group group = groupService.createGroup(
                "SE301 Moderation Test Group",
                LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(DAYS_AHEAD),
                "Room 305", GROUP_CAPACITY, organizerId, club.getClubId());

        mockMvc.perform(post("/admin/announcements/" + announcement.getAnnouncementId() + "/hide")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("reason", "Violates campus posting policy"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(adminService.isAnnouncementHidden(announcement.getAnnouncementId()));

        mockMvc.perform(post("/admin/groups/" + group.getId() + "/cancel")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("reason", "Inappropriate study listing"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertEquals(Group.GroupStatus.CANCELLED, groupService.getGroupById(group.getId()).orElseThrow()
                .getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
        assertTrue(groupService.searchGroups("SE301 Moderation Test Group").isEmpty());

        mockMvc.perform(post("/admin/groups/" + group.getId() + "/archive")
                        .with(authenticatedAs(adminId)).with(csrf())
                        .param("reason", "Archive moderated group"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertEquals(Group.GroupStatus.ARCHIVED, groupService.getGroupById(group.getId()).orElseThrow()
                .getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));

        mockMvc.perform(get("/admin").with(authenticatedAs(adminId)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Administrator Dashboard")))
                .andExpect(content().string(containsString("Asia/Baghdad")))
                .andExpect(content().string(containsString("Violates campus posting policy")))
                .andExpect(content().string(containsString("Inappropriate study listing")));
    }
}
