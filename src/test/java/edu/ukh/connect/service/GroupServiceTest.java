package edu.ukh.connect.service;

import edu.ukh.connect.model.Group;
import edu.ukh.connect.repository.ClubRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Protects the existing single-process study-group capacity rule. */
class GroupServiceTest {

    @Test
    void fiveStudentsCompetingForTheFinalSeatProduceOneSuccessfulJoin() throws Exception {
        GroupService service = new GroupService(new ClubRepository());
        Group group = service.createGroup("CSE301", LocalDateTime.now(AdminService.BAGHDAD_ZONE)
                .plusDays(1), "Study room", 2, 1L, null);
        int competitors = 5;
        CyclicBarrier start = new CyclicBarrier(competitors);
        List<Future<Boolean>> joins = new ArrayList<>();
        try (var pool = Executors.newFixedThreadPool(competitors)) {
            for (int i = 0; i < competitors; i++) {
                long studentId = 2L + i;
                joins.add(pool.submit(() -> {
                    start.await(10, TimeUnit.SECONDS);
                    return service.joinGroup(group.getId(), studentId);
                }));
            }
            int successes = 0;
            for (Future<Boolean> join : joins) {
                if (join.get(10, TimeUnit.SECONDS)) {
                    successes++;
                }
            }
            assertEquals(1, successes);
        }
    }
}
