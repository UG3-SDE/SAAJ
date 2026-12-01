import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Stores and retrieves Club records and memberships (US-03, US-04, US-05, US-12, US-13).
 */
public class ClubRepository {

    public enum JoinStatus {
        ADDED,
        ARCHIVED,
        DUPLICATE,
        NOT_FOUND
    }

    private final Map<String, Club> clubs;

    public ClubRepository() {
        this.clubs = new LinkedHashMap<>();
    }

    public Club save(Club club) {
        if (club == null) {
            throw new IllegalArgumentException("Club cannot be null.");
        }
        clubs.put(club.getClubId(), club);
        return club;
    }

    public Optional<Club> findById(String clubId) {
        if (isInvalidId(clubId)) {
            return Optional.empty();
        }
        return Optional.ofNullable(clubs.get(clubId.trim()));
    }

    public boolean existsById(String clubId) {
        if (isInvalidId(clubId)) {
            return false;
        }
        return clubs.containsKey(clubId.trim());
    }

    public List<Club> findAll() {
        return new ArrayList<>(clubs.values());
    }

    public List<Club> findAllActive() {
        List<Club> result = new ArrayList<>();
        for (Club club : clubs.values()) {
            if (!club.isArchived()) {
                result.add(club);
            }
        }
        return result;
    }

    public List<Club> findActiveByCategory(String category) {
        if (category == null || category.isBlank()) {
            return findAllActive();
        }
        String target = category.trim().toLowerCase();
        List<Club> result = new ArrayList<>();
        for (Club club : clubs.values()) {
            if (!club.isArchived() && club.getCategory().toLowerCase().equals(target)) {
                result.add(club);
            }
        }
        return result;
    }

    public List<Club> searchActive(String category, String keyword) {
        String normalizedCategory = normalizeFilter(category);
        String normalizedKeyword = normalizeFilter(keyword);
        List<Club> result = new ArrayList<>();
        for (Club club : clubs.values()) {
            if (matchesActiveFilter(club, normalizedCategory, normalizedKeyword)) {
                result.add(club);
            }
        }
        return result;
    }

    public List<Club> findByMemberId(String studentId) {
        List<Club> result = new ArrayList<>();
        if (isInvalidId(studentId)) {
            return result;
        }
        for (Club club : clubs.values()) {
            if (club.isMember(studentId)) {
                result.add(club);
            }
        }
        return result;
    }

    public List<Club> findByLeaderId(String studentId) {
        List<Club> result = new ArrayList<>();
        if (isInvalidId(studentId)) {
            return result;
        }
        for (Club club : clubs.values()) {
            if (club.isLeader(studentId)) {
                result.add(club);
            }
        }
        return result;
    }

    // Follows P4 SD-02: checks archived and duplicate state before recording membership.
    public JoinStatus tryAddUniqueMembership(String studentId, String clubId) {
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID cannot be empty.");
        }
        if (isInvalidId(clubId)) {
            return JoinStatus.NOT_FOUND;
        }
        Club club = clubs.get(clubId.trim());
        if (club == null) {
            return JoinStatus.NOT_FOUND;
        }
        if (club.isArchived()) {
            return JoinStatus.ARCHIVED;
        }
        if (club.isMember(studentId)) {
            return JoinStatus.DUPLICATE;
        }
        club.addMember(studentId);
        return JoinStatus.ADDED;
    }

    public boolean removeMembership(String studentId, String clubId) {
        Optional<Club> clubOpt = findById(clubId);
        if (clubOpt.isEmpty()) {
            return false;
        }
        return clubOpt.get().removeMember(studentId);
    }

    public int getMemberCount(String clubId) {
        Optional<Club> clubOpt = findById(clubId);
        if (clubOpt.isEmpty()) {
            return 0;
        }
        return clubOpt.get().getMemberCount();
    }

    public boolean archiveById(String clubId) {
        Optional<Club> clubOpt = findById(clubId);
        if (clubOpt.isEmpty()) {
            return false;
        }
        clubOpt.get().archive();
        return true;
    }

    public boolean deleteById(String clubId) {
        if (isInvalidId(clubId)) {
            return false;
        }
        return clubs.remove(clubId.trim()) != null;
    }

    public int count() {
        return clubs.size();
    }

    private boolean matchesActiveFilter(Club club, String category, String keyword) {
        if (club.isArchived()) {
            return false;
        }
        if (category != null && !club.getCategory().toLowerCase().equals(category)) {
            return false;
        }
        if (keyword != null && !club.getName().toLowerCase().contains(keyword)) {
            return false;
        }
        return true;
    }

    private String normalizeFilter(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim().toLowerCase();
    }

    private boolean isInvalidId(String id) {
        return id == null || id.isBlank();
    }
}