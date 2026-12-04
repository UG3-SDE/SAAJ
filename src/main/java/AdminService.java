import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;

/**
 * Handles administrator club governance and direct content moderation (US-13, US-14).
 */
public class AdminService {

    private final ClubRepository clubRepository;
    private final GroupService groupService;
    private final Set<Long> adminIds;

    /**
     * Creates an AdminService; rejects null dependencies or empty/invalid admin IDs.
     */
    public AdminService(ClubRepository clubRepository, GroupService groupService,
            Set<Long> adminIds) {
        this.clubRepository = Objects.requireNonNull(
                clubRepository, "ClubRepository cannot be null.");
        this.groupService = Objects.requireNonNull(
                groupService, "GroupService cannot be null.");
        validateAdminIds(adminIds);
        this.adminIds = Set.copyOf(adminIds);
    }

    /**
     * Checks whether the user ID belongs to an authorized administrator.
     */
    public boolean isAdmin(Long userId) {
        if (isInvalidId(userId)) {
            return false;
        }
        return adminIds.contains(userId);
    }

    /**
     * Returns all clubs including archived ones; rejects non-admin callers.
     */
    public List<Club> getAllClubs(Long adminId) {
        requireAdmin(adminId);
        return clubRepository.findAll();
    }

    /**
     * Creates and saves a new active club; rejects non-admins or invalid club fields.
     */
    public synchronized Club createClub(Long adminId, String name,
            String category, String description) {
        requireAdmin(adminId);
        Long nextId = nextAvailableClubId();
        Club club = new Club(nextId, name, category, description);
        return clubRepository.save(club);
    }

    /**
     * Updates an active club while keeping existing members and leaders.
     * Rejects non-admins, missing/archived clubs, or invalid inputs before saving.
     */
    public synchronized Club editClub(Long adminId, Long clubId, String newName,
            String newCategory, String newDescription) {
        requireAdmin(adminId);
        requireValidId(clubId, "Club ID");

        Club existing = findClubOrThrow(clubId);
        if (existing.isArchived()) {
            throw new IllegalStateException("Cannot edit an archived club.");
        }

        Club updated = new Club(existing.getClubId(), newName, newCategory, newDescription);
        for (Long memberId : existing.getMemberIds()) {
            updated.addMember(memberId);
        }
        for (Long leaderId : existing.getLeaderIds()) {
            updated.assignLeader(leaderId);
        }

        return clubRepository.save(updated);
    }

    /**
     * Archives an active club; rejects non-admins, invalid IDs, or missing clubs.
     */
    public synchronized boolean archiveClub(Long adminId, Long clubId) {
        requireAdmin(adminId);
        requireValidId(clubId, "Club ID");

        Club existing = findClubOrThrow(clubId);
        if (existing.isArchived()) {
            return false;
        }
        return clubRepository.archiveById(clubId);
    }
    
    /**
     * Assigns a student as a club leader; rejects non-admins, invalid IDs, or archived/missing clubs.
     */
    public synchronized boolean assignClubLeader(Long adminId, Long clubId, Long studentId) {
        requireAdmin(adminId);
        requireValidId(clubId, "Club ID");
        requireValidId(studentId, "Student ID");

        Club club = findClubOrThrow(clubId);
        boolean assigned = club.assignLeader(studentId);
        if (assigned) {
            clubRepository.save(club);
        }
        return assigned;
    }

    /**
     * Removes a student's club leadership; rejects non-admins, invalid IDs, or missing clubs.
     */
    public synchronized boolean removeClubLeader(Long adminId, Long clubId, Long studentId) {
        requireAdmin(adminId);
        requireValidId(clubId, "Club ID");
        requireValidId(studentId, "Student ID");

        Club club = findClubOrThrow(clubId);
        boolean removed = club.removeLeader(studentId);
        if (removed) {
            clubRepository.save(club);
        }
        return removed;
    }

    private void requireAdmin(Long adminId) {
        if (!isAdmin(adminId)) {
            throw new SecurityException("Administrator privileges are required for this action.");
        }
    }

    private void requireValidId(Long id, String label) {
        if (isInvalidId(id)) {
            throw new IllegalArgumentException(label + " must be a positive number.");
        }
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < Club.MIN_ID;
    }

    private void validateAdminIds(Set<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            throw new IllegalArgumentException("At least one administrator ID is required.");
        }
        for (Long id : ids) {
            if (isInvalidId(id)) {
                throw new IllegalArgumentException("Administrator IDs must be positive numbers.");
            }
        }
    }

    private Club findClubOrThrow(Long clubId) {
        return clubRepository.findById(clubId)
                .orElseThrow(() -> new NoSuchElementException("Club not found."));
    }

    private Long nextAvailableClubId() {
        long maxId = 0L;
        for (Club club : clubRepository.findAll()) {
            if (club.getClubId() > maxId) {
                maxId = club.getClubId();
            }
        }
        return maxId + 1L;
    }
}