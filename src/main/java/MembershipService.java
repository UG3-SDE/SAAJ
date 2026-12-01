

public class MembershipService {

    
    public boolean joinClub(int studentId, Club club) {

        if (studentId <= 0 || club == null) {
            return false;
        }

        if (club.isMember(studentId)) {
            return false;
        }

        return club.addMember(studentId);
    }

    
    public boolean leaveClub(int studentId, Club club) {

        if (studentId <= 0 || club == null) {
            return false;
        }

        if (!club.isMember(studentId)) {
            return false;
        }

        return club.removeMember(studentId);
    }

    
    public boolean isMember(int studentId, Club club) {

        if (studentId <= 0 || club == null) {
            return false;
        }

        return club.isMember(studentId);
    }
}

