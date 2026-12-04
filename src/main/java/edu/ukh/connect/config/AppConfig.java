package edu.ukh.connect.config;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.ClubService;
import edu.ukh.connect.service.GroupService;
import edu.ukh.connect.service.MembershipService;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Configures application beans and synthetic demo seed data (NFR-04, NFR-08).
 */
@Configuration
public class AppConfig {

    public static final Long DEMO_ADMIN_ID = 99L;
    public static final Long DEMO_STUDENT_ONE_ID = 101L;
    public static final Long DEMO_STUDENT_TWO_ID = 102L;

    private static final Long MOVIE_CLUB_ID = 1L;
    private static final Long ENGINEERING_CLUB_ID = 2L;
    private static final Long SPORTS_CLUB_ID = 3L;
    private static final Long MEDICAL_CLUB_ID = 4L;
    private static final int ENGINEERING_GROUP_CAPACITY = 6;
    private static final int MATH_GROUP_CAPACITY = 4;
    private static final int TWO_DAYS_AHEAD = 2;
    private static final int FOUR_DAYS_AHEAD = 4;
    private static final int SESSION_ONE_HOUR = 14;
    private static final int SESSION_TWO_HOUR = 16;
    private static final int SESSION_TWO_MINUTE = 30;

    /**
     * Creates the club repository seeded with four synthetic UKH campus clubs.
     */
    @Bean
    public ClubRepository clubRepository() {
        ClubRepository repository = new ClubRepository();

        Club movieClub = new Club(
                MOVIE_CLUB_ID,
                "UKH Movie Club",
                "Movie",
                "Weekly film screenings, discussions, and student cinema nights.");
        movieClub.assignLeader(DEMO_STUDENT_ONE_ID);
        movieClub.addMember(DEMO_STUDENT_TWO_ID);

        Club engineeringClub = new Club(
                ENGINEERING_CLUB_ID,
                "UKH Engineering Club",
                "Engineering",
                "Hands-on robotics builds, coding workshops, and technical project talks.");
        engineeringClub.assignLeader(DEMO_STUDENT_TWO_ID);
        engineeringClub.addMember(DEMO_STUDENT_ONE_ID);

        Club sportsClub = new Club(
                SPORTS_CLUB_ID,
                "UKH Sports Club",
                "Sports",
                "Campus football, basketball, and fitness sessions open to all students.");
        sportsClub.addMember(DEMO_STUDENT_TWO_ID);

        Club medicalClub = new Club(
                MEDICAL_CLUB_ID,
                "UKH Medical Club",
                "Medical",
                "Campus health awareness campaigns, seminars, and peer study circles.");

        repository.save(movieClub);
        repository.save(engineeringClub);
        repository.save(sportsClub);
        repository.save(medicalClub);
        return repository;
    }

    /**
     * Creates the club management service.
     */
    @Bean
    public ClubService clubService(ClubRepository clubRepository) {
        return new ClubService(clubRepository);
    }

    /**
     * Creates the club membership service.
     */
    @Bean
    public MembershipService membershipService(ClubRepository clubRepository) {
        return new MembershipService(clubRepository);
    }

    /**
     * Creates the study group service seeded with sample upcoming sessions in Asia/Baghdad time.
     */
    @Bean
    public GroupService groupService(ClubRepository clubRepository) {
        GroupService service = new GroupService(clubRepository);
        LocalDateTime now = LocalDateTime.now(AdminService.BAGHDAD_ZONE);

        service.createGroup(
                "CSE301 Software Engineering Review",
                now.plusDays(TWO_DAYS_AHEAD)
                        .withHour(SESSION_ONE_HOUR)
                        .truncatedTo(ChronoUnit.HOURS),
                "Building B - Room 204",
                ENGINEERING_GROUP_CAPACITY,
                DEMO_STUDENT_ONE_ID,
                ENGINEERING_CLUB_ID);

        service.createGroup(
                "MATH201 Linear Algebra Problem Session",
                now.plusDays(FOUR_DAYS_AHEAD)
                        .withHour(SESSION_TWO_HOUR)
                        .truncatedTo(ChronoUnit.HOURS)
                        .plusMinutes(SESSION_TWO_MINUTE),
                "Library Study Room 3",
                MATH_GROUP_CAPACITY,
                DEMO_STUDENT_TWO_ID,
                null);

        return service;
    }

    /**
     * Creates the administrator service with server-side authorized admin IDs.
     */
    @Bean
    public AdminService adminService(ClubRepository clubRepository, GroupService groupService) {
        return new AdminService(clubRepository, groupService, Set.of(DEMO_ADMIN_ID));
    }
}