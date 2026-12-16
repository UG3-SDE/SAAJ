package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.VerifiedAccounts;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Verifies the signed-in dashboard announcement feed and its access rules (US-06). */
@AutoConfigureMockMvc
class DashboardControllerTest extends DatabaseTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthenticationService accounts;

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubService clubService;

    @Autowired
    private GroupService groupService;

    @Autowired
    private JdbcTemplate sql;

    @Test
    void dashboardOnlyShowsUpcomingGroupsTheSignedInStudentJoinedOrOrganizes() throws Exception {
        TestStudent student = registerAndSignIn("Dashboard Group Student");
        TestStudent peer = registerAndSignIn("Dashboard Group Peer");
        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1);
        Long organized = groupService.createGroup("Organized workshop", meeting, "Library", 4, student.id(), null)
                .getId();
        Long joined = groupService.createGroup("Joined seminar", meeting.plusHours(1), "Lab 2", 4, peer.id(), null)
                .getId();
        groupService.createGroup("Unrelated session", meeting.plusHours(2), "Hall", 4, peer.id(), null);
        assertTrue(groupService.joinGroup(joined, student.id()));

        mockMvc.perform(get("/dashboard").session(student.session()).param("studentId", peer.id().toString()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"/groups/" + organized + "\">Organized workshop")))
                .andExpect(content().string(containsString("href=\"/groups/" + joined + "\">Joined seminar")))
                .andExpect(content().string(containsString("Asia/Baghdad")))
                .andExpect(content().string(not(containsString("Unrelated session"))));
    }

    @Test
    void anonymousDashboardRequestsRedirectToSignIn() throws Exception {
        mockMvc.perform(get("/dashboard"))
                .andExpect(redirectedUrlPattern("**/login"));
    }

    @Test
    void dashboardRejectsAnAuthenticationWithoutAStoredStudent() throws Exception {
        mockMvc.perform(get("/dashboard").with(user("missing-student@example.test").roles("STUDENT")))
                .andExpect(status().isForbidden());
    }

    @Test
    void dashboardLinksToTheSignedInStudentsOwnEditForm() throws Exception {
        TestStudent student = registerAndSignIn("Profile Link Student");
        String profilePath = "/students/" + student.id();

        mockMvc.perform(get("/dashboard").session(student.session()).param("studentId", "0"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"" + profilePath + "\">My Profile</a>")));
        mockMvc.perform(get(profilePath).session(student.session()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<h1>Profile Link Student</h1>")))
                .andExpect(content().string(containsString("Save Profile")));
    }

    @Test
    void dashboardOffersQuickActionsWhenThereAreNoClubsOrGroups() throws Exception {
        TestStudent student = registerAndSignIn("Dashboard New Student");

        mockMvc.perform(get("/dashboard").session(student.session()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"/clubs\">Browse Clubs</a>")))
                .andExpect(content().string(containsString("href=\"/groups/new\">Create Study Group</a>")))
                .andExpect(content().string(containsString("No announcements from your clubs yet.")));
    }

    @Test
    void publishedAnnouncementReachesTheMembersDashboardAndStaysHiddenFromANonmember() throws Exception {
        TestStudent leader = registerAndSignIn("Dashboard Club Leader");
        TestStudent member = registerAndSignIn("Dashboard Club Member");
        TestStudent outsider = registerAndSignIn("Dashboard Nonmember");
        Long adminId = sql.queryForObject("select user_id from administrators", Long.class);
        Long clubId = adminService.createClub(adminId, "Dashboard Test Club", "Engineering", "Weekly workshops")
                .getClubId();
        assertTrue(adminService.assignClubLeader(adminId, clubId, leader.id()));
        assertTrue(clubService.joinClub(member.id(), clubId).isSuccess());

        String clubPath = "/clubs/" + clubId;
        String title = "Workshop update";
        mockMvc.perform(post(clubPath + "/announcements").session(leader.session()).with(csrf())
                        .param("title", title).param("body", "<b>Bring your notes</b>"))
                .andExpect(redirectedUrl(clubPath));

        mockMvc.perform(get(clubPath).session(member.session()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"/dashboard\"")));
        mockMvc.perform(get("/dashboard").session(member.session()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("href=\"" + clubPath + "\">Dashboard Test Club</a>")))
                .andExpect(content().string(containsString(title)))
                .andExpect(content().string(containsString("&lt;b&gt;Bring your notes&lt;/b&gt;")));
        mockMvc.perform(get("/dashboard").session(outsider.session()).param("studentId", member.id().toString()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("No announcements from your clubs yet.")))
                .andExpect(content().string(not(containsString("Dashboard Test Club"))))
                .andExpect(content().string(not(containsString(title))));
    }

    private TestStudent registerAndSignIn(String name) throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String password = UUID.randomUUID().toString();
        Student student = VerifiedAccounts.register(accounts, name, email, password, "Engineering", 2);
        MvcResult login = mockMvc.perform(post("/login").with(csrf()).param("email", email).param("password", password))
                .andExpect(redirectedUrl("/"))
                .andExpect(authenticated().withUsername(email))
                .andReturn();
        return new TestStudent(student.getUserId(), (MockHttpSession) login.getRequest().getSession(false));
    }

    private record TestStudent(Long id, MockHttpSession session) {
    }
}
