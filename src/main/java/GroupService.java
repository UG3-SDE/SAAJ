
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;


public class GroupService {

    private final Map<Long, Group> groups = new LinkedHashMap<>();
    private long nextId = 1;

    
    public Group createGroup(
            String courseTopic,
            LocalDateTime meetingDateTime,
            String venue,
            int maxCapacity,
            Long organizerId,
            Long clubId) {

        Group group = new Group(
                courseTopic,
                meetingDateTime,
                venue,
                maxCapacity,
                organizerId,
                clubId,
                Group.GroupStatus.ACTIVE
        );

        group.setId(nextId);
        groups.put(nextId, group);
        nextId++;

        return group;
    }

   
    public List<Group> getAllGroups() {
        return new ArrayList<>(groups.values());
    }

    
    public Optional<Group> getGroupById(Long id) {
        return Optional.ofNullable(groups.get(id));
    }

    
    public List<Group> searchGroups(String keyword) {

        if (keyword == null || keyword.isBlank()) {
            return getAllGroups();
        }

        String search = keyword.toLowerCase();

        return groups.values().stream()
                .filter(group ->
                        group.getCourseTopic().toLowerCase().contains(search)
                        || group.getVenue().toLowerCase().contains(search))
                .toList();
    }

    public boolean editGroup(
            Long groupId,
            String courseTopic,
            LocalDateTime meetingDateTime,
            String venue,
            int maxCapacity) {

        Group group = groups.get(groupId);

        if (group == null ||
                group.getStatus() == Group.GroupStatus.CANCELLED) {
            return false;
        }

        group.updateDetails(
                courseTopic,
                meetingDateTime,
                venue,
                maxCapacity
        );

        return true;
    }

    public boolean cancelGroup(Long groupId) {

        Group group = groups.get(groupId);

        if (group == null ||
                group.getStatus() == Group.GroupStatus.CANCELLED) {
            return false;
        }

        group.cancel();
        return true;
    }
}
