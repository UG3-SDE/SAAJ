package edu.ukh.connect.repository;

import edu.ukh.connect.model.Group;
import jakarta.persistence.EntityManager;
import java.util.Optional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Acquires the PostgreSQL row lock before refreshing any previously loaded group. */
class GroupRowLockImpl implements GroupRowLock {
    private final EntityManager database;

    GroupRowLockImpl(EntityManager database) {
        this.database = database;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Group> lockById(Long id) {
        var locked = database.createNativeQuery("select id from study_groups where id = :id for update")
                .setParameter("id", id).getResultList();
        if (locked.isEmpty()) {
            return Optional.empty();
        }
        Group group = database.getReference(Group.class, id);
        database.refresh(group);
        return Optional.of(group);
    }
}
