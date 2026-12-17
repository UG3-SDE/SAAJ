package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.ClubDetails;
import edu.ukh.connect.model.GroupSummary;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.ClubService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.instanceOf;
import static org.hamcrest.Matchers.not;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests club directory browsing, join/leave, and leader-scoped editing web routes (US-03, US-04, US-05). */
@AutoConfigureMockMvc
class ClubControllerTest extends DatabaseTest {

    private static final String TEST_PASSWORD_HASH =
            "pbkdf2$210000$syntheticSaltValue0000000000000000$syntheticHashValue0000000000000000";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubService clubService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AnnouncementRepository announcementRepository;

    @Autowired
    private JdbcTemplate sql;

    private record TestStudent(Long id, String email, Authentication auth) {
        RequestPostProcessor authenticated() {
            return authentication(auth);
        }
    }

    private TestStudent createAuthenticatedStudent(String name) {
        Long id = userRepository.saveAndFlush(
                new Student(name, "Engineering", 2, List.of(), List.of())).getUserId();
        String email = "club.student." + id + "@ukh.edu.krd";
        sql.update("update accounts set email = ?, password_hash = ?, email_verified_at = now() where user_id = ?",
                email, TEST_PASSWORD_HASH, id);
        Authentication auth = UsernamePasswordAuthenticationToken.authenticated(
                email, null, List.of(new SimpleGrantedAuthority("ROLE_STUDENT")));
        return new TestStudent(id, email, auth);
    }

    private Long createAdmin(String name) {
        Long id = createAuthenticatedStudent(name).id();
        sql.update("insert into administrators values (?)", id);
        return id;
    }

    @Test
    void directoryFiltersActiveClubsExcludesArchivedAndShowsEmptyStateWithoutAuthenticatingSession() throws Exception {
        Long adminId = createAdmin("Directory Admin");
        Club archivedClub = adminService.createClub(
                adminId, "Archived Chess Society", "Sports", "Inactive campus chess club");
        adminService.archiveClub(adminId, archivedClub.getClubId());

        MockHttpSession freshSession = new MockHttpSession();
        mockMvc.perform(get("/clubs").session(freshSession).param("category", "Engineering"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("UKH Engineering Club")))
                .andExpect(content().string(not(containsString("UKH Movie Club"))))
                .andExpect(content().string(not(containsString("Archived Chess Society"))))
                .andExpect(content().string(not(containsString("/clubs/session"))));
        assertNull(freshSession.getAttribute(SPRING_SECURITY_CONTEXT_KEY));
        assertNull(freshSession.getAttribute("currentStudentId"));

        mockMvc.perform(get("/clubs").param("keyword", "NonExistentClubXYZ"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("No matching clubs found")))
                .andExpect(content().string(containsString("Reset Filters")));

        mockMvc.perform(get("/clubs/" + archivedClub.getClubId()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/clubs/" + Long.MAX_VALUE))
                .andExpect(status().isNotFound());
    }

    @Test
    void persistedSecuritySessionLoadsOnClubPagesAndAllowsCsrfProtectedJoin() throws Exception {
        Long adminId = createAdmin("Session Admin");
        TestStudent student = createAuthenticatedStudent("Signed In Student");
        Club club = adminService.createClub(
                adminId, "Session Verified Club", "Engineering", "Verifies Spring Security session context.");

        MockHttpSession signedInSession = new MockHttpSession();
        signedInSession.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(student.auth()));

        mockMvc.perform(get("/clubs/" + club.getClubId()).session(signedInSession))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Join Club")))
                .andExpect(content().string(containsString("_csrf")));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/join")
                        .session(signedInSession)
                        .with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs/" + club.getClubId()))
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.isMember(student.id(), club.getClubId()));
    }

    @Test
    void studentCanJoinAndLeaveClubWhileAssignedLeaderLeaveIsBlocked() throws Exception {
        Long adminId = createAdmin("Membership Admin");
        TestStudent member = createAuthenticatedStudent("Ordinary Member");
        TestStudent leader = createAuthenticatedStudent("Assigned Leader");

        Club club = adminService.createClub(
                adminId, "Debate Society", "Medical", "Weekly public speaking sessions");
        adminService.assignClubLeader(adminId, club.getClubId(), leader.id());

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/join")
                        .with(member.authenticated())
                        .with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs/" + club.getClubId()))
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.isMember(member.id(), club.getClubId()));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/join")
                        .with(member.authenticated())
                        .with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attribute("errorMessage", "Student is already a member of this club."));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/leave")
                        .with(member.authenticated())
                        .with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertFalse(clubService.isMember(member.id(), club.getClubId()));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/leave")
                        .with(leader.authenticated())
                        .with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attribute(
                        "errorMessage", "Assigned club leaders cannot leave before reassignment."));
        assertTrue(clubService.isMember(leader.id(), club.getClubId()));
    }

    @Test
    void assignedLeaderCanEditClubWhileOtherLeaderIsRejectedWithForbidden() throws Exception {
        Long adminId = createAdmin("Edit Admin");
        TestStudent leader = createAuthenticatedStudent("Robotics Leader");
        TestStudent otherLeader = createAuthenticatedStudent("Other Club Leader");

        Club targetClub = adminService.createClub(
                adminId, "AI Research Club", "Engineering", "Original AI description");
        Club otherClub = adminService.createClub(
                adminId, "Photography Club", "Movie", "Campus photography");
        adminService.assignClubLeader(adminId, targetClub.getClubId(), leader.id());
        adminService.assignClubLeader(adminId, otherClub.getClubId(), otherLeader.id());

        mockMvc.perform(post("/clubs/" + targetClub.getClubId() + "/edit")
                        .with(otherLeader.authenticated())
                        .with(csrf())
                        .param("name", "Hacked Name")
                        .param("description", "Unauthorized edit"))
                .andExpect(status().isForbidden());
        assertEquals("AI Research Club", clubService.getClubById(targetClub.getClubId()).orElseThrow().getName());

        mockMvc.perform(post("/clubs/" + targetClub.getClubId() + "/edit")
                        .with(leader.authenticated())
                        .with(csrf())
                        .param("name", "")
                        .param("description", "Blank name should fail"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("Club name is invalid.")));

        mockMvc.perform(post("/clubs/" + targetClub.getClubId() + "/edit")
                        .with(leader.authenticated())
                        .with(csrf())
                        .param("name", "UKH AI Society")
                        .param("description", "Updated workshops and research talks"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs/" + targetClub.getClubId()))
                .andExpect(flash().attributeExists("successMessage"));
        assertEquals("UKH AI Society", clubService.getClubById(targetClub.getClubId()).orElseThrow().getName());
    }

    @Test
    void clubDetailRendersPublicClubAndLinkedGroupSummaries() throws Exception {
        Club engineering = clubService.searchActiveClubs("Engineering", "UKH Engineering Club").getFirst();

        mockMvc.perform(get("/clubs/" + engineering.getClubId()))
                .andExpect(status().isOk())
                .andExpect(model().attribute("club", instanceOf(ClubDetails.class)))
                .andExpect(model().attribute("linkedGroups", contains(instanceOf(GroupSummary.class))))
                .andExpect(content().string(containsString("CSE301 Software Engineering Review")))
                .andExpect(content().string(containsString("Building B - Room 204")))
                .andExpect(content().string(containsString("Asia/Baghdad")))
                .andExpect(content().string(not(containsString("MATH201 Linear Algebra Problem Session"))));
    }

    @Test
    void clubDetailShowsVisibleAnnouncementsOnlyToAuthenticatedMembers() throws Exception {
        Long adminId = createAdmin("Announcement Admin");
        TestStudent member = createAuthenticatedStudent("Club Member");
        TestStudent outsider = createAuthenticatedStudent("Non Member");

        Club club = adminService.createClub(
                adminId, "Astronomy Club", "Engineering", "Stargazing nights");
        clubService.joinClub(member.id(), club.getClubId());

        Announcement visible = announcementRepository.saveAndFlush(
                new Announcement(club.getClubId(), "Telescope Night", "Meet on the rooftop at 20:00"));
        Announcement hidden = announcementRepository.saveAndFlush(
                new Announcement(club.getClubId(), "Removed Post", "Hidden by moderator"));
        adminService.hideAnnouncement(adminId, hidden, "Off-topic post");

        mockMvc.perform(get("/clubs/" + club.getClubId())
                        .with(member.authenticated()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(visible.getTitle())))
                .andExpect(content().string(not(containsString(hidden.getTitle()))));

        mockMvc.perform(get("/clubs/" + club.getClubId())
                        .with(outsider.authenticated()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Join this club to view member announcements.")))
                .andExpect(content().string(not(containsString(visible.getTitle()))));

        mockMvc.perform(get("/clubs/" + club.getClubId()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Join this club to view member announcements.")))
                .andExpect(content().string(not(containsString(visible.getTitle()))));
    }
}
