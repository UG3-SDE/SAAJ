package edu.ukh.connect.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

import java.util.HashSet;
import org.hibernate.proxy.HibernateProxy;
import java.util.Set;

/**
 * Represents a university campus club in UKH Connect (US-03, US-04, US-05, US-13).
 */
@Entity
@Table(name = "clubs")
public class Club {

    protected Club() {
    }

    public static final long MIN_ID = 1L;
    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_CATEGORY_LENGTH = 50;
    public static final int MAX_DESCRIPTION_LENGTH = 500;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long clubId;
    private String name;
    private String category;
    private String description;
    private boolean archived;
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "club_leaders", joinColumns = @JoinColumn(name = "club_id"))
    @Column(name = "student_id")
    private Set<Long> leaderIds = new HashSet<>();
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "club_memberships", joinColumns = @JoinColumn(name = "club_id"))
    @Column(name = "student_id")
    private Set<Long> memberIds = new HashSet<>();

    /** Creates a club whose ID will be assigned on insert. */
    public Club(String name, String category, String description) {
        setDetails(name, category, description);
    }

    /** Validates all administrator edits before changing any field. */
    public void setDetails(String name, String category, String description) {
        validateName(name);
        validateCategory(category);
        validateDescription(description);

        this.name = name.trim();
        this.category = category.trim();
        this.description = description.trim();

    }

    public Long getClubId() {
        return clubId;
    }

    public String getName() {
        return name;
    }

    public String getCategory() {
        return category;
    }

    public String getDescription() {
        return description;
    }

    public boolean isArchived() {
        return archived;
    }

    public int getMemberCount() {
        return memberIds.size();
    }

    public Set<Long> getLeaderIds() {
        return Set.copyOf(leaderIds);
    }

    public Set<Long> getMemberIds() {
        return Set.copyOf(memberIds);
    }

    private void setName(String name) {
        validateName(name);
        this.name = name.trim();
    }

    private void setDescription(String description) {
        validateDescription(description);
        this.description = description.trim();
    }

    public boolean isLeader(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return leaderIds.contains(studentId);
    }

    public boolean assignLeader(Long studentId) {
        if (archived) {
            throw new IllegalStateException("Cannot assign a leader to an archived club.");
        }
        if (isInvalidId(studentId)) {
            throw new IllegalArgumentException("Student ID must be a positive number.");
        }
        memberIds.add(studentId);
        return leaderIds.add(studentId);
    }

    public boolean removeLeader(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return leaderIds.remove(studentId);
    }

    public boolean isMember(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        return memberIds.contains(studentId);
    }

    public boolean addMember(Long studentId) {
        if (archived || isInvalidId(studentId)) {
            return false;
        }
        return memberIds.add(studentId);
    }

    public boolean removeMember(Long studentId) {
        if (isInvalidId(studentId)) {
            return false;
        }
        // US-04 AC4: assigned leaders cannot leave until leadership is revoked by an admin.
        if (isLeader(studentId)) {
            throw new IllegalStateException("Assigned club leaders cannot leave before reassignment.");
        }
        return memberIds.remove(studentId);
    }

    public void updateDetails(Long requesterId, String newName, String newDescription) {
        if (archived) {
            throw new IllegalStateException("Cannot edit an archived club.");
        }
        if (!isLeader(requesterId)) {
            throw new SecurityException("Only an assigned leader can edit this club.");
        }
        validateName(newName);
        validateDescription(newDescription);
        setName(newName);
        setDescription(newDescription);
    }

    public void archive() {
        this.archived = true;
    }

    private boolean isInvalidId(Long id) {
        return id == null || id < MIN_ID;
    }

    private void validateName(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_NAME_LENGTH) {
            throw new IllegalArgumentException("Club name is invalid.");
        }
    }

    private void validateCategory(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_CATEGORY_LENGTH) {
            throw new IllegalArgumentException("Club category is invalid.");
        }
    }

    private void validateDescription(String value) {
        if (value == null || value.isBlank() || value.trim().length() > MAX_DESCRIPTION_LENGTH) {
            throw new IllegalArgumentException("Club description is invalid.");
        }
    }

    @Override
    public final boolean equals(Object obj) {
        if (this == obj) {
            return true;
        }
        if (!(obj instanceof Club other)) {
            return false;
        }
        Long id = identifier(this);
        return id != null && id.equals(identifier(other));
    }

    private static Long identifier(Club club) {
        if (club instanceof HibernateProxy proxy) {
            return (Long) proxy.getHibernateLazyInitializer().getInternalIdentifier();
        }
        return club.clubId;
    }

    @Override
    public final int hashCode() {
        // A club can already belong to a HashSet when PostgreSQL assigns its ID.
        return Club.class.hashCode();
    }

    @Override
    public String toString() {
        return "Club{clubId=" + clubId
                + ", name='" + name + '\''
                + ", category='" + category + '\''
                + ", archived=" + archived
                + ", memberCount=" + memberIds.size() + '}';
    }
}
