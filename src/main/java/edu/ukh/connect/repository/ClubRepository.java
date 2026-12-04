package edu.ukh.connect.repository;

import edu.ukh.connect.model.Club;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Stores and retrieves Club records and memberships (US-03, US-04, US-05, US-12, US-13).
 */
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
        NOT_FOUND
    }

    private final Map<Long, Club> clubs;

    public ClubRepository() {
        this.clubs = new ConcurrentHashMap<>();
    }

    public Club save(Club club) {
        if (club == null) {
            throw new IllegalArgumentException("Club cannot be null.");
        }
        clubs.put(club.getClubId(), club);
        return club;
    }

    public Optional<Club> findById(Long clubId) {
        if (isInvalidId(clubId)) {
            return Optional.empty();
        }
        return Optional.ofNullable(clubs.get(clubId));
    }

    public boolean existsById(Long clubId) {
        if (isInvalidId(clubId)) {
            return false;
        }
        return clubs.containsKey(clubId);
    }

    public ClubStatus getClubStatus(Long clubId) {
        Optional<Club> clubOpt = findById(clubId);
        if (clubOpt.isEmpty()) {
            return ClubStatus.NOT_FOUND;
        }
        return clubOpt.get().isArchived() ? ClubStatus.ARCHIVED : ClubStatus.ACTIVE;
    }

    public List<Club> findAll() {
        List<Club> result = new ArrayList<>(clubs.values());
        result.sort(Comparator.comparing(Club::getClubId));
        return result;
    }

    public List<Club> findAllActive() {
        List<Club> result = new ArrayList<>();
        for (Club club : clubs.values()) {
            if (!club.isArchived()) {
                result.add(club);
            }
        }
        result.sort(Comparator.comparing(Club::getClubId));
        return result;
    }

    public List<Club> findActiveByCategory(String category) {
        String normalizedCategory = normalizeFilter(category);
        if (normalizedCategory == null) {
            return findAllActive();
        }
        return searchActive(normalizedCategory, null);
    }

    public List<Club> searchActive(String category, String keyword) {
        String normalizedCategory = normalizeFilter(category);
        String normalizedKeyword = normalizeFilter(keyword);
        List<Club> result = new ArrayList<>();
        for (Club club : clubs.values()) {
            if (matchesActiveFilter(club, normalizedCategory, normalizedKeyword)) {
                result.add(club);
            }
        }
        result.sort(Comparator.comparing(Club::getClubId));
        return result;
    }

    public List<Club> findByMemberId(Long studentId) {
        List<Club> result = new ArrayList<>();
        if (isInvalidId(studentId)) {
            return result;
        }
        for (Club club : clubs.values()) {
            if (club.isMember(studentId)) {
                result.add(club);
            }
        }
        result.sort(Comparator.comparing(Club::getClubId));
        return result;
    }

    public List<Club> findByLeaderId(Long studentId) {
        List<Club> result = new ArrayList<>();
        if (isInvalidId(studentId)) {
            return result;
        }
        for (Club club : clubs.values()) {
            if (club.isLeader(studentId)) {
                result.add(club);
            }
        }
        result.sort(Comparator.comparing(Club::getClubId));
        return result;
    }

    // Follows P4 SD-02: checks archived and duplicate state atomically before adding membership.
    public synchronized JoinStatus tryAddUniqueMembership(Long studentId, Long clubId) {
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID must be a positive number.");
        }
        if (isInvalidId(clubId)) {
            return JoinStatus.NOT_FOUND;
        }
        Club club = clubs.get(clubId);
        if (club == null) {
            return JoinStatus.NOT_FOUND;
        }
        if (club.isArchived()) {
            return JoinStatus.ARCHIVED;
        }
        if (club.isMember(studentId)) {
            return JoinStatus.DUPLICATE;
        }
        club.addMember(studentId);
        return JoinStatus.ADDED;
    }

    public synchronized boolean removeMembership(Long studentId, Long clubId) {
        Optional<Club> clubOpt = findById(clubId);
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

    public synchronized boolean archiveById(Long clubId) {
        Optional<Club> clubOpt = findById(clubId);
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
        return clubs.remove(clubId) != null;
    }

    public int count() {
        return clubs.size();
    }

    private boolean matchesActiveFilter(Club club, String category, String keyword) {
        if (club.isArchived()) {
            return false;
        }
        if (category != null && !club.getCategory().toLowerCase(Locale.ROOT).equals(category)) {
            return false;
        }
        if (keyword != null && !club.getName().toLowerCase(Locale.ROOT).contains(keyword)) {
            return false;
        }
        return true;
    }

    private String normalizeFilter(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim().toLowerCase(Locale.ROOT);
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < Club.MIN_ID;
    }
}