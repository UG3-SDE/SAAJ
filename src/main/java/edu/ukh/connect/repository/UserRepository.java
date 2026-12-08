package edu.ukh.connect.repository;

import edu.ukh.connect.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Stores and retrieves User records in PostgreSQL. */
public interface UserRepository extends JpaRepository<User, Long> {
    /** Checks the student subtype and protects its key until the referencing write commits. */
    @Query(value = """
            select exists(select 1 from students where user_id = :id for key share)
            """, nativeQuery = true)
    boolean lockStudentForReference(@Param("id") Long studentId);
}
