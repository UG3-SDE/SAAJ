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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests administrator dashboard governance, moderation, and backend authorization (US-13, US-14, NFR-06). */
@AutoConfigureMockMvc
class AdminControllerTest extends DatabaseTest {

    private static final int GROUP_CAPACITY = 5;
    private static final int DAYS_AHEAD = 3;
    private static final int ONE_PARTICIPANT = 1;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubService clubService;

    @Autowired
    private GroupService groupService;

    @Autowired
    private AnnouncementRepository announcementRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate sql;

    private Long createStudent(String name) {
        return userRepository.saveAndFlush(
                new Student(name, "Engineering", 2, List.of(), List.of())).getUserId();
    }

    private Long createAdmin(String name) {
        Long id = userRepository.saveAndFlush(new User(name)).getUserId();
        sql.update("insert into administrators values (?)", id);
        return id;
    }

    @Test
    void nonAdminAndAnonymousRequestsAreRejectedWithForbidden() throws Exception {
        Long studentId = createStudent("Regular Student");

        mockMvc.perform(get("/admin")
                        .sessionAttr(AdminController.SESSION_USER_ID, studentId))
                .andExpect(status().isForbidden())
                .andExpect(content().string(containsString("Access Denied")));

        mockMvc.perform(post("/admin/clubs")
                        .param("name", "Unauthorized Club")
                        .param("category", "Sports")
                        .param("description", "No session"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/admin/clubs")
                        .sessionAttr(AdminController.SESSION_USER_ID, studentId)
                        .param("name", "Student Club")
                        .param("category", "Sports")
                        .param("description", "Non-admin attempt"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/admin/announcements/1/hide")
                        .sessionAttr(AdminController.SESSION_USER_ID, studentId)
                        .param("reason", "Unauthorized hide"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/admin/groups/1/cancel")
                        .sessionAttr(AdminController.SESSION_USER_ID, studentId)
                        .param("reason", "Unauthorized cancel"))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCreatesEditsManagesLeadersAndArchivesClub() throws Exception {
        Long adminId = createAdmin("Governance Admin");
        Long studentId = createStudent("Future Leader");

        mockMvc.perform(post("/admin/clubs")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("name", "UKH Debate Club")
                        .param("category", "Medical")
                        .param("description", "Structured campus debates"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/admin"))
                .andExpect(flash().attributeExists("successMessage"));

        Club created = clubService.searchActiveClubs("Medical", "UKH Debate Club").stream()
                .findFirst()
                .orElseThrow();

        mockMvc.perform(post("/admin/clubs/" + created.getClubId() + "/edit")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("name", "")
                        .param("category", "Engineering")
                        .param("description", "Invalid blank name"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("errorMessage"));
        assertEquals("UKH Debate Club", clubService.getClubById(created.getClubId()).orElseThrow().getName());

        mockMvc.perform(post("/admin/clubs/" + created.getClubId() + "/edit")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("name", "UKH Debate Society")
                        .param("category", "Engineering")
                        .param("description", "Weekly formal campus debates"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertEquals("UKH Debate Society", clubService.getClubById(created.getClubId()).orElseThrow().getName());

        mockMvc.perform(post("/admin/clubs/" + created.getClubId() + "/leaders")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("studentId", String.valueOf(studentId)))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.isLeader(studentId, created.getClubId()));

        mockMvc.perform(post("/admin/clubs/" + created.getClubId() + "/leaders/remove")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("studentId", String.valueOf(studentId)))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertFalse(clubService.isLeader(studentId, created.getClubId()));

        mockMvc.perform(post("/admin/clubs/" + created.getClubId() + "/archive")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.getActiveClubById(created.getClubId()).isEmpty());
    }

    @Test
    void adminDirectlyModeratesAnnouncementAndStudyGroupAndViewsAuditLog() throws Exception {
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
                "Room 305",
                GROUP_CAPACITY,
                organizerId,
                club.getClubId());

        mockMvc.perform(post("/admin/announcements/" + announcement.getAnnouncementId() + "/hide")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("reason", "Violates campus posting policy"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(adminService.isAnnouncementHidden(announcement.getAnnouncementId()));

        mockMvc.perform(post("/admin/groups/" + group.getId() + "/cancel")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("reason", "Inappropriate study listing"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        Group cancelledGroup = groupService.getGroupById(group.getId()).orElseThrow();
        assertEquals(
                Group.GroupStatus.CANCELLED,
                cancelledGroup.getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
        assertTrue(groupService.searchGroups("SE301 Moderation Test Group").isEmpty());

        mockMvc.perform(post("/admin/groups/" + group.getId() + "/archive")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId)
                        .param("reason", "Archive moderated group"))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        Group archivedGroup = groupService.getGroupById(group.getId()).orElseThrow();
        assertEquals(
                Group.GroupStatus.ARCHIVED,
                archivedGroup.getStatus(ONE_PARTICIPANT, LocalDateTime.now(AdminService.BAGHDAD_ZONE)));

        mockMvc.perform(get("/admin")
                        .sessionAttr(AdminController.SESSION_USER_ID, adminId))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Administrator Dashboard")))
                .andExpect(content().string(containsString("Asia/Baghdad")))
                .andExpect(content().string(containsString("Violates campus posting policy")))
                .andExpect(content().string(containsString("Inappropriate study listing")));
    }
}