package edu.ukh.connect.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.PublicStudentProfile;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.model.User;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.StudentService;
import jakarta.persistence.EntityManager;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Verifies US-02 profile ownership/privacy boundaries and AuthenticatedAccountResolver trust rules (NFR-06, NFR-07).
 */
@Transactional
class StudentProfileAndResolverSecurityTest extends DatabaseTest {

    private static final String TEST_PASSWORD_HASH =
            "pbkdf2$210000$syntheticSaltValue0000000000000000$syntheticHashValue0000000000000000";

    @Autowired
    private StudentService studentService;

    @Autowired
    private AuthenticatedAccountResolver accountResolver;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void studentCannotEditAnotherStudentsProfileAndPublicProfileHidesCredentials() throws Exception {
        Student owner = createStudentWithEmail("Owner Student");
        Student peer = createStudentWithEmail("Peer Student");
        User admin = createAdminWithEmail("Non-Student Admin");

        assertThrows(SecurityException.class, () -> studentService.updateProfile(
                owner.getUserId(), peer.getUserId(), "Tampered Name", "Physics", 4,
                List.of("PHY101"), List.of("Tampering")));
        assertThrows(SecurityException.class, () -> studentService.updateProfile(
                owner.getUserId(), null, "Anonymous Edit", "Physics", 4,
                List.of("PHY101"), List.of("Anon")));
        assertThrows(SecurityException.class, () -> studentService.updateProfile(
                owner.getUserId(), admin.getUserId(), "Admin Edit", "Physics", 4,
                List.of("PHY101"), List.of("Admin")));

        assertThrows(SecurityException.class, () -> studentService.getPublicProfile(owner.getUserId(), null));
        assertThrows(SecurityException.class, () -> studentService.getPublicProfile(
                owner.getUserId(), admin.getUserId()));

        PublicStudentProfile publicProfile = studentService.getPublicProfile(
                owner.getUserId(), peer.getUserId()).orElseThrow();
        assertEquals("Owner Student", publicProfile.displayName());
        assertThrows(UnsupportedOperationException.class, () -> publicProfile.courses().add("INJECTED"));
        assertThrows(UnsupportedOperationException.class, () -> publicProfile.interests().add("INJECTED"));

        String json = objectMapper.writeValueAsString(publicProfile);
        assertTrue(json.contains("Owner Student"));
        assertFalse(json.contains("@ukh.edu.krd"));
        assertFalse(json.contains("email"));
        assertFalse(json.contains("password"));
    }

    @Test
    void resolverOnlyResolvesAuthenticatedStoredStudentEmails() {
        Student student = createStudentWithEmail("Resolved Student");
        User admin = createAdminWithEmail("Resolved Admin");
        String studentEmail = "profile.student." + student.getUserId() + "@ukh.edu.krd";
        String adminEmail = "profile.admin." + admin.getUserId() + "@ukh.edu.krd";

        Authentication validStudentAuth = UsernamePasswordAuthenticationToken.authenticated(
                "  " + studentEmail.toUpperCase() + "  ", null, List.of());
        Authentication validAdminAuth = UsernamePasswordAuthenticationToken.authenticated(
                adminEmail, null, List.of());
        Authentication unauthenticatedAuth = UsernamePasswordAuthenticationToken.unauthenticated(
                studentEmail, null);
        Authentication anonymousAuth = new AnonymousAuthenticationToken(
                "anon-key", studentEmail, List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS")));
        Authentication malformedEmailAuth = UsernamePasswordAuthenticationToken.authenticated(
                "not-an-email", null, List.of());
        Authentication unknownEmailAuth = UsernamePasswordAuthenticationToken.authenticated(
                "missing.user@ukh.edu.krd", null, List.of());

        assertEquals(student.getUserId(), accountResolver.resolveStudentId(validStudentAuth).orElseThrow());
        assertTrue(accountResolver.resolveStudentId(null).isEmpty());
        assertTrue(accountResolver.resolveStudentId(validAdminAuth).isEmpty());
        assertTrue(accountResolver.resolveStudentId(unauthenticatedAuth).isEmpty());
        assertTrue(accountResolver.resolveStudentId(anonymousAuth).isEmpty());
        assertTrue(accountResolver.resolveStudentId(malformedEmailAuth).isEmpty());
        assertTrue(accountResolver.resolveStudentId(unknownEmailAuth).isEmpty());
    }

    private Student createStudentWithEmail(String displayName) {
        Student student = userRepository.saveAndFlush(
                new Student(displayName, "Computer Science", 3, List.of("CSE301"), List.of("Security")));
        String email = "profile.student." + student.getUserId() + "@ukh.edu.krd";
        jdbcTemplate.update("update accounts set email = ?, password_hash = ?, email_verified_at = now() where user_id = ?",
                email, TEST_PASSWORD_HASH, student.getUserId());
        entityManager.flush();
        entityManager.clear();
        return student;
    }

    private User createAdminWithEmail(String displayName) {
        User admin = userRepository.saveAndFlush(new User(displayName));
        String email = "profile.admin." + admin.getUserId() + "@ukh.edu.krd";
        jdbcTemplate.update("insert into administrators(user_id) values (?)", admin.getUserId());
        jdbcTemplate.update("update accounts set email = ?, password_hash = ?, email_verified_at = now() where user_id = ?",
                email, TEST_PASSWORD_HASH, admin.getUserId());
        entityManager.flush();
        entityManager.clear();
        return admin;
    }
}