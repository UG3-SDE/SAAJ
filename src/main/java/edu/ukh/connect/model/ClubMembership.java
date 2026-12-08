package edu.ukh.connect.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Column;
import org.hibernate.annotations.Immutable;
import java.time.LocalDateTime;

/** Read-only view of the membership rows maintained by the club aggregate. */
@Entity
@Table(name = "club_memberships")
@Immutable
public class ClubMembership {
    protected ClubMembership() {
    }

    @Id
    private Long membershipId;
    @Column(name = "student_id")
    private Long studentId;
    @Column(name = "club_id")
    private Long clubId;
    private LocalDateTime joinedAt;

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
