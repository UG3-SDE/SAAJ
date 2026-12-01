import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

public class GroupService {
    private static final ZoneId BAGHDAD = ZoneId.of("Asia/Baghdad");
    private static final int MIN_CAPACITY = 2;
    private final ClubRepository clubs;
    private final Map<Long, Group> groups = new LinkedHashMap<>();
    private final Map<Long, Set<Long>> participants = new LinkedHashMap<>();
    private long nextId = 1;

    public GroupService(ClubRepository clubs) {
        this.clubs = Objects.requireNonNull(clubs);
    }

    public synchronized Group createGroup(String courseTopic, LocalDateTime meetingDateTime,
            String venue, int maxCapacity, Long organizerId, Long clubId) {
        if (organizerId == null || organizerId <= 0 || !eligible(organizerId, clubId)) {
            throw new IllegalArgumentException("Invalid organizer or club membership.");
        }
        validateDetails(courseTopic, meetingDateTime, venue, maxCapacity);
        Group group = new Group(courseTopic, meetingDateTime, venue, maxCapacity,
                organizerId, clubId, Group.GroupStatus.ACTIVE);
        long id = nextId++;
        group.setId(id);
        groups.put(id, group);
        participants.put(id, new HashSet<>(Set.of(organizerId)));
        return group;
    }

    public synchronized List<Group> getAllGroups() {
        return new ArrayList<>(groups.values());
    }

    public synchronized Optional<Group> getGroupById(Long id) {
        return Optional.ofNullable(groups.get(id));
    }

    public List<Group> searchGroups(String keyword) {
        return searchGroups(keyword, null, false);
    }

    public synchronized List<Group> searchGroups(String keyword, Long clubId,
            boolean availableOnly) {
        String term = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        LocalDateTime now = LocalDateTime.now(BAGHDAD);
        return groups.values().stream()
                .filter(g -> g.getStatus() == Group.GroupStatus.ACTIVE)
                .filter(g -> g.getMeetingDateTime().isAfter(now))
                .filter(g -> clubId == null || clubId.equals(g.getClubId()))
                .filter(g -> !availableOnly || g.hasAvailableSeat(participants.get(g.getId()).size()))
                .filter(g -> g.getCourseTopic().toLowerCase(Locale.ROOT).contains(term)
                        || g.getVenue().toLowerCase(Locale.ROOT).contains(term))
                .toList();
    }

    public synchronized boolean joinGroup(Long groupId, Long studentId) {
        Group group = groups.get(groupId);
        if (group == null || studentId == null || studentId <= 0
                || !eligible(studentId, group.getClubId())) {
            return false;
        }
        Set<Long> members = participants.get(groupId);
        return group.isJoinable(members.size(), LocalDateTime.now(BAGHDAD))
                && members.add(studentId);
    }

    public synchronized boolean leaveGroup(Long groupId, Long studentId) {
        Group group = groups.get(groupId);
        if (group == null || group.getOrganizerId().equals(studentId)
                || group.getStatus() != Group.GroupStatus.ACTIVE
                || !group.getMeetingDateTime().isAfter(LocalDateTime.now(BAGHDAD))) {
            return false;
        }
        return participants.get(groupId).remove(studentId);
    }

    public synchronized boolean editGroup(Long groupId, Long requesterId, String courseTopic,
            LocalDateTime meetingDateTime, String venue, int maxCapacity) {
        Group group = groups.get(groupId);
        if (!canManage(group, requesterId)) {
            return false;
        }
        validateDetails(courseTopic, meetingDateTime, venue, maxCapacity);
        if (maxCapacity < participants.get(groupId).size()) {
            throw new IllegalArgumentException("Capacity is below the participant count.");
        }
        group.updateDetails(courseTopic, meetingDateTime, venue, maxCapacity);
        return true;
    }

    public synchronized boolean cancelGroup(Long groupId, Long requesterId) {
        Group group = groups.get(groupId);
        if (!canManage(group, requesterId)) {
            return false;
        }
        group.cancel();
        return true;
    }

    private boolean eligible(Long studentId, Long clubId) {
        return clubId == null || clubs.findById(clubId)
                .map(club -> !club.isArchived() && club.isMember(studentId))
                .orElse(false);
    }

    private boolean canManage(Group group, Long requesterId) {
        return group != null && group.getOrganizerId().equals(requesterId)
                && group.getStatus() == Group.GroupStatus.ACTIVE
                && group.getMeetingDateTime().isAfter(LocalDateTime.now(BAGHDAD));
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
