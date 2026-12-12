package edu.ukh.connect.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.GroupDetails;
import edu.ukh.connect.model.GroupDetails.RemovableParticipant;
import edu.ukh.connect.model.GroupSummary;
import edu.ukh.connect.repository.ClubRepository;
import java.time.LocalDateTime;
import java.time.ZoneId;
import edu.ukh.connect.repository.GroupRepository;
import edu.ukh.connect.repository.GroupSummaryRepository;
import edu.ukh.connect.repository.ParticipantRepository;
import edu.ukh.connect.repository.ParticipantRepository.VisibleParticipant;
import edu.ukh.connect.repository.UserRepository;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;

/** Persists study groups and serializes seat and lifecycle changes on the group row. */
@Service
@Transactional
public class GroupService {
    private static final ZoneId BAGHDAD = ZoneId.of("Asia/Baghdad");
    private static final int MIN_CAPACITY = 2;
    private final ClubRepository clubs;
    private final GroupRepository groups;
    private final GroupSummaryRepository summaries;
    private final ParticipantRepository participants;
    private final UserRepository users;

    /** Creates the service with its transactional group, membership and identity stores. */
    public GroupService(ClubRepository clubs, GroupRepository groups, ParticipantRepository participants,
            UserRepository users, GroupSummaryRepository summaries) {
        this.summaries = summaries;
        this.users = users;
        this.groups = groups;
        this.participants = participants;
        this.clubs = Objects.requireNonNull(clubs);
    }

    /** Saves a group and organizer seat together; rejects invalid details or an ineligible organizer. */
    public Group createGroup(String courseTopic, LocalDateTime meetingDateTime,
            String venue, int maxCapacity, Long organizerId, Long clubId) {
        return createGroup(courseTopic, meetingDateTime, venue, maxCapacity, organizerId, clubId, null);
    }

    /** Saves a group with an optional description and the organizer's first seat in one transaction. */
    public Group createGroup(String courseTopic, LocalDateTime meetingDateTime,
            String venue, int maxCapacity, Long organizerId, Long clubId, String description) {
        if (organizerId == null || organizerId <= 0 || !clubAllowsParticipation(organizerId, clubId)
                || !users.lockStudentForReference(organizerId)) {
            throw new IllegalArgumentException("Invalid organizer or club membership.");
        }
        validateDetails(courseTopic, meetingDateTime, venue, maxCapacity);
        Group group = new Group(courseTopic, meetingDateTime, venue, maxCapacity,
            organizerId, clubId, description);
        groups.saveAndFlush(group);
        participants.add(group.getId(), organizerId);
        return group;
    }

    public List<Group> getAllGroups() {
        return groups.findAll(org.springframework.data.domain.Sort.by("id"));
    }

    /** Returns upcoming summaries for one club in meeting order, or an empty list for an invalid ID. */
    @Transactional(readOnly = true)
    public List<GroupSummary> getUpcomingClubGroups(Long clubId) {
        if (clubId == null || clubId <= 0) {
            return List.of();
        }
        return summaries.findUpcomingClubGroups(clubId, LocalDateTime.now(BAGHDAD));
    }

    /** Lists upcoming groups joined or organized by the requesting student, in meeting order. */
    @Transactional(readOnly = true)
    public List<GroupSummary> getUpcomingStudentGroups(Long requestingStudentId) {
        if (requestingStudentId == null || requestingStudentId <= 0) {
            return List.of();
        }
        return summaries.findUpcomingStudentGroups(requestingStudentId, LocalDateTime.now(BAGHDAD));
    }

    /** Returns participant display names, or an empty list for a missing group or unauthorized requester. */
    @Transactional(readOnly = true)
    public List<String> getVisibleRoster(Long groupId, Long requesterId) {
        if (groupId == null || groupId <= 0 || requesterId == null || requesterId <= 0) {
            return List.of();
        }
        return participants.findVisibleRoster(groupId, requesterId);
    }

    public Optional<Group> getGroupById(Long id) {
        return id == null ? Optional.empty() : groups.findById(id);
    }

    public List<Group> searchGroups(String keyword) {
        return searchGroups(keyword, null, false);
    }

    public List<Group> searchGroups(String keyword, Long clubId,
            boolean availableOnly) {
        String term = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        LocalDateTime now = LocalDateTime.now(BAGHDAD);
        return getAllGroups().stream()
                .filter(g -> g.isActive(now))
                .filter(g -> clubId == null || clubId.equals(g.getClubId()))
                .filter(g -> !availableOnly || g.hasAvailableSeat(participants.count(g.getId())))
                .filter(g -> g.getCourseTopic().toLowerCase(Locale.ROOT).contains(term)
                        || g.getVenue().toLowerCase(Locale.ROOT).contains(term))
                .toList();
    }

    /** Returns matching upcoming directory entries with no roster fields. */
    @Transactional(readOnly = true)
    public List<GroupSummary> searchUpcomingGroupSummaries(String keyword, Long clubId, boolean availableOnly) {
        String term = keyword == null ? "" : keyword.trim();
        return summaries.findUpcomingGroups(term, clubId, availableOnly, LocalDateTime.now(BAGHDAD));
    }

    /**
     * Reads group detail for a trusted account ID or a guest. Archived groups are absent and roster access
     * is checked by the repository against persisted organizer, participation, and administrator records.
     */
    @Transactional(readOnly = true)
    public Optional<GroupDetails> getGroupDetails(Long groupId, Long viewerId) {
        if (groupId == null || groupId <= 0) {
            return Optional.empty();
        }
        Group group = groups.findById(groupId).orElse(null);
        if (group == null) {
            return Optional.empty();
        }

        LocalDateTime now = LocalDateTime.now(BAGHDAD);
        GroupSummary summary = summaries.findGroupSummary(groupId).orElseThrow();
        Group.GroupStatus status = group.getStatus(summary.participantCount(), now);
        if (status == Group.GroupStatus.ARCHIVED) {
            return Optional.empty();
        }

        List<VisibleParticipant> visible = viewerId == null || viewerId <= 0
                ? List.of() : participants.findVisibleParticipants(groupId, viewerId, now);
        List<String> roster = visible.stream().map(VisibleParticipant::name).toList();
        List<RemovableParticipant> removableParticipants = visible.stream()
                .filter(participant -> participant.removableId() != null)
                .map(participant -> new RemovableParticipant(participant.removableId(), participant.name()))
                .toList();
        boolean organizer = group.getOrganizerId().equals(viewerId);
        boolean participant = visible.stream().anyMatch(VisibleParticipant::viewer);
        return Optional.of(new GroupDetails(group, summary.organizerName(), summary.participantCount(),
                status, organizer, participant, roster, removableParticipants));
    }

    /** Outcome of a single attempt to reserve a study group seat. */
    public enum JoinResult {
        JOINED, GROUP_NOT_FOUND, INVALID_STUDENT, ACTIVE_CLUB_MEMBERSHIP_REQUIRED,
        FULL, CANCELLED, PAST, ARCHIVED, ALREADY_JOINED
    }

    /** Returns false if the group is missing, the student is ineligible, or no new seat is claimed. */
    public boolean joinGroup(Long groupId, Long studentId) {
        return joinGroupWithResult(groupId, studentId) == JoinResult.JOINED;
    }

    /**
     * Claims a seat under the group row lock. Checks eligibility before group status,
     * and reports duplicate participation only when the group is open for joins.
     */
    public JoinResult joinGroupWithResult(Long groupId, Long studentId) {
        Group group = groupId == null ? null : groups.lockById(groupId).orElse(null);
        if (group == null) {
            return JoinResult.GROUP_NOT_FOUND;
        }
        if (studentId == null || studentId <= 0) {
            return JoinResult.INVALID_STUDENT;
        }
        if (!clubAllowsParticipation(studentId, group.getClubId())) {
            return JoinResult.ACTIVE_CLUB_MEMBERSHIP_REQUIRED;
        }
        if (!users.lockStudentForReference(studentId)) {
            return JoinResult.INVALID_STUDENT;
        }
        return switch (group.getStatus(participants.count(groupId), LocalDateTime.now(BAGHDAD))) {
            case FULL -> JoinResult.FULL;
            case CANCELLED -> JoinResult.CANCELLED;
            case PAST -> JoinResult.PAST;
            case ARCHIVED -> JoinResult.ARCHIVED;
            case OPEN -> participants.add(groupId, studentId) ? JoinResult.JOINED : JoinResult.ALREADY_JOINED;
        };
    }

    /** Outcome of a request to release the student's own seat. */
    public enum LeaveResult {
        LEFT, GROUP_UNAVAILABLE, ORGANIZER_CANNOT_LEAVE, NOT_PARTICIPANT
    }

    /** Returns true only when a participant other than the organizer releases a seat in an active group. */
    public boolean leaveGroup(Long groupId, Long studentId) {
        return leaveGroupWithResult(groupId, studentId) == LeaveResult.LEFT;
    }

    /** Releases an ordinary participant's seat under the group lock or returns the rejection reason. */
    public LeaveResult leaveGroupWithResult(Long groupId, Long studentId) {
        Group group = groupId == null ? null : groups.lockById(groupId).orElse(null);
        if (group == null) {
            return LeaveResult.GROUP_UNAVAILABLE;
        }
        if (group.getOrganizerId().equals(studentId)) {
            return LeaveResult.ORGANIZER_CANNOT_LEAVE;
        }
        if (!group.isActive(LocalDateTime.now(BAGHDAD))) {
            return LeaveResult.GROUP_UNAVAILABLE;
        }
        return participants.remove(groupId, studentId) ? LeaveResult.LEFT : LeaveResult.NOT_PARTICIPANT;
    }

    /**
     * Removes an ordinary participant from an active group at the organizer's request.
     * Returns true only when a seat is released.
     */
    public boolean removeParticipant(Long groupId, Long requesterId, Long participantId) {
        if (groupId == null || groupId <= 0 || requesterId == null || requesterId <= 0
                || participantId == null || participantId <= 0) {
            return false;
        }
        Group group = groups.lockById(groupId).orElse(null);
        if (!canManage(group, requesterId) || group.getOrganizerId().equals(participantId)) {
            return false;
        }
        return participants.remove(groupId, participantId);
    }

    /**
     * Updates an active group for its organizer while preserving the description.
     *
     * @throws IllegalArgumentException if the details are invalid or capacity is below the occupied seat count
     */
    public boolean editGroup(Long groupId, Long requesterId, String courseTopic,
            LocalDateTime meetingDateTime, String venue, int maxCapacity) {
        return editGroup(groupId, requesterId, courseTopic, meetingDateTime, venue, maxCapacity, null);
    }

    /**
     * Updates an active group for its organizer. A null description preserves the current value
     * and a blank description clears it. Returns false when the requester cannot edit the group.
     *
     * @throws IllegalArgumentException if the details are invalid or capacity is below the occupied seat count
     */
    public boolean editGroup(Long groupId, Long requesterId, String courseTopic,
            LocalDateTime meetingDateTime, String venue, int maxCapacity, String description) {
        EditOutcome outcome = applyGroupEdit(groupId, requesterId, courseTopic, meetingDateTime,
                venue, maxCapacity, description);
        if (outcome.error() != null) {
            throw new IllegalArgumentException(outcome.error());
        }
        return outcome.result() == EditResult.UPDATED;
    }

    /** Outcome of a request to change an existing group's details. */
    public enum EditResult {
        UPDATED, GROUP_UNAVAILABLE, CAPACITY_BELOW_OCCUPANCY, INVALID_DETAILS
    }

    /** Edits under the group lock and returns a rejection reason for a form. */
    public EditResult editGroupWithResult(Long groupId, Long requesterId, String courseTopic,
            LocalDateTime meetingDateTime, String venue, int maxCapacity, String description) {
        return applyGroupEdit(groupId, requesterId, courseTopic, meetingDateTime, venue, maxCapacity, description)
                .result();
    }

    private EditOutcome applyGroupEdit(Long groupId, Long requesterId, String courseTopic,
            LocalDateTime meetingDateTime, String venue, int maxCapacity, String description) {
        Group group = groupId == null ? null : groups.lockById(groupId).orElse(null);
        if (!canManage(group, requesterId)) {
            return new EditOutcome(EditResult.GROUP_UNAVAILABLE, null);
        }

        try {
            validateDetails(courseTopic, meetingDateTime, venue, maxCapacity);
            int occupiedSeats = participants.count(groupId);
            if (maxCapacity < occupiedSeats) {
                return new EditOutcome(EditResult.CAPACITY_BELOW_OCCUPANCY, "Capacity is below the participant count.");
            }
            group.updateDetails(courseTopic, meetingDateTime, venue, maxCapacity, occupiedSeats, description);
            return new EditOutcome(EditResult.UPDATED, null);
        } catch (IllegalArgumentException invalidDetails) {
            return new EditOutcome(EditResult.INVALID_DETAILS, invalidDetails.getMessage());
        }
    }

    private record EditOutcome(EditResult result, String error) {
    }

    /** Cancels an active group and returns true, or returns false if the group is unavailable or the requester is not its organizer. */
    public boolean cancelGroup(Long groupId, Long requesterId) {
        Group group = groupId == null ? null : groups.lockById(groupId).orElse(null);
        if (!canManage(group, requesterId)) {
            return false;
        }
        group.cancel();
        return true;
    }

    private boolean clubAllowsParticipation(Long studentId, Long clubId) {
        return clubId == null || clubs.lockById(clubId)
                .map(club -> !club.isArchived() && club.isMember(studentId))
                .orElse(false);
    }

    private boolean canManage(Group group, Long requesterId) {

        return group != null
                && group.getOrganizerId().equals(requesterId)
                && group.isActive(LocalDateTime.now(BAGHDAD));
    }

    private void validateDetails(String topic, LocalDateTime time, String venue, int capacity) {
        if (topic == null || topic.isBlank() || venue == null || venue.isBlank()) {
            throw new IllegalArgumentException("Topic and venue are required.");
        }
        if (time == null || !time.isAfter(LocalDateTime.now(BAGHDAD))) {
            throw new IllegalArgumentException("Meeting time must be in the future.");
        }
        if (capacity < MIN_CAPACITY) {
            throw new IllegalArgumentException("Capacity must be at least two.");
        }
    }
}
