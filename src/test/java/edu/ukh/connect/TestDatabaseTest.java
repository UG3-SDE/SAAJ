package edu.ukh.connect;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.context.support.GenericApplicationContext;

import static org.junit.jupiter.api.Assertions.*;

class TestDatabaseTest {
    @Test
    void rejectsMissingMismatchedOrAmbiguousTargetsBeforeConnecting() {
        String target = "jdbc:postgresql://localhost:5432/ukh_test";
        String role = "ukh_test_runner";
        assertThrows(IllegalStateException.class, () -> TestDatabase.validate(null, "localhost:5432", role));
        assertThrows(IllegalStateException.class, () -> TestDatabase.validate(target, null, role));
        assertThrows(IllegalStateException.class, () -> TestDatabase.validate(target, "localhost:5433", role));
        assertThrows(IllegalStateException.class, () -> TestDatabase.validate(target, "localhost:5432", "postgres"));
        for (String invalid : new String[]{target.replace("ukh_test", "production_test"),
                target.replace("ukh_test", "ukh_dev"), target + "?currentSchema=public",
                target.replace("localhost", "localhost,other")}) {
            assertThrows(IllegalStateException.class, () -> TestDatabase.validate(invalid, "localhost:5432", role));
        }
    }

    @Test
    void failedContextAndSuccessfulContextCleanOnlyTheirOwnSchemas() {
        try (var observer = new TestDatabase().create(); var context = new GenericApplicationContext()) {
            observer.configure(context);
            context.refresh();
            var sql = new JdbcTemplate(context.getBean(javax.sql.DataSource.class));
            var initializer = new DatabaseTest.SchemaInitializer();
            for (boolean fail : new boolean[]{true, false}) {
                String created;
                try (var scoped = new GenericApplicationContext()) {
                    initializer.initialize(scoped);
                    var source = scoped.getBeanFactory().getBean("dataSource", javax.sql.DataSource.class);
                    created = new JdbcTemplate(source).queryForObject("select current_schema()", String.class);
                    if (fail) {
                        scoped.registerBean("broken", Object.class, () -> { throw new IllegalStateException("fixture"); });
                        assertThrows(org.springframework.beans.BeansException.class, scoped::refresh);
                    } else {
                        scoped.refresh();
                    }
                }
                assertFalse(sql.queryForObject("select exists(select from pg_namespace where nspname=?)",
                        Boolean.class, created));
                assertEquals(observer.schema(), sql.queryForObject("select current_schema()", String.class));
            }
        }
    }
}
