package edu.ukh.connect.repository;

import edu.ukh.connect.model.Announcement;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Stores and retrieves Announcement records in PostgreSQL. */
public interface AnnouncementRepository extends JpaRepository<Announcement, Long> {
    /** Finds an announcement only within the specified club. */
    Optional<Announcement> findByAnnouncementIdAndClubId(Long announcementId, Long clubId);

    /** Locks an announcement in its club against moderation until the caller's transaction ends. */
    @Transactional(propagation = Propagation.MANDATORY)
    @Query(value = """
            select * from announcements
            where announcement_id = :announcementId and club_id = :clubId
            for update
            """, nativeQuery = true)
    Optional<Announcement> lockByAnnouncementIdAndClubId(
            @Param("announcementId") Long announcementId, @Param("clubId") Long clubId);

    /** Lists visible announcements for an active club joined by the requesting student. */
    @Query(value = """
            select a.* from announcements a
            join clubs c on c.club_id = a.club_id
            join club_memberships m on m.club_id = a.club_id
            where a.club_id = :clubId and not c.archived and m.student_id = :studentId and not exists
                (select 1 from moderation_records r where r.announcement_id = a.announcement_id)
            order by a.created_at desc, a.announcement_id desc
            """, nativeQuery = true)
    List<Announcement> findVisibleForMember(@Param("clubId") Long clubId, @Param("studentId") Long studentId);
}
