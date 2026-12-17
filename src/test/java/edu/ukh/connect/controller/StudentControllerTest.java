package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.PublicStudentProfile;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.VerifiedAccounts;
import edu.ukh.connect.service.StudentService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Verifies access, response privacy and owner-only edits for student profiles (US-02). */
@AutoConfigureMockMvc
class StudentControllerTest extends DatabaseTest {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthenticationService accounts;

    @Autowired
    private StudentService students;

    @Autowired
    private UserRepository users;

    @Test
    void signedInStudentSeesOnlyPublicProfileFields() throws Exception {
        String targetEmail = "profile-target@example.test";
        String targetPassword = UUID.randomUUID().toString();
        Student target = VerifiedAccounts.register(accounts, "Profile Target", targetEmail, targetPassword, "Engineering", 3);
        students.updateProfile(target.getUserId(), target.getUserId(), "Profile Target", "Engineering", 3,
                List.of("Software Engineering"), List.of("Robotics <Lab>"));

        String page = mockMvc.perform(get("/students/{studentId}", target.getUserId()).session(signInStudent()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<h1>Profile Target</h1>")))
                .andExpect(content().string(containsString("<dd>Engineering</dd>")))
                .andExpect(content().string(containsString("<dd>3</dd>")))
                .andExpect(content().string(containsString("<li>Software Engineering</li>")))
                .andExpect(content().string(containsString("<li>Robotics &lt;Lab&gt;</li>")))
                .andReturn().getResponse().getContentAsString();

        assertFalse(page.contains(targetEmail));
        assertFalse(page.contains(targetPassword));
        assertTrue(users.findById(target.getUserId()).orElseThrow().matchesPasswordHash(hash -> !page.contains(hash)));
    }

    @Test
    void profileRequiresAStoredSignedInStudent() throws Exception {
        mockMvc.perform(get("/students/1"))
                .andExpect(redirectedUrlPattern("**/login"));
        mockMvc.perform(get("/students/1").with(user("unknown-student@example.test").roles("STUDENT")))
                .andExpect(status().isForbidden());
    }

    @Test
    void signedInStudentReceivesNotFoundForAMissingProfile() throws Exception {
        mockMvc.perform(get("/students/{studentId}", Long.MAX_VALUE).session(signInStudent()))
                .andExpect(status().isNotFound());
    }

    @Test
    void ownerSavesAllFiveFieldsAndTheProfileShowsTheUpdate() throws Exception {
        TestStudent owner = registerStudent();
        mockMvc.perform(get("/students/{studentId}", owner.id()).session(owner.session()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Save Profile")));

        mockMvc.perform(profileEdit(owner.id(), owner.session(), "Updated Student", "Science").with(csrf()))
                .andExpect(redirectedUrl("/students/" + owner.id()))
                .andExpect(flash().attribute("successMessage", "Profile updated."));

        mockMvc.perform(get("/students/{studentId}", owner.id()).session(owner.session()))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<h1>Updated Student</h1>")))
                .andExpect(content().string(containsString("<dd>Science</dd>")))
                .andExpect(content().string(containsString("<dd>3</dd>")))
                .andExpect(content().string(containsString("<li>Software Design, Lab</li>")))
                .andExpect(content().string(containsString("<li>Robotics</li>")));
        assertEquals(new PublicStudentProfile("Updated Student", "Science", 3,
                List.of("Software Design, Lab", "Databases"), List.of("Robotics", "Writing")), profileOf(owner));
    }

    @Test
    void anotherStudentCannotEditEvenWithAnOwnerIdParameter() throws Exception {
        TestStudent owner = registerStudent();
        MockHttpSession viewer = signInStudent();
        PublicStudentProfile original = profileOf(owner);

        mockMvc.perform(get("/students/{studentId}", owner.id()).session(viewer))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("Save Profile"))));
        mockMvc.perform(profileEdit(owner.id(), viewer, "Changed Name", "Science").with(csrf())
                        .param("requesterId", owner.id().toString()))
                .andExpect(status().isForbidden());
        assertEquals(original, profileOf(owner));
    }

    @Test
    void invalidEditAndMissingCsrfLeaveTheProfileUnchanged() throws Exception {
        TestStudent owner = registerStudent();
        PublicStudentProfile original = profileOf(owner);

        mockMvc.perform(profileEdit(owner.id(), owner.session(), "Changed Name", " ").with(csrf()))
                .andExpect(redirectedUrl("/students/" + owner.id()))
                .andExpect(flash().attribute("errorMessage", "Department cannot be empty."));
        assertEquals(original, profileOf(owner));
        mockMvc.perform(profileEdit(owner.id(), owner.session(), "Changed Name", "Science"))
                .andExpect(status().isForbidden());
        assertEquals(original, profileOf(owner));
    }

    private MockHttpServletRequestBuilder profileEdit(
            Long studentId, MockHttpSession session, String name, String department) {
        return post("/students/{studentId}/edit", studentId).session(session)
                .param("displayName", name).param("department", department).param("yearOfStudy", "3")
                .param("courses", "Software Design, Lab\r\nDatabases")
                .param("interests", "Robotics\n\nWriting");
    }

    private PublicStudentProfile profileOf(TestStudent student) {
        return students.getPublicProfile(student.id(), student.id()).orElseThrow();
    }

    private MockHttpSession signInStudent() throws Exception {
        return registerStudent().session();
    }

    private TestStudent registerStudent() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String password = UUID.randomUUID().toString();
        Student student = VerifiedAccounts.register(accounts, "Profile Viewer", email, password, "Engineering", 2);
        MockHttpSession session = (MockHttpSession) mockMvc.perform(post("/login").with(csrf())
                        .param("email", email).param("password", password))
                .andExpect(authenticated().withUsername(email))
                .andReturn().getRequest().getSession(false);
        return new TestStudent(student.getUserId(), session);
    }

    private record TestStudent(Long id, MockHttpSession session) {
    }
}
