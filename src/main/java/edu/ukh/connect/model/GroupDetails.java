package edu.ukh.connect.model;

import java.util.List;

/** Group detail with aggregate occupancy, names the viewer may see, and organizer-only removal options. */
public record GroupDetails(Group group, String organizerName, int participantCount, Group.GroupStatus status,
        boolean organizer, boolean participant, List<String> roster, List<RemovableParticipant> removableParticipants) {
    /** A participant the active group's organizer may remove. */
    public record RemovableParticipant(Long id, String name) {
    }
}
