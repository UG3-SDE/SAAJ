
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;


public class ClubMembershipRepository {

    private final Map<Integer, ClubMembership> memberships =
            new HashMap<>();

    private int nextId = 1;

    
    public ClubMembership save(ClubMembership membership) {
        if (membership == null) {
            throw new IllegalArgumentException(
                    "Membership cannot be null");
        }

        if (existsByStudentIdAndClubId(
                membership.getStudentId(),
                membership.getClubId())) {
            throw new IllegalStateException(
                    "Student is already a member of this club");
        }

        memberships.put(nextId, membership);
        nextId++;

        return membership;
    }

    /**
     * Finds a membership using its student and club IDs.
     */
    public Optional<ClubMembership> findByStudentIdAndClubId(
            int studentId, int clubId) {

        return memberships.values().stream()
                .filter(m -> m.getStudentId() == studentId
                        && m.getClubId() == clubId)
                .findFirst();
    }

    /**
     * Checks whether a membership already exists.
     */
    public boolean existsByStudentIdAndClubId(
            int studentId, int clubId) {

        return findByStudentIdAndClubId(
                studentId, clubId).isPresent();
    }

    /**
     * Returns all memberships belonging to a club.
     */
    public List<ClubMembership> findAllByClubId(int clubId) {
        List<ClubMembership> result = new ArrayList<>();

        for (ClubMembership membership : memberships.values()) {
            if (membership.getClubId() == clubId) {
                result.add(membership);
            }
        }

        return result;
    }

    /**
     * Deletes a membership using student and club IDs.
     */
    public boolean deleteByStudentIdAndClubId(
            int studentId, int clubId) {

        Optional<ClubMembership> membership =
                findByStudentIdAndClubId(studentId, clubId);

        if (membership.isEmpty()) {
            return false;
        }

        memberships.values().remove(membership.get());
        return true;
    }

    public List<ClubMembership> findAll() {
        return new ArrayList<>(memberships.values());
    }
}
