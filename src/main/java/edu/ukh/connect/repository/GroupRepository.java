package edu.ukh.connect.repository;

import edu.ukh.connect.model.Group;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

/** Stores and retrieves Group records in PostgreSQL. */
public interface GroupRepository extends JpaRepository<Group, Long> {

    /** Locks the group until the surrounding transaction completes. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from StudyGroup g where g.id = :id")
    Optional<Group> lockById(@Param("id") Long id);
}
