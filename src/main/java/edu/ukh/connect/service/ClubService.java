package edu.ukh.connect.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.ClubDetails;
import edu.ukh.connect.model.ClubPageDetails;
import edu.ukh.connect.repository.ClubRepository;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Optional;

/**
 * Coordinates club discovery, membership workflows, and leader-scoped club edits
 * (US-03, US-04, US-05, US-12, NFR-06, SD-02).
 */
@Service
@Transactional
public class ClubService {

    public enum LeaveStatus {
        REMOVED,
        NOT_FOUND,
        NOT_MEMBER,
        LEADER_BLOCKED
    }

    public static final class JoinClubResult {
        private final boolean success;
        private final ClubRepository.JoinStatus status;
        private final String message;
        private final int memberCount;

        private JoinClubResult(boolean success, ClubRepository.JoinStatus status,
                String message, int memberCount) {
            this.success = success;
            this.status = status;
            this.message = message;
            this.memberCount = memberCount;
        }

        public static JoinClubResult success(int memberCount) {
            return new JoinClubResult(true, ClubRepository.JoinStatus.ADDED,
                    "Joined club successfully.", memberCount);
        }

        public static JoinClubResult rejected(ClubRepository.JoinStatus status,
                String message, int memberCount) {
            return new JoinClubResult(false, status, message, memberCount);
        }

        public boolean isSuccess() {
            return success;
        }

        public ClubRepository.JoinStatus getStatus() {
            return status;
        }

        public String getMessage() {
            return message;
        }

        public int getMemberCount() {
            return memberCount;
        }

        @Override
        public String toString() {
            return "JoinClubResult{success=" + success
                    + ", status=" + status
                    + ", memberCount=" + memberCount + '}';
        }
    }

    public static final class LeaveClubResult {
        private final boolean success;
        private final LeaveStatus status;
        private final String message;
        private final int memberCount;

        private LeaveClubResult(boolean success, LeaveStatus status,
                String message, int memberCount) {
            this.success = success;
            this.status = status;
            this.message = message;
            this.memberCount = memberCount;
        }

        public static LeaveClubResult success(int memberCount) {
            return new LeaveClubResult(true, LeaveStatus.REMOVED,
                    "Left club successfully.", memberCount);
        }

        public static LeaveClubResult rejected(LeaveStatus status,
                String message, int memberCount) {
            return new LeaveClubResult(false, status, message, memberCount);
        }

        public boolean isSuccess() {
            return success;
        }

        public LeaveStatus getStatus() {
            return status;
        }

        public String getMessage() {
            return message;
        }

        public int getMemberCount() {
            return memberCount;
        }

        @Override
        public String toString() {
            return "LeaveClubResult{success=" + success
                    + ", status=" + status
                    + ", memberCount=" + memberCount + '}';
        }
    }

    private final ClubRepository clubRepository;
    private final AnnouncementService announcements;
    private final GroupService groups;

    /** Creates the club service with the related announcement and group readers. */
    public ClubService(ClubRepository clubRepository, AnnouncementService announcements, GroupService groups) {
        this.clubRepository = Objects.requireNonNull(clubRepository, "ClubRepository cannot be null.");
        this.announcements = Objects.requireNonNull(announcements);
        this.groups = Objects.requireNonNull(groups);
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

    /** Returns display data for an active club, or empty for a missing, archived or invalid club ID. */
    @Transactional(readOnly = true)
    public Optional<ClubDetails> getActiveClubDetails(Long clubId) {
        return getActiveClubById(clubId)
                .map(club -> new ClubDetails(club.getClubId(), club.getName(), club.getCategory(),
                        club.getDescription(), club.getMemberCount(),
                        clubRepository.findLeaderDisplayNames(club.getClubId())));
    }

    /**
     * Returns active club details and linked upcoming groups, with announcements for current members only.
     * Returns empty when the club is missing, archived or invalid.
     */
    @Transactional(readOnly = true)
    public Optional<ClubPageDetails> getClubPageDetails(Long clubId, Long requesterId) {
        return getActiveClubDetails(clubId)
                .map(details -> new ClubPageDetails(details, announcements.listVisibleForMember(clubId, requesterId),
                        groups.getUpcomingClubGroups(clubId)));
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

    /** Returns the membership outcome and count, including rejection for a missing student. */
    public JoinClubResult joinClub(Long studentId, Long clubId) {
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID must be a positive number.");
        }
        if (isInvalidId(clubId)) {
            return JoinClubResult.rejected(ClubRepository.JoinStatus.NOT_FOUND,
                    "Club not found.", 0);
        }

        ClubRepository.JoinStatus joinStatus = clubRepository.tryAddUniqueMembership(studentId, clubId);
        int memberCount = clubRepository.getMemberCount(clubId);

        if (joinStatus == ClubRepository.JoinStatus.ADDED) {
            return JoinClubResult.success(memberCount);
        }
        if (joinStatus == ClubRepository.JoinStatus.DUPLICATE) {
            return JoinClubResult.rejected(joinStatus,
                    "Student is already a member of this club.", memberCount);
        }
        if (joinStatus == ClubRepository.JoinStatus.ARCHIVED) {
            return JoinClubResult.rejected(joinStatus,
                    "Cannot join an archived club.", memberCount);
        }
        if (joinStatus == ClubRepository.JoinStatus.STUDENT_NOT_FOUND) {
            return JoinClubResult.rejected(joinStatus, "Student not found.", memberCount);
        }
        return JoinClubResult.rejected(ClubRepository.JoinStatus.NOT_FOUND,
                "Club not found.", 0);
    }

    public LeaveClubResult leaveClub(Long studentId, Long clubId) {
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID must be a positive number.");
        }
        if (isInvalidId(clubId)) {
            return LeaveClubResult.rejected(LeaveStatus.NOT_FOUND, "Club not found.", 0);
        }

        Optional<Club> clubOpt = clubRepository.lockById(clubId);
        if (clubOpt.isEmpty()) {
            return LeaveClubResult.rejected(LeaveStatus.NOT_FOUND, "Club not found.", 0);
        }

        Club club = clubOpt.get();
        if (club.isLeader(studentId)) {
            return LeaveClubResult.rejected(LeaveStatus.LEADER_BLOCKED,
                    "Assigned club leaders cannot leave before reassignment.",
                    club.getMemberCount());
        }

        boolean removed = clubRepository.removeMembership(studentId, clubId);
        int memberCount = clubRepository.getMemberCount(clubId);
        if (!removed) {
            return LeaveClubResult.rejected(LeaveStatus.NOT_MEMBER,
                    "Student is not a member of this club.", memberCount);
        }
        return LeaveClubResult.success(memberCount);
    }
    
    public Club updateClubDetails(Long clubId, Long requesterId,
            String newName, String newDescription) {
        if (isInvalidId(clubId) || isInvalidId(requesterId)) {
            throw new IllegalArgumentException("Club ID and requester ID must be positive numbers.");
        }

        Club club = clubRepository.lockById(clubId)
                .orElseThrow(() -> new NoSuchElementException("Club not found."));

        club.updateDetails(requesterId, newName, newDescription);
        return clubRepository.save(club);
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < Club.MIN_ID;
    }
}
