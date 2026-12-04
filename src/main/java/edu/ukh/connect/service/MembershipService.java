package edu.ukh.connect.service;

import edu.ukh.connect.model.Club;
import edu.ukh.connect.repository.ClubRepository;
import java.util.Objects;

public class MembershipService {
    private final ClubRepository clubs;

    public MembershipService(ClubRepository clubs) {
        this.clubs = Objects.requireNonNull(clubs);
    }

    public boolean joinClub(Long studentId, Club club) {
        if (studentId == null || studentId <= 0 || club == null) {
            return false;
        }
        return clubs.tryAddUniqueMembership(studentId, club.getClubId())
                == ClubRepository.JoinStatus.ADDED;
    }

    public boolean leaveClub(Long studentId, Club club) {
        if (studentId == null || studentId <= 0 || club == null) {
            return false;
        }
        return clubs.removeMembership(studentId, club.getClubId());
    }

    public boolean isMember(Long studentId, Club club) {
        if (studentId == null || studentId <= 0 || club == null) {
            return false;
        }
        return clubs.findById(club.getClubId())
                .map(savedClub -> savedClub.isMember(studentId))
                .orElse(false);
    }
}
