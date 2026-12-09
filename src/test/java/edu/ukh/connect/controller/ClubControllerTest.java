package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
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
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests club directory browsing, join/leave, and leader-scoped editing web routes (US-03, US-04, US-05). */
@AutoConfigureMockMvc
class ClubControllerTest extends DatabaseTest {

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

    private Long createStudent(String name) {
        return userRepository.saveAndFlush(
                new Student(name, "Engineering", 2, List.of(), List.of())).getUserId();
    }

    private Long createAdmin(String name) {
        Long id = createStudent(name);
        sql.update("insert into administrators values (?)", id);
        return id;
    }

    @Test
    void directoryFiltersActiveClubsExcludesArchivedAndShowsEmptyState() throws Exception {
        Long adminId = createAdmin("Directory Admin");
        Club archivedClub = adminService.createClub(
                adminId, "Archived Chess Society", "Sports", "Inactive campus chess club");
        adminService.archiveClub(adminId, archivedClub.getClubId());

        mockMvc.perform(get("/clubs").param("category", "Engineering"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("UKH Engineering Club")))
                .andExpect(content().string(not(containsString("UKH Movie Club"))))
                .andExpect(content().string(not(containsString("Archived Chess Society"))));

        mockMvc.perform(get("/clubs").param("keyword", "NonExistentClubXYZ"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("No matching clubs found")))
                .andExpect(content().string(containsString("Reset Filters")));

        mockMvc.perform(get("/clubs/" + archivedClub.getClubId()))
                .andExpect(status().isNotFound());
    }

    @Test
    void studentCanJoinAndLeaveClubWhileAssignedLeaderLeaveIsBlocked() throws Exception {
        Long adminId = createAdmin("Membership Admin");
        Long memberId = createStudent("Ordinary Member");
        Long leaderId = createStudent("Assigned Leader");

        Club club = adminService.createClub(
                adminId, "Debate Society", "Medical", "Weekly public speaking sessions");
        adminService.assignClubLeader(adminId, club.getClubId(), leaderId);

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/join")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, memberId))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs/" + club.getClubId()))
                .andExpect(flash().attributeExists("successMessage"));
        assertTrue(clubService.isMember(memberId, club.getClubId()));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/join")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, memberId))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attribute("errorMessage", "Student is already a member of this club."));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/leave")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, memberId))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attributeExists("successMessage"));
        assertFalse(clubService.isMember(memberId, club.getClubId()));

        mockMvc.perform(post("/clubs/" + club.getClubId() + "/leave")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, leaderId))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attribute(
                        "errorMessage", "Assigned club leaders cannot leave before reassignment."));
        assertTrue(clubService.isMember(leaderId, club.getClubId()));
    }

    @Test
    void assignedLeaderCanEditClubWhileOtherLeaderIsRejectedWithForbidden() throws Exception {
        Long adminId = createAdmin("Edit Admin");
        Long leaderId = createStudent("Robotics Leader");
        Long otherLeaderId = createStudent("Other Club Leader");

        Club targetClub = adminService.createClub(
                adminId, "AI Research Club", "Engineering", "Original AI description");
        Club otherClub = adminService.createClub(
                adminId, "Photography Club", "Movie", "Campus photography");
        adminService.assignClubLeader(adminId, targetClub.getClubId(), leaderId);
        adminService.assignClubLeader(adminId, otherClub.getClubId(), otherLeaderId);

        mockMvc.perform(post("/clubs/" + targetClub.getClubId() + "/edit")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, otherLeaderId)
                        .param("name", "Hacked Name")
                        .param("description", "Unauthorized edit"))
                .andExpect(status().isForbidden());
        assertEquals("AI Research Club", clubService.getClubById(targetClub.getClubId()).orElseThrow().getName());

        mockMvc.perform(post("/clubs/" + targetClub.getClubId() + "/edit")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, leaderId)
                        .param("name", "")
                        .param("description", "Blank name should fail"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("Club name is invalid.")));

        mockMvc.perform(post("/clubs/" + targetClub.getClubId() + "/edit")
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, leaderId)
                        .param("name", "UKH AI Society")
                        .param("description", "Updated workshops and research talks"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/clubs/" + targetClub.getClubId()))
                .andExpect(flash().attributeExists("successMessage"));
        assertEquals("UKH AI Society", clubService.getClubById(targetClub.getClubId()).orElseThrow().getName());
    }

    @Test
    void clubDetailShowsVisibleAnnouncementsOnlyToMembers() throws Exception {
        Long adminId = createAdmin("Announcement Admin");
        Long memberId = createStudent("Club Member");
        Long outsiderId = createStudent("Non Member");

        Club club = adminService.createClub(
                adminId, "Astronomy Club", "Engineering", "Stargazing nights");
        clubService.joinClub(memberId, club.getClubId());

        Announcement visible = announcementRepository.saveAndFlush(
                new Announcement(club.getClubId(), "Telescope Night", "Meet on the rooftop at 20:00"));
        Announcement hidden = announcementRepository.saveAndFlush(
                new Announcement(club.getClubId(), "Removed Post", "Hidden by moderator"));
        adminService.hideAnnouncement(adminId, hidden, "Off-topic post");

        mockMvc.perform(get("/clubs/" + club.getClubId())
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, memberId))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(visible.getTitle())))
                .andExpect(content().string(not(containsString(hidden.getTitle()))));

        mockMvc.perform(get("/clubs/" + club.getClubId())
                        .sessionAttr(ClubController.SESSION_STUDENT_ID, outsiderId))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Join this club to view member announcements.")))
                .andExpect(content().string(not(containsString(visible.getTitle()))));
    }
}