package edu.ukh.connect.model;

import edu.ukh.connect.DatabaseTest;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.HashSet;
import java.util.Set;
import org.hibernate.Hibernate;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

/** Verifies generated club identity across persistence contexts and lazy references. */
class ClubIdentityTest extends DatabaseTest {
    @PersistenceContext
    private EntityManager entities;

    @Test
    @Transactional
    void setMembershipSurvivesInsertReloadAndDetachedProxyComparison() {
        Club original = new Club("Chess", "Games", "Practice");
        Set<Club> clubs = new HashSet<>();
        clubs.add(original);
        int initialHash = original.hashCode();
        assertNull(original.getClubId());
        entities.persist(original);
        entities.flush();
        Long id = original.getClubId();
        assertNotNull(id);
        assertEquals(initialHash, original.hashCode());
        assertTrue(clubs.contains(original));
        entities.clear();

        Club loaded = entities.find(Club.class, id);
        assertNotSame(original, loaded);
        assertEquals(original, loaded);
        assertFalse(clubs.add(loaded));
        entities.clear();

        Club proxy = entities.getReference(Club.class, id);
        entities.detach(proxy);
        assertFalse(Hibernate.isInitialized(proxy));
        assertEquals(proxy, loaded);
        assertEquals(loaded, proxy);
        assertEquals(initialHash, proxy.hashCode());
        assertTrue(clubs.remove(proxy));
        assertTrue(clubs.isEmpty());
        assertFalse(Hibernate.isInitialized(proxy));
    }
}
