package edu.ukh.connect.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import edu.ukh.connect.model.Club;
import edu.ukh.connect.repository.ClubRepository;
import java.util.Objects;

@Service
@Transactional
public class MembershipService {
    private final ClubRepository clubs;
    private final ClubService clubService;

    /** Creates the membership service using the shared club leave workflow. */
    public MembershipService(ClubRepository clubs, ClubService clubService) {
        this.clubs = Objects.requireNonNull(clubs);
        this.clubService = Objects.requireNonNull(clubService);
    }

    public boolean joinClub(Long studentId, Club club) {
        if (studentId == null || studentId <= 0 || club == null) {
            return false;
        }
        return clubs.tryAddUniqueMembership(studentId, club.getClubId())
                == ClubRepository.JoinStatus.ADDED;
    }

    /** Returns true only when a membership is removed. Assigned leaders must be reassigned first. */
    public boolean leaveClub(Long studentId, Club club) {
        if (studentId == null || studentId <= 0 || club == null) {
            return false;
        }
        return clubService.leaveClub(studentId, club.getClubId()).isSuccess();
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
