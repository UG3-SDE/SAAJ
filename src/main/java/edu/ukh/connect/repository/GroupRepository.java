package edu.ukh.connect.repository;

import edu.ukh.connect.model.Group;
import org.springframework.data.jpa.repository.JpaRepository;

/** Stores and retrieves Group records in PostgreSQL. */
public interface GroupRepository extends JpaRepository<Group, Long>, GroupRowLock {
}
