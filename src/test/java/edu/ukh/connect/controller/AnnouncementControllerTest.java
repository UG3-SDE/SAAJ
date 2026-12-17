package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.VerifiedAccounts;
import edu.ukh.connect.service.ClubService;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Verifies US-06 announcement actions, club scope, and visibility in the club feed. */
@AutoConfigureMockMvc
class AnnouncementControllerTest extends DatabaseTest {

    private static final String TITLE = "Workshop reminder";
    private static final String BODY = "Bring your notes to the workshop.";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AdminService adminService;

    @Autowired
    private ClubService clubService;

    @Autowired
    private AuthenticationService authenticationService;

    @Autowired
    private AnnouncementRepository announcements;

    @Autowired
    private JdbcTemplate sql;

    private Long adminId;
    private Long clubId;
    private TestStudent leader;
    private TestStudent member;

    @BeforeEach
    void createClubWithLeaderAndMember() {
        adminId = sql.queryForObject("select user_id from administrators", Long.class);
        clubId = adminService.createClub(adminId, "Publishing Club " + UUID.randomUUID(),
                "Engineering", "Weekly workshops").getClubId();
        leader = registerStudent("Publishing Leader");
        member = registerStudent("Club Member");
        assertTrue(adminService.assignClubLeader(adminId, clubId, leader.id()));
        assertTrue(clubService.joinClub(member.id(), clubId).isSuccess());
    }

    @Test
    void assignedLeaderPublishesFromClubPageAndMembersSeeAnnouncement() throws Exception {
        mockMvc.perform(get(clubPath()).with(user(leader.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Publish Announcement")))
                .andExpect(content().string(containsString("action=\"" + publishPath() + "\"")));

        long countBeforePublish = announcements.count();
        mockMvc.perform(post(publishPath()).with(user(leader.email()).roles("STUDENT")).with(csrf())
                        .param("title", TITLE).param("body", BODY))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl(clubPath()))
                .andExpect(flash().attribute("successMessage", "Announcement published."));
        assertEquals(countBeforePublish + 1, announcements.count());

        mockMvc.perform(get(clubPath()).with(user(member.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(TITLE)))
                .andExpect(content().string(containsString(BODY)))
                .andExpect(content().string(not(containsString("Publish Announcement"))));

        mockMvc.perform(get(clubPath()))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(TITLE))))
                .andExpect(content().string(not(containsString(BODY))));
    }

    @Test
    void rejectsAnOrdinaryMemberAndALeaderOfAnotherClub() throws Exception {
        long countBeforeAttempts = announcements.count();
        mockMvc.perform(post(publishPath()).with(user(member.email()).roles("STUDENT")).with(csrf())
                        .param("title", TITLE).param("body", BODY))
                .andExpect(status().isForbidden());

        Long otherClubId = adminService.createClub(adminId, "Other Publishing Club", "Movie", "Film reviews")
                .getClubId();
        assertTrue(adminService.assignClubLeader(adminId, otherClubId, member.id()));
        mockMvc.perform(post(publishPath()).with(user(member.email()).roles("STUDENT")).with(csrf())
                        .param("title", TITLE).param("body", BODY))
                .andExpect(status().isForbidden());
        assertEquals(countBeforeAttempts, announcements.count());
    }

    @Test
    void blankTitleReturnsValidationFeedbackWithoutPublishing() throws Exception {
        long countBeforeAttempt = announcements.count();
        mockMvc.perform(post(publishPath()).with(user(leader.email()).roles("STUDENT")).with(csrf())
                        .param("title", " ").param("body", BODY))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl(clubPath()))
                .andExpect(flash().attribute("errorMessage", "Title and body cannot be empty."));
        assertEquals(countBeforeAttempt, announcements.count());
    }

    @Test
    void publishingRequiresCsrfEvenForTheAssignedLeader() throws Exception {
        long countBeforeAttempt = announcements.count();
        mockMvc.perform(post(publishPath()).with(user(leader.email()).roles("STUDENT"))
                        .param("title", TITLE).param("body", BODY))
                .andExpect(status().isForbidden());
        assertEquals(countBeforeAttempt, announcements.count());
    }

    @Test
    void assignedLeaderEditsFromClubPageAndMembersSeeTheUpdatedContent() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        String editPath = publishPath() + "/" + announcementId + "/edit";

        mockMvc.perform(get(clubPath()).with(user(leader.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("action=\"" + editPath + "\"")))
                .andExpect(content().string(containsString("value=\"" + TITLE + "\"")))
                .andExpect(content().string(containsString(BODY + "</textarea>")));

        mockMvc.perform(post(editPath).with(user(leader.email()).roles("STUDENT")).with(csrf())
                        .param("title", "Workshop moved").param("body", "Meet in Lab 2 instead."))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl(clubPath()))
                .andExpect(flash().attribute("successMessage", "Announcement updated."));

        Announcement edited = announcements.findById(announcementId).orElseThrow();
        assertEquals(clubId, edited.getClubId());
        assertEquals("Workshop moved", edited.getTitle());
        assertEquals("Meet in Lab 2 instead.", edited.getBody());
        mockMvc.perform(get(clubPath()).with(user(member.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(edited.getTitle())))
                .andExpect(content().string(containsString(edited.getBody())))
                .andExpect(content().string(not(containsString("Edit announcement"))))
                .andExpect(content().string(not(containsString(TITLE))));
    }

    @Test
    void rejectsEditingByANonleaderOrWithAnAnnouncementFromAnotherClub() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        mockMvc.perform(post(publishPath() + "/" + announcementId + "/edit")
                        .with(user(member.email()).roles("STUDENT")).with(csrf())
                        .param("title", "Changed title").param("body", "Changed body"))
                .andExpect(status().isForbidden());
        assertEquals(TITLE, announcements.findById(announcementId).orElseThrow().getTitle());

        Long otherClubId = adminService.createClub(adminId, "Other Editing Club", "Movie", "Film reviews")
                .getClubId();
        Long otherAnnouncementId = announcements.saveAndFlush(new Announcement(otherClubId, TITLE, BODY))
                .getAnnouncementId();
        mockMvc.perform(post(publishPath() + "/" + otherAnnouncementId + "/edit")
                        .with(user(leader.email()).roles("STUDENT")).with(csrf())
                        .param("title", "Changed title").param("body", "Changed body"))
                .andExpect(status().isNotFound());
        assertEquals(TITLE, announcements.findById(otherAnnouncementId).orElseThrow().getTitle());
    }

    @Test
    void blankEditShowsValidationFeedbackAndPreservesBothFields() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        mockMvc.perform(post(publishPath() + "/" + announcementId + "/edit")
                        .with(user(leader.email()).roles("STUDENT")).with(csrf())
                        .param("title", "Changed title").param("body", " "))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl(clubPath()))
                .andExpect(flash().attribute("errorMessage", "Title and body cannot be empty."));

        Announcement original = announcements.findById(announcementId).orElseThrow();
        assertEquals(TITLE, original.getTitle());
        assertEquals(BODY, original.getBody());
    }

    @Test
    void editingRequiresCsrfEvenForTheAssignedLeader() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        mockMvc.perform(post(publishPath() + "/" + announcementId + "/edit")
                        .with(user(leader.email()).roles("STUDENT"))
                        .param("title", "Changed title").param("body", "Changed body"))
                .andExpect(status().isForbidden());
        assertEquals(TITLE, announcements.findById(announcementId).orElseThrow().getTitle());
    }

    @Test
    void assignedLeaderCanConfirmPermanentDeletionFromTheClubPage() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        mockMvc.perform(get(clubPath()).with(user(leader.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<dialog aria-label=\"Confirm announcement deletion\"")))
                .andExpect(content().string(containsString("action=\"" + deletePath(announcementId) + "\"")))
                .andExpect(content().string(containsString("formmethod=\"dialog\"")))
                .andExpect(content().string(containsString("Confirm Delete")));
        mockMvc.perform(get(clubPath()).with(user(member.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(TITLE)))
                .andExpect(content().string(not(containsString("Confirm announcement deletion"))));
        assertTrue(announcements.existsById(announcementId));

        mockMvc.perform(post(deletePath(announcementId)).with(user(leader.email()).roles("STUDENT")).with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl(clubPath()))
                .andExpect(flash().attribute("successMessage", "Announcement deleted."));

        assertTrue(announcements.findById(announcementId).isEmpty());
        mockMvc.perform(get(clubPath()).with(user(member.email()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(TITLE))));
    }

    @Test
    void rejectsADeleteByANonleaderOrWithoutCsrf() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        mockMvc.perform(post(deletePath(announcementId)).with(user(member.email()).roles("STUDENT")).with(csrf()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(deletePath(announcementId)).with(user(leader.email()).roles("STUDENT")))
                .andExpect(status().isForbidden());
        assertTrue(announcements.existsById(announcementId));
    }

    @Test
    void rejectsDeletionOfAnotherClubsAnnouncement() throws Exception {
        Long otherClubId = adminService.createClub(adminId, "Other Deletion Club", "Movie", "Film reviews")
                .getClubId();
        Long otherAnnouncementId = announcements.saveAndFlush(new Announcement(otherClubId, TITLE, BODY))
                .getAnnouncementId();
        mockMvc.perform(post(deletePath(otherAnnouncementId)).with(user(leader.email()).roles("STUDENT")).with(csrf()))
                .andExpect(status().isNotFound());
        assertTrue(announcements.existsById(otherAnnouncementId));
    }

    @Test
    void deletingAHiddenAnnouncementRetainsTheModerationEntry() throws Exception {
        Long announcementId = announcements.saveAndFlush(new Announcement(clubId, TITLE, BODY)).getAnnouncementId();
        assertTrue(adminService.hideAnnouncement(adminId, announcementId, "Hidden for review"));

        mockMvc.perform(post(deletePath(announcementId)).with(user(leader.email()).roles("STUDENT")).with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl(clubPath()));

        assertTrue(announcements.findById(announcementId).isEmpty());
        assertTrue(adminService.getModerationLog(adminId).stream().anyMatch(record ->
                announcementId.equals(record.getTargetId())
                        && record.getAction() == AdminService.ModerationAction.HIDE_ANNOUNCEMENT
                        && "Hidden for review".equals(record.getReason())));
    }

    private TestStudent registerStudent(String name) {
        String email = UUID.randomUUID() + "@ukh.edu.krd";
        Student student = VerifiedAccounts.register(authenticationService,
                name, email, UUID.randomUUID().toString(), "Engineering", 2);
        return new TestStudent(student.getUserId(), email);
    }

    private String clubPath() {
        return "/clubs/" + clubId;
    }

    private String publishPath() {
        return clubPath() + "/announcements";
    }

    private String deletePath(Long announcementId) {
        return publishPath() + "/" + announcementId + "/delete";
    }

    private record TestStudent(Long id, String email) {
    }
}
