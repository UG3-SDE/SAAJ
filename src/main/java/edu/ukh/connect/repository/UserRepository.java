package edu.ukh.connect.repository;

import edu.ukh.connect.model.User;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Stores and retrieves User records in PostgreSQL. */
public interface UserRepository extends JpaRepository<User, Long> {
    /**
     * Finds the account for an email regardless of case or surrounding whitespace.
     *
     * @throws IllegalArgumentException if the email is invalid
     */
    default Optional<User> findByEmail(String email) {
        return findByNormalizedEmail(User.normalizeEmail(email));
    }

    /** Matches a normalized address against the case-insensitive account index. */
    @Query("select u from User u where lower(u.email) = :email")
    Optional<User> findByNormalizedEmail(@Param("email") String normalizedEmail);

    /** Checks whether a signed-in account still has the credentials used to start the session. */
    boolean existsByUserIdAndCredentialVersion(Long userId, long credentialVersion);

    /** Reads the credential version for a session started before versioning was introduced. */
    @Query("select u.credentialVersion from User u where lower(u.email) = :email")
    Optional<Long> findCredentialVersionByNormalizedEmail(@Param("email") String normalizedEmail);

    /** Checks the student subtype and protects its key until the referencing write commits. */
    @Query(value = """
            select exists(select 1 from students where user_id = :id for key share)
            """, nativeQuery = true)
    boolean lockStudentForReference(@Param("id") Long studentId);
}
