package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.VerifiedAccounts;
import edu.ukh.connect.service.GroupService;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.containsStringIgnoringCase;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.view;

/** Exercises study-group browser requests against the real Spring filters and PostgreSQL. */
@AutoConfigureMockMvc
class GroupControllerTest extends DatabaseTest {
    private static final ZoneId BAGHDAD = ZoneId.of("Asia/Baghdad");
    private static final String PASSWORD = "sample-group-web-password";

    @Autowired private MockMvc mockMvc;
    @Autowired private GroupService groups;
    @Autowired private UserRepository users;
    @Autowired private ClubRepository clubs;
    @Autowired private ParticipantRepository participants;
    @Autowired private JdbcTemplate sql;
    @Autowired private AuthenticationService accounts;

    @Test
    void signedInStudentCreatesABaghdadMeetingAndOccupiesTheFirstSeat() throws Exception {
        String email = "group-browser-organizer@example.test";
        Student organizer = VerifiedAccounts.register(accounts, "HTTP Create Organizer", email, PASSWORD, "Science", 2);
        StudentAccount other = student("create-other", "HTTP Create Other");
        LocalDateTime meeting = futureMeeting();

        MvcResult login = mockMvc.perform(post("/login").with(csrf())
                        .param("email", " Group-Browser-Organizer@Example.Test ")
                        .param("password", PASSWORD))
                .andExpect(redirectedUrl("/"))
                .andExpect(authenticated().withUsername(email))
                .andReturn();
        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);

        MvcResult form = mockMvc.perform(get("/groups/new").session(session))
                .andExpect(status().isOk())
                .andExpect(view().name("group-create"))
                .andExpect(content().string(containsString("name=\"_csrf\"")))
                .andReturn();
        CsrfToken token = (CsrfToken) form.getRequest().getAttribute(CsrfToken.class.getName());
        String topic = "HTTP Baghdad Meeting";
        MvcResult created = mockMvc.perform(groupForm(post("/groups").session(session), topic,
                        meeting.toString(), "Study Room A", "2", "Bring the tutorial notes")
                        .param(token.getParameterName(), token.getToken())
                        .param("organizerId", other.id().toString()))
                .andExpect(redirectedUrlPattern("/groups/*"))
                .andReturn();

        Group stored = groups.getAllGroups().stream().filter(group -> topic.equals(group.getCourseTopic()))
                .findFirst().orElseThrow();
        assertEquals(organizer.getUserId(), stored.getOrganizerId());
        assertEquals(meeting, stored.getMeetingDateTime());
        assertEquals("Bring the tutorial notes", stored.getDescription());
        assertEquals(1, participants.count(stored.getId()));
        assertEquals(detailPath(stored), created.getResponse().getRedirectedUrl());
        mockMvc.perform(get(detailPath(stored)).session(session))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("HTTP Create Organizer")))
                .andExpect(content().string(containsString("1/2")));
    }

    @Test
    void invalidMeetingCapacityAndClubMembershipDoNotCreateGroups() throws Exception {
        StudentAccount organizer = student("create-invalid", "HTTP Validation Organizer");
        Club club = club("HTTP Restricted Club");
        int before = groups.getAllGroups().size();

        assertCreationRejected(organizer, futureMeeting().minusDays(4).toString(), "3");
        assertCreationRejected(organizer, futureMeeting().toString(), "1");
        assertCreationRejected(organizer, "invalid-date", "3");
        mockMvc.perform(groupForm(post("/groups"), "HTTP Club Validation", futureMeeting().toString(),
                        "Library", "3", "").with(asStudent(organizer)).with(csrf())
                        .param("clubId", club.getClubId().toString()))
                .andExpect(status().isOk())
                .andExpect(view().name("group-create"))
                .andExpect(model().attribute("groupError", containsStringIgnoringCase("club")));
        assertEquals(before, groups.getAllGroups().size());

        addMember(organizer, club);
        mockMvc.perform(groupForm(post("/groups"), "HTTP Club Validation", futureMeeting().toString(),
                        "Library", "3", "").with(asStudent(organizer)).with(csrf())
                        .param("clubId", club.getClubId().toString()))
                .andExpect(redirectedUrlPattern("/groups/*"));
        Group created = groups.getAllGroups().stream()
                .filter(group -> "HTTP Club Validation".equals(group.getCourseTopic())).findFirst().orElseThrow();
        assertEquals(club.getClubId(), created.getClubId());
        assertEquals(1, participants.count(created.getId()));
    }

    @Test
    void enforcesCsrfAndRequiresAStoredStudentBeforeGroupWrites() throws Exception {
        StudentAccount organizer = student("csrf-organizer", "HTTP CSRF Organizer");
        StudentAccount attendee = student("csrf-attendee", "HTTP CSRF Attendee");
        Group group = createGroup("HTTP Protected Group", organizer, 3, null);
        assertTrue(groups.joinGroup(group.getId(), attendee.id()));
        User admin = new User("HTTP Group Admin");
        String adminEmail = "group-admin@example.test";
        admin.setCredentials(adminEmail, "synthetic-test-fixture");
        admin.markEmailVerified();
        Long adminId = users.saveAndFlush(admin).getUserId();
        sql.update("insert into administrators(user_id) values (?)", adminId);

        mockMvc.perform(get("/groups/new")).andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(get("/groups/new").with(asAccount(adminEmail, "ROLE_ADMIN")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(detailPath(group) + "/join").with(csrf()))
                .andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(post(detailPath(group) + "/join").with(asAccount(adminEmail, "ROLE_ADMIN"))
                        .with(csrf()))
                .andExpect(status().isForbidden());

        for (String path : List.of("/groups", detailPath(group) + "/join", detailPath(group) + "/leave",
                detailPath(group) + "/edit", detailPath(group) + "/cancel",
                detailPath(group) + "/participants/" + attendee.id() + "/remove")) {
            mockMvc.perform(post(path).with(asStudent(organizer))).andExpect(status().isForbidden());
        }
        assertEquals(2, participants.count(group.getId()));
        assertTrue(groups.getGroupById(group.getId()).orElseThrow().isActive(baghdadNow()));
    }

    @Test
    void studentCanJoinAndLeaveAndSeesAccurateRejectionReasons() throws Exception {
        StudentAccount organizer = student("join-organizer", "HTTP Join Organizer");
        StudentAccount attendee = student("join-attendee", "HTTP Join Attendee");
        StudentAccount outsider = student("join-outsider", "HTTP Join Outsider");
        Group group = createGroup("HTTP Seat Workflow", organizer, 2, null);

        mockMvc.perform(action(group, "/join", attendee).param("studentId", outsider.id().toString()))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attributeExists("groupMessage"));
        assertEquals(List.of(attendee.id(), organizer.id()).stream().sorted().toList(), participantIds(group));
        assertJoinRejected(group, outsider, "full");

        mockMvc.perform(action(group, "/leave", attendee).param("studentId", organizer.id().toString()))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attributeExists("groupMessage"));
        assertEquals(List.of(organizer.id()), participantIds(group));

        Club club = club("HTTP Seat Members");
        addMember(organizer, club);
        Group linked = createGroup("HTTP Linked Seat", organizer, 3, club);
        assertJoinRejected(linked, outsider, "club");
        assertEquals(1, participants.count(linked.getId()));
        addMember(attendee, club);
        mockMvc.perform(action(linked, "/join", attendee))
                .andExpect(redirectedUrl(detailPath(linked)))
                .andExpect(flash().attributeExists("groupMessage"));

        Group past = createGroup("HTTP Past Meeting", organizer, 2, null);
        sql.update("update study_groups set meeting_date_time = ? where id = ?",
                baghdadNow().minusDays(1), past.getId());
        assertJoinRejected(past, outsider, "past");
        assertEquals(1, participants.count(past.getId()));

        assertTrue(groups.cancelGroup(group.getId(), organizer.id()));
        assertJoinRejected(group, outsider, "cancel");
        assertEquals(1, participants.count(group.getId()));
    }

    @Test
    void fiveConcurrentHttpJoinsProduceOneWinnerForTheLastSeat() throws Exception {
        StudentAccount organizer = student("race-organizer", "HTTP Race Organizer");
        Group group = createGroup("HTTP Last Available Seat", organizer, 2, null);
        List<StudentAccount> contenders = new ArrayList<>();
        for (int index = 0; index < 5; index++) {
            contenders.add(student("race-contender-" + index, "HTTP Race Contender " + index));
        }
        CyclicBarrier start = new CyclicBarrier(contenders.size());

        try (var pool = Executors.newFixedThreadPool(contenders.size())) {
            List<Future<MvcResult>> joins = new ArrayList<>();
            for (StudentAccount contender : contenders) {
                joins.add(pool.submit(() -> {
                    start.await(15, TimeUnit.SECONDS);
                    return mockMvc.perform(action(group, "/join", contender))
                            .andExpect(redirectedUrl(detailPath(group))).andReturn();
                }));
            }

            int winners = 0;
            int rejected = 0;
            for (Future<MvcResult> join : joins) {
                MvcResult result = join.get(20, TimeUnit.SECONDS);
                if (result.getFlashMap().containsKey("groupMessage")) {
                    winners++;
                } else {
                    assertTrue(result.getFlashMap().get("groupError") instanceof String error
                            && error.toLowerCase(java.util.Locale.ROOT).contains("full"));
                    rejected++;
                }
            }
            assertEquals(1, winners);
            assertEquals(4, rejected);
            assertEquals(2, participants.count(group.getId()));
        }
    }

    @Test
    void directoryFiltersByKeywordClubAndAvailableSeatsAndProtectsTheRoster() throws Exception {
        StudentAccount organizer = student("directory-organizer", "HTTP Directory Organizer");
        StudentAccount attendee = student("directory-attendee", "HTTP Private Attendee");
        StudentAccount outsider = student("directory-outsider", "HTTP Directory Outsider");
        Club club = club("HTTP Directory Club");
        addMember(organizer, club);
        addMember(attendee, club);
        Group open = createGroup("HTTP Directory Open", organizer, 3, club);
        Group full = createGroup("HTTP Directory Full", organizer, 2, club);
        createGroup("HTTP Directory Unlinked", organizer, 3, null);
        assertTrue(groups.joinGroup(open.getId(), attendee.id()));
        assertTrue(groups.joinGroup(full.getId(), attendee.id()));

        mockMvc.perform(get("/groups").param("keyword", " directory ").param("availableOnly", "true")
                        .param("clubId", club.getClubId().toString()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("HTTP Directory Open")))
                .andExpect(content().string(containsString("HTTP Directory Organizer")))
                .andExpect(content().string(containsString("2/3")))
                .andExpect(content().string(not(containsString("HTTP Directory Full"))))
                .andExpect(content().string(not(containsString("HTTP Directory Unlinked"))))
                .andExpect(content().string(not(containsString(attendee.displayName()))));

        String removalAction = "action=\"" + detailPath(open) + "/participants/" + attendee.id() + "/remove\"";
        mockMvc.perform(get(detailPath(open)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(organizer.displayName())))
                .andExpect(content().string(not(containsString(attendee.displayName()))));
        mockMvc.perform(get(detailPath(open)).with(asStudent(outsider)))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(attendee.displayName()))))
                .andExpect(content().string(not(containsString(removalAction))));
        mockMvc.perform(get(detailPath(open)).with(asStudent(attendee)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(attendee.displayName())))
                .andExpect(content().string(not(containsString(removalAction))));
        mockMvc.perform(get(detailPath(open)).with(asStudent(organizer)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(removalAction)));
    }

    @Test
    void organizerCanEditRemoveAndCancelWhileForgedOrganizerIdsGiveNoAuthority() throws Exception {
        StudentAccount organizer = student("manage-organizer", "HTTP Manage Organizer");
        StudentAccount attendee = student("manage-attendee", "HTTP Manage Removed");
        StudentAccount other = student("manage-attendee-2", "HTTP Manage Kept");
        StudentAccount fourth = student("manage-attendee-3", "HTTP Manage Fourth");
        Group group = createGroup("HTTP Organizer Actions", organizer, 4, null);
        for (StudentAccount participant : List.of(attendee, other, fourth)) {
            assertTrue(groups.joinGroup(group.getId(), participant.id()));
        }
        String removePath = "/participants/" + attendee.id() + "/remove";
        for (String denied : List.of(removePath, "/cancel")) {
            mockMvc.perform(action(group, denied, other).param("organizerId", organizer.id().toString()))
                    .andExpect(redirectedUrl(detailPath(group)))
                    .andExpect(flash().attributeExists("groupError"));
        }

        mockMvc.perform(groupForm(action(group, "/edit", other), "Forged topic", futureMeeting().toString(),
                        "Forged room", "4", "Forged description")
                        .param("organizerId", organizer.id().toString()))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attributeExists("groupError"));
        assertEquals("HTTP Organizer Actions", groups.getGroupById(group.getId()).orElseThrow().getCourseTopic());

        mockMvc.perform(groupForm(action(group, "/edit", organizer), group.getCourseTopic(),
                        futureMeeting().toString(), "New study room", "4", "Updated revision plan"))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attributeExists("groupMessage"));
        mockMvc.perform(groupForm(action(group, "/edit", organizer), group.getCourseTopic(),
                        futureMeeting().toString(), "Wrong room", "3", "Wrong plan"))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attribute("groupError", containsStringIgnoringCase("capacity")));
        Group updated = groups.getGroupById(group.getId()).orElseThrow();
        assertEquals("New study room", updated.getVenue());
        assertEquals("Updated revision plan", updated.getDescription());
        assertEquals(4, updated.getMaxCapacity());
        assertTrue(updated.isActive(baghdadNow()));

        mockMvc.perform(action(group, "/leave", organizer))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attribute("groupError", containsStringIgnoringCase("organizer")));
        assertEquals(4, participants.count(group.getId()));
        mockMvc.perform(action(group, removePath, organizer))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attributeExists("groupMessage"));
        assertEquals(3, participants.count(group.getId()));
        mockMvc.perform(get(detailPath(group)).with(asStudent(attendee)))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(other.displayName()))));

        mockMvc.perform(action(group, "/cancel", organizer))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attributeExists("groupMessage"));
        assertEquals(Group.GroupStatus.CANCELLED, groups.getGroupById(group.getId()).orElseThrow()
                .getStatus(participants.count(group.getId()), baghdadNow()));
        assertJoinRejected(group, attendee, "cancel");
    }

    @Test
    void editRejectsMalformedMeetingAndCapacityWithoutChangingTheGroup() throws Exception {
        StudentAccount organizer = student("edit-invalid-details", "HTTP Invalid Edit Organizer");
        Group group = createGroup("HTTP Original Details", organizer, 4, null);

        mockMvc.perform(groupForm(action(group, "/edit", organizer), "Changed topic", "tomorrow",
                        "Changed venue", "4", "Changed description"))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attribute("groupError", "Enter a valid meeting date and time in Baghdad."));
        mockMvc.perform(groupForm(action(group, "/edit", organizer), "Changed topic", futureMeeting().toString(),
                        "Changed venue", "4.5", "Changed description"))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attribute("groupError", "Enter a whole number for capacity."));

        Group unchanged = groups.getGroupById(group.getId()).orElseThrow();
        assertEquals(group.getCourseTopic(), unchanged.getCourseTopic());
        assertEquals(group.getVenue(), unchanged.getVenue());
        assertEquals(group.getMaxCapacity(), unchanged.getMaxCapacity());
    }

    private void assertCreationRejected(StudentAccount actor, String meeting, String capacity) throws Exception {
        mockMvc.perform(groupForm(post("/groups"), "HTTP Invalid Meeting", meeting, "Library", capacity, "")
                        .with(asStudent(actor)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(view().name("group-create"))
                .andExpect(model().attributeExists("groupError"));
    }

    private void assertJoinRejected(Group group, StudentAccount actor, String reason) throws Exception {
        mockMvc.perform(action(group, "/join", actor))
                .andExpect(redirectedUrl(detailPath(group)))
                .andExpect(flash().attribute("groupError", containsStringIgnoringCase(reason)));
    }

    private StudentAccount student(String name, String displayName) {
        String email = "group-" + name + "@example.test";
        Student student = new Student(displayName, "Science", 2, List.of(), List.of());
        student.setCredentials(email, "synthetic-test-fixture");
        student.markEmailVerified();
        return new StudentAccount(users.saveAndFlush(student).getUserId(), email, displayName);
    }

    private Club club(String name) {
        return clubs.save(new Club(name, "Academic", "Study sessions"));
    }

    private void addMember(StudentAccount student, Club club) {
        assertEquals(ClubRepository.JoinStatus.ADDED, clubs.tryAddUniqueMembership(student.id(), club.getClubId()));
    }

    private Group createGroup(String topic, StudentAccount organizer, int capacity, Club club) {
        Long clubId = club == null ? null : club.getClubId();
        return groups.createGroup(topic, futureMeeting(), "Library", capacity, organizer.id(), clubId);
    }

    private List<Long> participantIds(Group group) {
        return sql.queryForList("select student_id from group_participants where group_id = ? order by student_id",
                Long.class, group.getId());
    }

    private static MockHttpServletRequestBuilder groupForm(MockHttpServletRequestBuilder request, String topic,
            String meeting, String venue, String capacity, String description) {
        return request.param("courseTopic", topic).param("meetingDateTime", meeting).param("venue", venue)
                .param("maxCapacity", capacity).param("description", description);
    }

    private static MockHttpServletRequestBuilder action(Group group, String suffix, StudentAccount actor) {
        return post(detailPath(group) + suffix).with(asStudent(actor)).with(csrf());
    }

    private static RequestPostProcessor asStudent(StudentAccount actor) {
        return asAccount(actor.email(), "ROLE_STUDENT");
    }

    private static RequestPostProcessor asAccount(String email, String role) {
        return authentication(UsernamePasswordAuthenticationToken.authenticated(email, null,
                AuthorityUtils.createAuthorityList(role)));
    }

    private static String detailPath(Group group) {
        return "/groups/" + group.getId();
    }

    private static LocalDateTime futureMeeting() {
        return baghdadNow().plusDays(2).truncatedTo(ChronoUnit.MINUTES);
    }

    private static LocalDateTime baghdadNow() {
        return LocalDateTime.now(BAGHDAD);
    }

    private record StudentAccount(Long id, String email, String displayName) {
    }
}
