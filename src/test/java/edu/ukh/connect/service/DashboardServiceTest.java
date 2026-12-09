package edu.ukh.connect.service;

import edu.ukh.connect.DatabaseTest;
import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.DashboardClubFeed;
import edu.ukh.connect.model.DashboardClubFeed.JoinedClub;
import edu.ukh.connect.model.DashboardDetails;
import edu.ukh.connect.model.GroupSummary;
import edu.ukh.connect.model.Student;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Verifies the dashboard's club feed and upcoming study group visibility. */
class DashboardServiceTest extends DatabaseTest {
    @Autowired private DashboardService dashboard;
    @Autowired private ClubService clubs;
    @Autowired private ClubRepository clubRepository;
    @Autowired private AnnouncementService announcements;
    @Autowired private AdminService admins;
    @Autowired private GroupService groups;
    @Autowired private UserRepository users;
    @Autowired private JdbcTemplate sql;

    @Test
    void feedOrdersVisiblePostsAcrossActiveJoinedClubsAndExcludesOtherPosts() {
        Long leaderId = student("Test leader");
        Long memberId = student("Test member");
        Long firstClubId = club("First club", leaderId);
        Long secondClubId = club("Second club", leaderId);
        Long outsiderClubId = club("Other club", leaderId);
        Long archivedClubId = club("Archived club", leaderId);
        assertTrue(clubs.joinClub(memberId, firstClubId).isSuccess());
        assertTrue(clubs.joinClub(memberId, secondClubId).isSuccess());
        assertTrue(clubs.joinClub(memberId, archivedClubId).isSuccess());

        Long olderId = publish(firstClubId, leaderId, "Older update");
        Long latestId = publish(secondClubId, leaderId, "Latest update");
        Long hiddenId = publish(firstClubId, leaderId, "Moderated update");
        publish(outsiderClubId, leaderId, "Other club update");
        publish(archivedClubId, leaderId, "Archived club update");
        assertTrue(clubRepository.archiveById(archivedClubId));
        Long adminId = student("Test admin");
        sql.update("insert into administrators(user_id) values (?)", adminId);
        assertTrue(admins.hideAnnouncement(adminId, hiddenId, "Test moderation"));

        DashboardClubFeed feed = dashboard.getClubFeed(memberId);

        assertEquals(List.of(new JoinedClub(firstClubId, "First club"), new JoinedClub(secondClubId, "Second club")),
                feed.joinedClubs());
        assertEquals(List.of(latestId, olderId),
                feed.announcements().stream().map(Announcement::getAnnouncementId).toList());

        assertTrue(clubs.leaveClub(memberId, firstClubId).isSuccess());
        DashboardClubFeed afterLeaving = dashboard.getClubFeed(memberId);
        assertEquals(List.of(new JoinedClub(secondClubId, "Second club")), afterLeaving.joinedClubs());
        assertEquals(List.of(latestId),
                afterLeaving.announcements().stream().map(Announcement::getAnnouncementId).toList());
    }

    @Test
    void feedIsEmptyWithoutMembershipsOrAValidRequester() {
        Long leaderId = student("Test leader");
        Long clubId = club("Test club", leaderId);
        publish(clubId, leaderId, "Members only");
        Long nonmemberId = student("Test nonmember");
        DashboardClubFeed emptyFeed = new DashboardClubFeed(List.of(), List.of());

        assertEquals(emptyFeed, dashboard.getClubFeed(nonmemberId));
        assertEquals(emptyFeed, dashboard.getClubFeed(Long.MAX_VALUE));
        assertEquals(emptyFeed, dashboard.getClubFeed(null));
        assertEquals(emptyFeed, dashboard.getClubFeed(0L));
    }

    @Test
    void dashboardCombinesTheClubFeedWithOnlyTheStudentsUpcomingGroups() {
        Long requesterId = student("Test requester");
        Long otherId = student("Test organizer");
        Long clubId = club("Test club", otherId);
        assertTrue(clubs.joinClub(requesterId, clubId).isSuccess());
        Long announcementId = publish(clubId, otherId, "Club update");

        LocalDateTime meeting = LocalDateTime.now(AdminService.BAGHDAD_ZONE).plusDays(1).withNano(0);
        Long joinedId = groups.createGroup("Robotics", meeting.plusHours(1), "Library", 3, otherId, null).getId();
        assertTrue(groups.joinGroup(joinedId, requesterId));
        Long organizedId = groups.createGroup("Math", meeting, "Lab", 2, requesterId, null).getId();
        groups.createGroup("Other session", meeting, "Hall", 3, otherId, null);
        Long cancelledId = groups.createGroup("Cancelled", meeting, "Hall", 3, requesterId, null).getId();
        assertTrue(groups.cancelGroup(cancelledId, requesterId));

        DashboardDetails details = dashboard.getDashboard(requesterId);

        assertEquals(List.of(new JoinedClub(clubId, "Test club")), details.clubFeed().joinedClubs());
        assertEquals(List.of(announcementId),
                details.clubFeed().announcements().stream().map(Announcement::getAnnouncementId).toList());
        assertEquals(List.of(
                new GroupSummary(organizedId, "Math", meeting, "Lab", "Test requester", 1, 2),
                new GroupSummary(joinedId, "Robotics", meeting.plusHours(1), "Library", "Test organizer", 2, 3)),
                details.upcomingGroups());
    }

    @Test
    void dashboardReturnsEmptySectionsForAStudentWithoutActivityOrAnAbsentRequester() {
        Long studentId = student("Test student");
        DashboardDetails empty = new DashboardDetails(new DashboardClubFeed(List.of(), List.of()), List.of());

        assertEquals(empty, dashboard.getDashboard(studentId));
        assertEquals(empty, dashboard.getDashboard(null));
    }

    private Long student(String name) {
        return users.saveAndFlush(new Student(name, "Science", 2, List.of(), List.of())).getUserId();
    }

    private Long club(String name, Long leaderId) {
        Club club = new Club(name, "Science", "Test club description");
        club.assignLeader(leaderId);
        return clubRepository.save(club).getClubId();
    }

    private Long publish(Long clubId, Long leaderId, String title) {
        return announcements.publish(clubId, leaderId, title, "Test announcement body").getAnnouncementId();
    }
}
