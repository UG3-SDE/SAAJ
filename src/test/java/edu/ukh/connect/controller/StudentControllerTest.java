package edu.ukh.connect.controller;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AuthenticationService;
import edu.ukh.connect.service.StudentService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Verifies access and response privacy for student profile views (US-02 AC2). */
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
        Student target = accounts.register("Profile Target", targetEmail, targetPassword, "Engineering", 3);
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

    private MockHttpSession signInStudent() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String password = UUID.randomUUID().toString();
        accounts.register("Profile Viewer", email, password, "Engineering", 2);
        return (MockHttpSession) mockMvc.perform(post("/login").with(csrf())
                        .param("email", email).param("password", password))
                .andExpect(authenticated().withUsername(email))
                .andReturn().getRequest().getSession(false);
    }
}
