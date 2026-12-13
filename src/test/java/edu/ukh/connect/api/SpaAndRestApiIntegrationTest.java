package edu.ukh.connect.api;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.ukh.connect.DatabaseTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/** Verifies the migrated React SPA routes and REST API adapters backed by SAAJ's authoritative services. */
@AutoConfigureMockMvc
@TestPropertySource(properties = "ukh.ui.mode=spa")
class SpaAndRestApiIntegrationTest extends DatabaseTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper json;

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
        MockHttpSession session = new MockHttpSession();
        String csrf = fetchCsrf(session);

        mockMvc.perform(post("/api/auth/register")
                        .session(session)
                        .header("X-CSRF-TOKEN", csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"migrated.student@ukh.edu.krd",
                                 "password":"StrongPassword123!",
                                 "displayName":"Migrated Student"}
                                """))
                .andExpect(status().isCreated());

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
                .andExpect(jsonPath("$.totalSessions").value(868));

        mockMvc.perform(get("/api/schedules/rooms/free").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms").isArray());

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
    }

    private String fetchCsrf(MockHttpSession session) throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf").session(session))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return body.get("token").asText();
    }
}
