package edu.ukh.connect.repository;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.model.ClubMembership;
import java.util.List;
import java.util.Locale;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import java.util.Optional;


/**
 * Stores and retrieves Club records and memberships (US-03, US-04, US-05, US-12, US-13).
 */
@Repository
@Transactional
public class ClubRepository {

    public enum ClubStatus {
        ACTIVE,
        ARCHIVED,
        NOT_FOUND
    }

    public enum JoinStatus {
        ADDED,
        ARCHIVED,
        DUPLICATE,
        STUDENT_NOT_FOUND,
        NOT_FOUND
    }

    private final EntityManager database;
    private final UserRepository users;

    /** Creates the repository with student validation for new memberships. */
    public ClubRepository(EntityManager database, UserRepository users) {
        this.database = database;
        this.users = users;
    }

    /** Locks club membership and governance changes within the caller's transaction. */
    public Optional<Club> lockById(Long clubId) {
        if (isInvalidId(clubId)) {
            return Optional.empty();
        }
        // Lock the parent first so membership collections are loaded after any prior writer commits.
        var locked = database.createNativeQuery("select club_id from clubs where club_id = :id for update")
                .setParameter("id", clubId).getResultList();
        if (locked.isEmpty()) {
            return Optional.empty();
        }
        Club club = database.getReference(Club.class, clubId);
        // A caller may have read this club before waiting for the previous writer.
        database.refresh(club);
        return Optional.of(club);
    }

    public Club save(Club club) {
        if (club == null) {
            throw new IllegalArgumentException("Club cannot be null.");
        }
        if (club.getClubId() == null) {
            database.persist(club);
            return club;
        }
        return database.merge(club);
    }

    public Optional<Club> findById(Long clubId) {
        if (isInvalidId(clubId)) {
            return Optional.empty();
        }
        return Optional.ofNullable(database.find(Club.class, clubId));
    }

    public boolean existsById(Long clubId) {
        if (isInvalidId(clubId)) {
            return false;
        }
        return findById(clubId).isPresent();
    }

    /** Finds a student's membership and its original join time. */
    public Optional<ClubMembership> findMembership(Long clubId, Long studentId) {
        return database.createQuery("""
                select m from ClubMembership m where m.clubId = :club and m.studentId = :student
                """, ClubMembership.class).setParameter("club", clubId).setParameter("student", studentId)
                .getResultList().stream().findFirst();
    }

    public ClubStatus getClubStatus(Long clubId) {
        Optional<Club> clubOpt = findById(clubId);
        if (clubOpt.isEmpty()) {
            return ClubStatus.NOT_FOUND;
        }
        return clubOpt.get().isArchived() ? ClubStatus.ARCHIVED : ClubStatus.ACTIVE;
    }

    public List<Club> findAll() {
        return database.createQuery("select c from Club c order by c.clubId", Club.class).getResultList();
    }

    public List<Club> findAllActive() {
        return database.createQuery("select c from Club c where c.archived = false order by c.clubId", Club.class)
                .getResultList();
    }

    public List<Club> findActiveByCategory(String category) {
        return searchActive(category, null);
    }

    public List<Club> searchActive(String category, String keyword) {
        return database.createQuery("""
                select c from Club c where c.archived = false
                and (:category = '' or lower(c.category) = :category)
                and locate(:keyword, lower(c.name)) > 0 order by c.clubId
                """, Club.class).setParameter("category", normalizeFilter(category))
                .setParameter("keyword", normalizeFilter(keyword)).getResultList();
    }

    public List<Club> findByMemberId(Long studentId) {
        return database.createQuery("""
                select c from Club c where :student member of c.memberIds order by c.clubId
                """, Club.class).setParameter("student", studentId).getResultList();
    }

    public List<Club> findByLeaderId(Long studentId) {
        return database.createQuery("""
                select c from Club c where :student member of c.leaderIds order by c.clubId
                """, Club.class).setParameter("student", studentId).getResultList();
    }

    /** Returns the assigned leaders' display names in alphabetical order. */
    public List<String> findLeaderDisplayNames(Long clubId) {
        return database.createQuery("""
                select u.displayName from User u, Club c
                where c.clubId = :club and u.userId member of c.leaderIds
                order by u.displayName
                """, String.class).setParameter("club", clubId).getResultList();
    }

    /** Adds one membership, reporting a missing student or club, archived club, or duplicate. */
    public JoinStatus tryAddUniqueMembership(Long studentId, Long clubId) {
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID must be a positive number.");
        }
        if (isInvalidId(clubId)) {
            return JoinStatus.NOT_FOUND;
        }
        Club club = lockById(clubId).orElse(null);
        if (club == null) {
            return JoinStatus.NOT_FOUND;
        }
        if (club.isArchived()) {
            return JoinStatus.ARCHIVED;
        }
        if (club.isMember(studentId)) {
            return JoinStatus.DUPLICATE;
        }
        if (!users.lockStudentForReference(studentId)) {
            return JoinStatus.STUDENT_NOT_FOUND;
        }
        club.addMember(studentId);
        return JoinStatus.ADDED;
    }

    public boolean removeMembership(Long studentId, Long clubId) {
        Optional<Club> clubOpt = lockById(clubId);
        if (clubOpt.isEmpty()) {
            return false;
        }
        return clubOpt.get().removeMember(studentId);
    }

    public int getMemberCount(Long clubId) {
        Optional<Club> clubOpt = findById(clubId);
        if (clubOpt.isEmpty()) {
            return 0;
        }
        return clubOpt.get().getMemberCount();
    }

    public boolean archiveById(Long clubId) {
        Optional<Club> clubOpt = lockById(clubId);
        if (clubOpt.isEmpty()) {
            return false;
        }
        clubOpt.get().archive();
        return true;
    }

    public boolean deleteById(Long clubId) {
        if (isInvalidId(clubId)) {
            return false;
        }
        return lockById(clubId).map(club -> {
            database.remove(club);
            return true;
        }).orElse(false);
    }

    public int count() {
        return database.createQuery("select count(c) from Club c", Long.class).getSingleResult().intValue();
    }

    private String normalizeFilter(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return value.trim().toLowerCase(Locale.ROOT);
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < Club.MIN_ID;
    }
}
