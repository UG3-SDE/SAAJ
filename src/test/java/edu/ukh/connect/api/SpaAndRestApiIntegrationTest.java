package edu.ukh.connect.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThan;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.service.VerificationMailDelivery;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/** Verifies the migrated React SPA routes and REST API adapters backed by SAAJ's authoritative services. */
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@TestPropertySource(properties = "ukh.ui.mode=spa")
class SpaAndRestApiIntegrationTest extends DatabaseTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper json;

    @MockitoBean
    private VerificationMailDelivery mail;

    @Test
    void spaRoutesServeReactEntrypointAndApiRejectsAnonymousWithJson401() throws Exception {
        for (String path : new String[]{"/", "/dashboard", "/clubs", "/schedules", "/calendar", "/admin"}) {
            mockMvc.perform(get(path))
                    .andExpect(status().isOk())
                    .andExpect(forwardedUrl("/index.html"));
        }
        mockMvc.perform(get("/index.html"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("id=\"root\"")));
        mockMvc.perform(get("/api/dashboard"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void registerLoginAndExercisePortalScheduleAndProposalApis() throws Exception {
        MockHttpSession signup = new MockHttpSession();
        String signupCsrf = fetchCsrf(signup);
        String email = "migrated.student@ukh.edu.krd";
        MvcResult requested = mockMvc.perform(post("/api/auth/verification/request")
                        .session(signup)
                        .header("X-CSRF-TOKEN", signupCsrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("email", email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.step").value("CODE"))
                .andReturn();
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq(email), code.capture());
        MvcResult verified = mockMvc.perform(post("/api/auth/verification/verify")
                        .session(signup)
                        .header("X-CSRF-TOKEN", signupCsrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("code", code.getValue(), "flowId", flowId(requested)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.step").value("REGISTER"))
                .andReturn();

        mockMvc.perform(post("/api/auth/register")
                        .session(signup)
                        .header("X-CSRF-TOKEN", signupCsrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("flowId", flowId(verified),
                                "password", "StrongPassword123!", "displayName", "Migrated Student"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.admin").value(false));
        mockMvc.perform(get("/api/auth/session").session(signup))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Migrated Student"));

        MockHttpSession session = new MockHttpSession();
        String csrf = fetchCsrf(session);
        mockMvc.perform(post("/api/auth/login")
                        .session(session)
                        .header("X-CSRF-TOKEN", csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"migrated.student@ukh.edu.krd",
                                 "password":"StrongPassword123!"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Migrated Student"))
                .andExpect(jsonPath("$.admin").value(false));

        String nextCsrf = fetchCsrf(session);

        mockMvc.perform(get("/api/profiles/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("migrated.student@ukh.edu.krd"))
                .andExpect(jsonPath("$.profile.displayName").value("Migrated Student"));

        mockMvc.perform(get("/api/dashboard").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.joinedClubs").isArray())
                .andExpect(jsonPath("$.upcomingGroups").isArray());

        mockMvc.perform(get("/api/schedules/meta").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSessions").value(868))
                .andExpect(jsonPath("$.departments.length()").value(greaterThan(0)));

        mockMvc.perform(get("/api/schedules").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(greaterThan(0)));

        mockMvc.perform(get("/api/schedules?mine=true").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray());

        mockMvc.perform(get("/api/schedules/preferences").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinnedSessionIds").isArray());

        mockMvc.perform(get("/api/schedules/rooms/free").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(greaterThan(0)));

        mockMvc.perform(get("/api/study-groups?scope=mine").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray());

        mockMvc.perform(get("/api/clubs").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(greaterThan(0)));

        mockMvc.perform(put("/api/profiles/me")
                        .session(session)
                        .header("X-CSRF-TOKEN", nextCsrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName":"Migrated Student",
                                 "department":"Computer Science",
                                 "yearOfStudy":3,
                                 "courses":["CSE301"],
                                 "interests":["AI"]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.courses[0]").value("CSE301"));

        mockMvc.perform(delete("/api/schedules/preferences")
                        .session(session)
                        .header("X-CSRF-TOKEN", nextCsrf))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/study-groups")
                        .session(session)
                        .header("X-CSRF-TOKEN", nextCsrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"CSE301 Final Review",
                                 "topic":"CSE301",
                                 "description":"Reviewing design patterns together",
                                 "meetingAt":"2030-05-15T14:00:00+03:00",
                                 "location":"Library Room 2",
                                 "capacity":5}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("CSE301 Final Review"))
                .andExpect(jsonPath("$.organizer").value(true));

        mockMvc.perform(post("/api/club-requests")
                        .session(session)
                        .header("X-CSRF-TOKEN", nextCsrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"UKH Quantum Computing Club",
                                 "category":"Technology",
                                 "shortDescription":"Exploring quantum algorithms",
                                 "description":"Weekly student workshops on quantum circuits and Qiskit."}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.name").value("UKH Quantum Computing Club"));

        mockMvc.perform(get("/api/club-requests/mine").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("UKH Quantum Computing Club"));

        mockMvc.perform(post("/api/auth/logout")
                        .session(session)
                        .header("X-CSRF-TOKEN", nextCsrf))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/auth/session").session(session))
                .andExpect(status().isUnauthorized());
    }

    private String flowId(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString()).get("flowId").asText();
    }

    private String fetchCsrf(MockHttpSession session) throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf").session(session))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return body.get("token").asText();
    }
}
