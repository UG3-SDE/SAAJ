package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.repository.ClubRepository;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;

/**
 * Handles administrator club governance and direct content moderation (US-13, US-14).
 */
public class AdminService {

    public static final ZoneId BAGHDAD_ZONE = ZoneId.of("Asia/Baghdad");
    public static final int MAX_REASON_LENGTH = 300;

    /**
     * Supported direct moderation actions.
     */
    public enum ModerationAction {
        HIDE_ANNOUNCEMENT,
        CANCEL_GROUP,
        ARCHIVE_GROUP
    }

    /**
     * Immutable audit entry recorded for each moderation action.
     */
    public static final class ModerationRecord {

        private final ModerationAction action;
        private final Long targetId;
        private final Long adminId;
        private final String reason;
        private final LocalDateTime timestamp;

        private ModerationRecord(ModerationAction action, Long targetId, Long adminId,
                String reason, LocalDateTime timestamp) {
            this.action = action;
            this.targetId = targetId;
            this.adminId = adminId;
            this.reason = reason;
            this.timestamp = timestamp;
        }

        /** Returns the moderation action type. */
        public ModerationAction getAction() {
            return action;
        }

        /** Returns the moderated announcement or study group ID. */
        public Long getTargetId() {
            return targetId;
        }

        /** Returns the administrator ID who performed the action. */
        public Long getAdminId() {
            return adminId;
        }

        /** Returns the moderation reason. */
        public String getReason() {
            return reason;
        }

        /** Returns the Asia/Baghdad timestamp of the action. */
        public LocalDateTime getTimestamp() {
            return timestamp;
        }

        @Override
        public String toString() {
            return "ModerationRecord{action=" + action
                    + ", targetId=" + targetId
                    + ", adminId=" + adminId
                    + ", timestamp=" + timestamp + '}';
        }
    }

    private final ClubRepository clubRepository;
    private final GroupService groupService;
    private final Set<Long> adminIds;
    private final Set<Long> hiddenAnnouncementIds;
    private final List<ModerationRecord> moderationLog;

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
        this.hiddenAnnouncementIds = new HashSet<>();
        this.moderationLog = new ArrayList<>();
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

    /**
     * Directly hides an announcement by ID and logs the action.
     * Rejects non-admins, invalid IDs, or blank/oversized reasons; returns false if already hidden.
     */
    public synchronized boolean hideAnnouncement(Long adminId, Long announcementId,
            String reason) {
        requireAdmin(adminId);
        requireValidId(announcementId, "Announcement ID");
        String validatedReason = validateReason(reason);

        boolean newlyHidden = hiddenAnnouncementIds.add(announcementId);
        if (!newlyHidden) {
            return false;
        }
        moderationLog.add(new ModerationRecord(
                ModerationAction.HIDE_ANNOUNCEMENT,
                announcementId,
                adminId,
                validatedReason,
                LocalDateTime.now(BAGHDAD_ZONE)));
        return true;
    }

    /**
     * Directly hides the given announcement; rejects non-admins, null announcements, or invalid reasons.
     */
    public synchronized boolean hideAnnouncement(Long adminId, Announcement announcement,
            String reason) {
        requireAdmin(adminId);
        if (announcement == null) {
            throw new IllegalArgumentException("Announcement cannot be null.");
        }
        return hideAnnouncement(adminId, announcement.getAnnouncementId(), reason);
    }

    /**
     * Returns true if the announcement has been hidden by an administrator.
     */
    public synchronized boolean isAnnouncementHidden(Long announcementId) {
        if (isInvalidId(announcementId)) {
            return false;
        }
        return hiddenAnnouncementIds.contains(announcementId);
    }

    /**
     * Returns an unmodifiable snapshot of all hidden announcement IDs.
     */
    public synchronized Set<Long> getHiddenAnnouncementIds() {
        return Set.copyOf(hiddenAnnouncementIds);
    }

    /**
     * Directly cancels an active study group and logs the action.
     * Rejects non-admins, invalid IDs/reasons, missing groups, or non-active groups;
     * returns false if already cancelled.
     */
    public synchronized boolean cancelStudyGroup(Long adminId, Long groupId, String reason) {
        requireAdmin(adminId);
        requireValidId(groupId, "Group ID");
        String validatedReason = validateReason(reason);

        Group group = groupService.getGroupById(groupId)
                .orElseThrow(() -> new NoSuchElementException("Study group not found."));
        LocalDateTime now = LocalDateTime.now(BAGHDAD_ZONE);
        if (group.getStatus(0, now) == Group.GroupStatus.CANCELLED) {
            return false;
        }

        group.cancel();
        moderationLog.add(new ModerationRecord(
                ModerationAction.CANCEL_GROUP,
                groupId,
                adminId,
                validatedReason,
                now));
        return true;
    }

    /**
     * Archives a study group and logs the action.
     * Rejects non-admins, invalid IDs/reasons, or missing groups; returns false if already archived.
     */
    public synchronized boolean archiveStudyGroup(Long adminId, Long groupId, String reason) {
        requireAdmin(adminId);
        requireValidId(groupId, "Group ID");
        String validatedReason = validateReason(reason);

        Group group = groupService.getGroupById(groupId)
                .orElseThrow(() -> new NoSuchElementException("Study group not found."));
        LocalDateTime now = LocalDateTime.now(BAGHDAD_ZONE);
        if (group.getStatus(0, now) == Group.GroupStatus.ARCHIVED) {
            return false;
        }

        group.archive();
        moderationLog.add(new ModerationRecord(
                ModerationAction.ARCHIVE_GROUP,
                groupId,
                adminId,
                validatedReason,
                now));
        return true;
    }

    /**
     * Returns an unmodifiable copy of the moderation log; rejects non-admin callers.
     */
    public synchronized List<ModerationRecord> getModerationLog(Long adminId) {
        requireAdmin(adminId);
        return List.copyOf(moderationLog);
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

    private String validateReason(String reason) {
        if (reason == null || reason.isBlank() || reason.trim().length() > MAX_REASON_LENGTH) {
            throw new IllegalArgumentException(
                    "Moderation reason must be non-empty and within "
                            + MAX_REASON_LENGTH + " characters.");
        }
        return reason.trim();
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