import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;

/**
 * Coordinates administrator club governance and direct content moderation
 * for UKH Connect (US-13, US-14, NFR-04, NFR-06).
 */
public class AdminService {

    private final ClubRepository clubRepository;
    private final GroupService groupService;
    private final Set<Long> adminIds;

    /**
     * Creates an AdminService backed by the given repositories and authorized admin IDs.
     *
     * @param clubRepository repository storing campus clubs
     * @param groupService   service managing campus study groups
     * @param adminIds       non-empty set of positive administrator user IDs
     * @throws NullPointerException     if clubRepository or groupService is null
     * @throws IllegalArgumentException if adminIds is null, empty, or contains an invalid ID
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
     * Checks whether the given user ID belongs to an authorized administrator.
     *
     * @param userId ID of the user to check
     * @return true if the user is an administrator; false if null, invalid, or not an admin
     */
    public boolean isAdmin(Long userId) {
        if (isInvalidId(userId)) {
            return false;
        }
        return adminIds.contains(userId);
    }

    /**
     * Returns all clubs in the system, including archived clubs, for administration.
     *
     * @param adminId ID of the requesting administrator
     * @return sorted list of all clubs
     * @throws SecurityException if the requester is not an authorized administrator
     */
    public List<Club> getAllClubs(Long adminId) {
        requireAdmin(adminId);
        return clubRepository.findAll();
    }

    /**
     * Creates and saves a new active campus club (US-13 AC1).
     *
     * @param adminId     ID of the requesting administrator
     * @param name        club display name
     * @param category    club category
     * @param description club description
     * @return the newly created and saved Club
     * @throws SecurityException        if the requester is not an authorized administrator
     * @throws IllegalArgumentException if name, category, or description fails validation
     */
    public synchronized Club createClub(Long adminId, String name,
            String category, String description) {
        requireAdmin(adminId);
        Long nextId = nextAvailableClubId();
        Club club = new Club(nextId, name, category, description);
        return clubRepository.save(club);
    }

    /**
     * Updates an active club's name, category, and description while preserving its
     * members and leaders (US-13 AC1). Validates all inputs before saving any change.
     *
     * @param adminId        ID of the requesting administrator
     * @param clubId         ID of the club to edit
     * @param newName        updated club name
     * @param newCategory    updated club category
     * @param newDescription updated club description
     * @return the updated and saved Club
     * @throws SecurityException        if the requester is not an authorized administrator
     * @throws IllegalArgumentException if clubId or any updated field is invalid
     * @throws NoSuchElementException   if no club exists with the given ID
     * @throws IllegalStateException    if the club is already archived
     */
    public synchronized Club editClub(Long adminId, Long clubId, String newName,
            String newCategory, String newDescription) {
        requireAdmin(adminId);
        requireValidId(clubId, "Club ID");

        Club existing = findClubOrThrow(clubId);
        if (existing.isArchived()) {
            throw new IllegalStateException("Cannot edit an archived club.");
        }

        // Validate all new fields via a fresh Club before replacing the stored record.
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
     * Archives an active club so it is hidden from student discovery and joins (US-13 AC1).
     *
     * @param adminId ID of the requesting administrator
     * @param clubId  ID of the club to archive
     * @return true if the club was archived; false if it was already archived
     * @throws SecurityException        if the requester is not an authorized administrator
     * @throws IllegalArgumentException if clubId is null or not positive
     * @throws NoSuchElementException   if no club exists with the given ID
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