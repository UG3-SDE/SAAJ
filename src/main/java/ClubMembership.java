import java.time.LocalDateTime;
import java.util.Objects;

public class ClubMembership {

    private int membershipId;
    private int studentId;
    private int clubId;
    private LocalDateTime joinedAt;

    public ClubMembership(int membershipId, int studentId, int clubId,
                      LocalDateTime joinedAt) {
    if (membershipId <= 0 || studentId <= 0 || clubId <= 0) {
        throw new IllegalArgumentException("IDs must be positive");
    }

    if (joinedAt == null) {
        throw new IllegalArgumentException("Join date cannot be null");
    }

    this.membershipId = membershipId;
    this.studentId = studentId;
    this.clubId = clubId;
    this.joinedAt = joinedAt;
}
}

public int getMembershipId() {
    return membershipId;
}

public int getStudentId() {
    return studentId;
}

public int getClubId() {
    return clubId;
}

public LocalDateTime getJoinedAt() {
    return joinedAt;
}

}
