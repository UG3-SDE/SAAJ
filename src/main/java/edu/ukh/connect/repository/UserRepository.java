package edu.ukh.connect.repository;

import edu.ukh.connect.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

/** Stores and retrieves User records in PostgreSQL. */
public interface UserRepository extends JpaRepository<User, Long> {
}
