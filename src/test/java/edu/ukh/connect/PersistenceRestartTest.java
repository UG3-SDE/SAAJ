package edu.ukh.connect;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.UserRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.GroupService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.*;

/** Starts two independent application contexts against the same migrated PostgreSQL schema. */
class PersistenceRestartTest {
    private final String schema = "restart_" + UUID.randomUUID().toString().replace("-", "");

    private ServletWebServerApplicationContext start() {
        return (ServletWebServerApplicationContext) new SpringApplicationBuilder(UkhConnectApplication.class)
                .profiles("test").run("--server.port=0", "--server.address=127.0.0.1",
                        "--spring.flyway.schemas=" + schema,
                        "--spring.jpa.properties.hibernate.default_schema=" + schema,
                        "--spring.datasource.hikari.connection-init-sql=set search_path to " + schema);
    }

    @Test
    void committedDataAndHomepageSurviveRestart() throws Exception {
        Long clubId;
        Long userId;
        Long announcementId;
        Long groupId;
        try (var first = start()) {
            JdbcTemplate sql = first.getBean(JdbcTemplate.class);
            Student student = new Student("Demo lead", "Engineering", 3, List.of("CSE301"), List.of("Chess"));
            userId = first.getBean(UserRepository.class).saveAndFlush(student).getUserId();
            sql.update("insert into administrators values (?)", userId);
            AdminService admin = first.getBean(AdminService.class);
            Club club = admin.createClub(userId, "Persistence club", "Science", "A synthetic club");
            clubId = club.getClubId();
            assertTrue(admin.assignClubLeader(userId, clubId, userId));
            assertThrows(DataIntegrityViolationException.class, () -> sql.update(
                    "insert into club_memberships(club_id, student_id) values (?, ?)", clubId, userId));
            assertThrows(DataIntegrityViolationException.class, () -> sql.update(
                    "insert into club_memberships(club_id, student_id) values (?, -1)", clubId));
            Group group = first.getBean(GroupService.class).createGroup("Database study",
                    LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(3), "Library", 2, userId, clubId);
            groupId = group.getId();
            assertThrows(DataIntegrityViolationException.class, () -> sql.update(
                    "insert into group_participants values (?, ?)", groupId, userId));
            Announcement notice = first.getBean(AnnouncementRepository.class)
                    .saveAndFlush(new Announcement(clubId, "Demo notice", "Synthetic content"));
            announcementId = notice.getAnnouncementId();
            assertTrue(admin.hideAnnouncement(userId, announcementId, "Sample moderation"));

            TransactionTemplate transaction = new TransactionTemplate(first.getBean(PlatformTransactionManager.class));
            transaction.executeWithoutResult(status -> {
                admin.cancelStudyGroup(userId, groupId, "Rollback test");
                status.setRollbackOnly();
            });
        }

        try (var second = start()) {
            Student saved = (Student) second.getBean(UserRepository.class).findById(userId).orElseThrow();
            assertEquals(List.of("CSE301"), saved.getCourses());
            assertEquals(List.of("Chess"), saved.getInterests());
            ClubRepository clubs = second.getBean(ClubRepository.class);
            assertEquals(5, clubs.count());
            assertTrue(clubs.findMembership(clubId, userId).isPresent());
            assertTrue(clubs.findById(clubId).orElseThrow().isLeader(userId));
            assertEquals("Demo notice", second.getBean(AnnouncementRepository.class)
                    .findById(announcementId).orElseThrow().getTitle());
            assertEquals(1, second.getBean(ParticipantRepository.class).count(groupId));
            assertEquals(3, second.getBean(GroupService.class).getAllGroups().size());
            assertTrue(second.getBean(GroupService.class).getGroupById(groupId).orElseThrow()
                    .isActive(LocalDateTime.now(AdminService.BAGHDAD_ZONE)));
            AdminService admin = second.getBean(AdminService.class);
            assertTrue(second.getBean(AnnouncementRepository.class).findVisibleForMember(clubId, userId).isEmpty());
            assertTrue(admin.isAnnouncementHidden(announcementId));
            assertEquals(1, admin.getModerationLog(userId).size());
            URI home = URI.create("http://127.0.0.1:" + second.getWebServer().getPort() + "/");
            var page = HttpClient.newHttpClient().send(HttpRequest.newBuilder(home).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertEquals(200, page.statusCode());
            assertTrue(page.body().contains("Persistence club"));
            assertTrue(page.body().contains("UKH Movie Club"));
        }
    }
}
