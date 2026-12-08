package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import java.util.NoSuchElementException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Handles club announcement publishing for US-06. */
@Service
public class AnnouncementService {
    private final ClubRepository clubs;
    private final AnnouncementRepository announcements;

    /** Creates the service with the club and announcement repositories. */
    public AnnouncementService(ClubRepository clubs, AnnouncementRepository announcements) {
        this.clubs = clubs;
        this.announcements = announcements;
    }

    /**
     * Publishes for an assigned leader of an active club.
     * Rejects a missing or archived club, an unassigned requester, or a missing or blank title or body.
     */
    @Transactional
    public Announcement publish(Long clubId, Long requesterId, String title, String body) {
        Club club = clubs.lockById(clubId)
                .orElseThrow(() -> new NoSuchElementException("Club not found."));
        if (club.isArchived()) {
            throw new IllegalStateException("Cannot publish to an archived club.");
        }
        if (!club.isLeader(requesterId)) {
            throw new SecurityException("Only an assigned leader can publish to this club.");
        }
        return announcements.save(new Announcement(clubId, title, body));
    }
}
