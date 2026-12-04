package edu.ukh.connect.model;

import java.time.LocalDateTime;

public class ClubMembership {
    private final Long membershipId;
    private final Long studentId;
    private final Long clubId;
    private final LocalDateTime joinedAt;

    public ClubMembership(Long membershipId, Long studentId, Long clubId,
        LocalDateTime joinedAt) {
        if (membershipId == null || membershipId <= 0 ||
            studentId == null || studentId <= 0 ||
            clubId == null || clubId <= 0) {
            throw new IllegalArgumentException("IDs must be positive.");
        }
        
        if (joinedAt == null) {
            throw new IllegalArgumentException("Join date is required.");
        }
        
        this.membershipId = membershipId;
        this.studentId = studentId;
        this.clubId = clubId;
        this.joinedAt = joinedAt;
    }

    public Long getMembershipId() {
        return membershipId;
    }
    
    public Long getStudentId() {
        return studentId;
    }
    
    public Long getClubId() {
        return clubId;
    }
    
    public LocalDateTime getJoinedAt() {
        return joinedAt;
    }
    
}
