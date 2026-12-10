package edu.ukh.connect.service;

import edu.ukh.connect.model.Announcement;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.repository.AnnouncementRepository;
import edu.ukh.connect.repository.ClubRepository;
import edu.ukh.connect.repository.ModerationRepository;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Handles club announcement management and member visibility for US-06. */
@Service
public class AnnouncementService {
    private final ClubRepository clubs;
    private final AnnouncementRepository announcements;
    private final ModerationRepository moderation;

    /** Creates the service with the club, announcement and moderation repositories. */
    public AnnouncementService(ClubRepository clubs, AnnouncementRepository announcements,
            ModerationRepository moderation) {
        this.clubs = clubs;
        this.announcements = announcements;
        this.moderation = moderation;
    }

    /**
     * Publishes for an assigned leader of an active club.
     * Rejects a missing or archived club, an unassigned requester, or a missing or blank title or body.
     */
    @Transactional
    public Announcement publish(Long clubId, Long requesterId, String title, String body) {
        requireActiveClubLeader(clubId, requesterId);
        return announcements.save(new Announcement(clubId, title, body));
    }

    /**
     * Updates an announcement's title and body for an assigned leader of its active club.
     * Rejects an inaccessible club, an announcement outside the club, a missing target,
     * or a missing or blank title or body.
     */
    @Transactional
    public Announcement edit(Long clubId, Long announcementId, Long requesterId, String title, String body) {
        requireActiveClubLeader(clubId, requesterId);
        Announcement announcement = requireAnnouncementInClub(clubId, announcementId);
        announcement.updateContent(title, body);
        return announcement;
    }

    /**
     * Permanently deletes an ordinary announcement for an assigned leader of its active club.
     * Rejects inaccessible clubs, missing or out-of-club targets, and announcements held by moderation.
     */
    @Transactional
    public void delete(Long clubId, Long announcementId, Long requesterId) {
        requireActiveClubLeader(clubId, requesterId);
        Announcement announcement = announcements.lockByAnnouncementIdAndClubId(announcementId, clubId)
                .orElseThrow(() -> new NoSuchElementException("Announcement not found in this club."));
        if (moderation.isHidden(announcementId)) {
            throw new IllegalStateException("This announcement is held by moderation.");
        }
        announcements.delete(announcement);
    }

    /**
     * Lists visible announcements newest first for an active club the requester has joined.
     * Returns an empty list when the club is missing or archived, the requester is not a
     * member, or no announcements are visible.
     */
    @Transactional(readOnly = true)
    public List<Announcement> listVisibleForMember(Long clubId, Long requesterId) {
        return announcements.findVisibleForMember(clubId, requesterId);
    }

    private Announcement requireAnnouncementInClub(Long clubId, Long announcementId) {
        return announcements.findByAnnouncementIdAndClubId(announcementId, clubId)
                .orElseThrow(() -> new NoSuchElementException("Announcement not found in this club."));
    }

    private void requireActiveClubLeader(Long clubId, Long requesterId) {
        Club club = clubs.lockById(clubId)
                .orElseThrow(() -> new NoSuchElementException("Club not found."));
        if (club.isArchived()) {
            throw new IllegalStateException("Cannot change announcements for an archived club.");
        }
        if (!club.isLeader(requesterId)) {
            throw new SecurityException("Only an assigned leader can change this club's announcements.");
        }
    }
}
