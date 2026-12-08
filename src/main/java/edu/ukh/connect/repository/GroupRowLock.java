package edu.ukh.connect.repository;

import edu.ukh.connect.model.Group;
import java.util.Optional;

/** Transactional row-lock operations for the group repository. */
interface GroupRowLock {
    /** Reads the latest group under a write lock, or returns empty if absent. */
    Optional<Group> lockById(Long id);
}
