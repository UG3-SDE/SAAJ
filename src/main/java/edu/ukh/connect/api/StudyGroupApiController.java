package edu.ukh.connect.api;

import static edu.ukh.connect.service.AdminService.BAGHDAD_ZONE;

import edu.ukh.connect.api.PortalReads.GroupView;
import edu.ukh.connect.api.PortalReads.Page;
import edu.ukh.connect.api.PortalReads.Person;
import edu.ukh.connect.model.Group;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import edu.ukh.connect.service.AdminService;
import edu.ukh.connect.service.GroupService;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST adapter for study group discovery, creation, participation, and organizer controls. */
@RestController
@RequestMapping("/api/study-groups")
public class StudyGroupApiController {

    public record CreateGroupInput(String title, String topic, String description,
                                   OffsetDateTime meetingAt, String location,
                                   Integer capacity, String clubId) {}

    public record UpdateGroupInput(String title, String topic, String description,
                                   OffsetDateTime meetingAt, String location,
                                   Integer capacity) {}

    private final PortalReads reads;
    private final GroupService groups;
    private final AdminService admins;
    private final AuthenticatedAccountResolver accounts;

    public StudyGroupApiController(PortalReads reads, GroupService groups, AdminService admins,
            AuthenticatedAccountResolver accounts) {
        this.reads = reads;
        this.groups = groups;
        this.admins = admins;
        this.accounts = accounts;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Page<GroupView> list(
            Authentication authentication,
            @RequestParam(defaultValue = "all") String scope,
            @RequestParam(defaultValue = "all") String state,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String topic,
            @RequestParam(defaultValue = "") String clubId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        Long actorId = requireActorId(authentication);
        return reads.groups(actorId, admins.isAdmin(actorId),
                scope, state, search, topic, clubId, page, size);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public GroupView detail(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        return reads.group(actorId, id, admins.isAdmin(actorId));
    }

    @GetMapping("/{id}/participants")
    @Transactional(readOnly = true)
    public Page<Person> participants(
            Authentication authentication,
            @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        Long actorId = requireActorId(authentication);
        boolean admin = admins.isAdmin(actorId);
        GroupView group = reads.group(actorId, id, admin);
        if (!admin && !group.member() && !group.organizer()) {
            throw new SecurityException(
                    "Only study group participants, the organizer, or administrators can view the participant list.");
        }
        return reads.participants(id, page, size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public GroupView create(Authentication authentication, @RequestBody CreateGroupInput input) {
        Long actorId = requireActorId(authentication);
        if (input.capacity() == null || input.capacity() < 2 || input.capacity() > 100) {
            throw new IllegalArgumentException("Capacity must be between 2 and 100.");
        }
        LocalDateTime meeting = toBaghdadTime(input.meetingAt());
        Long linkedClubId = input.clubId() == null || input.clubId().isBlank()
                ? null
                : PortalReads.parsePositiveId(input.clubId(), "Club ID");
        Group created = groups.createGroup(
                input.topic(), meeting, input.location(), input.capacity(), actorId, linkedClubId, input.description());
        reads.updateStudyGroupTitle(created.getId(), input.title(), input.topic());
        return reads.group(actorId, created.getId(), admins.isAdmin(actorId));
    }

    @PutMapping("/{id}")
    @Transactional
    public GroupView update(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody UpdateGroupInput input) {
        Long actorId = requireActorId(authentication);
        if (input.capacity() == null || input.capacity() < 2 || input.capacity() > 100) {
            throw new IllegalArgumentException("Capacity must be between 2 and 100.");
        }
        LocalDateTime meeting = toBaghdadTime(input.meetingAt());
        Group existing = groups.getGroupById(id)
                .orElseThrow(() -> new NoSuchElementException("Study group not found."));
        if (!existing.getOrganizerId().equals(actorId)) {
            throw new SecurityException("Only the study group organizer can edit this group.");
        }
        GroupService.EditResult result = groups.editGroupWithResult(
                id, actorId, input.topic(), meeting, input.location(), input.capacity(), input.description());
        switch (result) {
            case UPDATED -> reads.updateStudyGroupTitle(id, input.title(), input.topic());
            case CAPACITY_BELOW_OCCUPANCY ->
                    throw new IllegalStateException("Capacity cannot be lower than current participant count.");
            case INVALID_DETAILS ->
                    throw new IllegalArgumentException("Invalid study group details.");
            case GROUP_UNAVAILABLE ->
                    throw new IllegalStateException("This study group can no longer be edited.");
        }
        return reads.group(actorId, id, admins.isAdmin(actorId));
    }

    @PostMapping("/{id}/join")
    public GroupView join(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        GroupService.JoinResult result = groups.joinGroupWithResult(id, actorId);
        switch (result) {
            case JOINED -> {
                return reads.group(actorId, id, admins.isAdmin(actorId));
            }
            case GROUP_NOT_FOUND, ARCHIVED ->
                    throw new NoSuchElementException("Study group not found.");
            case ACTIVE_CLUB_MEMBERSHIP_REQUIRED ->
                    throw new SecurityException("Active membership in the linked club is required to join.");
            case INVALID_STUDENT ->
                    throw new SecurityException("Only student accounts can join study groups.");
            case FULL -> throw new IllegalStateException("This study group is full.");
            case CANCELLED -> throw new IllegalStateException("This study group has been cancelled.");
            case PAST -> throw new IllegalStateException("This study group has already passed.");
            case ALREADY_JOINED -> throw new IllegalStateException("You have already joined this study group.");
        }
        throw new IllegalStateException("Could not join study group.");
    }

    @PostMapping("/{id}/leave")
    public GroupView leave(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        GroupService.LeaveResult result = groups.leaveGroupWithResult(id, actorId);
        switch (result) {
            case LEFT -> {
                return reads.group(actorId, id, admins.isAdmin(actorId));
            }
            case ORGANIZER_CANNOT_LEAVE ->
                    throw new IllegalStateException("Organizers cannot leave their own study group; cancel it instead.");
            case NOT_PARTICIPANT ->
                    throw new IllegalStateException("You are not a participant in this study group.");
            case GROUP_UNAVAILABLE ->
                    throw new IllegalStateException("This study group is no longer active.");
        }
        throw new IllegalStateException("Could not leave study group.");
    }

    @PostMapping("/{id}/cancel")
    public GroupView cancel(Authentication authentication, @PathVariable Long id) {
        Long actorId = requireActorId(authentication);
        Group existing = groups.getGroupById(id)
                .orElseThrow(() -> new NoSuchElementException("Study group not found."));
        if (!existing.getOrganizerId().equals(actorId)) {
            throw new SecurityException("Only the study group organizer can cancel this group.");
        }
        if (!groups.cancelGroup(id, actorId)) {
            throw new IllegalStateException("This study group can no longer be cancelled.");
        }
        return reads.group(actorId, id, admins.isAdmin(actorId));
    }

    @DeleteMapping("/{id}/participants/{studentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeParticipant(
            Authentication authentication,
            @PathVariable Long id,
            @PathVariable Long studentId) {
        Long actorId = requireActorId(authentication);
        Group existing = groups.getGroupById(id)
                .orElseThrow(() -> new NoSuchElementException("Study group not found."));
        if (!existing.getOrganizerId().equals(actorId)) {
            throw new SecurityException("Only the study group organizer can remove participants.");
        }
        if (existing.getOrganizerId().equals(studentId)) {
            throw new IllegalStateException("The organizer cannot be removed from their own study group.");
        }
        if (!groups.removeParticipant(id, actorId, studentId)) {
            throw new NoSuchElementException("Participant not found in this active study group.");
        }
    }

    private Long requireActorId(Authentication authentication) {
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        return user.getUserId();
    }

    private static LocalDateTime toBaghdadTime(OffsetDateTime timestamp) {
        if (timestamp == null) {
            throw new IllegalArgumentException("Meeting time is required.");
        }
        return timestamp.atZoneSameInstant(BAGHDAD_ZONE).toLocalDateTime();
    }
}
