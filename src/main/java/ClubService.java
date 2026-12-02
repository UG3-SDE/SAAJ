import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Coordinates club discovery, membership workflows, and leader-scoped club edits
 * (US-03, US-04, US-05, US-12, NFR-06, SD-02).
 */
public class ClubService {

    private final ClubRepository clubRepository;

    public ClubService(ClubRepository clubRepository) {
        this.clubRepository = Objects.requireNonNull(clubRepository, "ClubRepository cannot be null.");
    }

    public List<Club> getActiveClubs() {
        return clubRepository.findAllActive();
    }

    public List<Club> getActiveClubsByCategory(String category) {
        return clubRepository.findActiveByCategory(category);
    }

    public List<Club> searchActiveClubs(String category, String keyword) {
        return clubRepository.searchActive(category, keyword);
    }

    public Optional<Club> getClubById(Long clubId) {
        return clubRepository.findById(clubId);
    }

    public Optional<Club> getActiveClubById(Long clubId) {
        return clubRepository.findById(clubId)
                .filter(club -> !club.isArchived());
    }

    public List<Club> getJoinedClubs(Long studentId) {
        return clubRepository.findByMemberId(studentId);
    }

    public List<Club> getLedClubs(Long studentId) {
        return clubRepository.findByLeaderId(studentId);
    }

    public boolean isMember(Long studentId, Long clubId) {
        if (isInvalidId(studentId) || isInvalidId(clubId)) {
            return false;
        }
        return clubRepository.findById(clubId)
                .map(club -> club.isMember(studentId))
                .orElse(false);
    }

    public boolean isLeader(Long studentId, Long clubId) {
        if (isInvalidId(studentId) || isInvalidId(clubId)) {
            return false;
        }
        return clubRepository.findById(clubId)
                .map(club -> club.isLeader(studentId))
                .orElse(false);
    }

    public int getMemberCount(Long clubId) {
        return clubRepository.getMemberCount(clubId);
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < Club.MIN_ID;
    }
}