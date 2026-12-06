package edu.ukh.connect;

import java.net.URI;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.beans.factory.support.RootBeanDefinition;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** Owns one disposable schema on the independently approved PostgreSQL endpoint. */
final class TestDatabase implements AutoCloseable {
    private final String url;
    private final String password;
    private final String schema = "test_" + UUID.randomUUID().toString().replace("-", "");
    private long schemaOid;

    TestDatabase() {
        url = System.getenv("UKH_TEST_DB_URL");
        password = System.getenv("UKH_TEST_DB_PASSWORD");
        validate(url, System.getenv("UKH_TEST_DB_APPROVED_ENDPOINT"), System.getenv("UKH_TEST_DB_USER"));
        if (password == null) {
            throw unsafe();
        }
    }

    static void validate(String url, String approved, String role) {
        try {
            if (!"ukh_test_runner".equals(role) || url == null || !url.startsWith("jdbc:postgresql://")) {
                throw unsafe();
            }
            URI uri = URI.create(url.substring(5));
            String endpoint = uri.getHost() + ":" + (uri.getPort() == -1 ? 5432 : uri.getPort());
            if (uri.getHost() == null || !endpoint.equals(approved) || !"/ukh_test".equals(uri.getPath())
                    || uri.getRawUserInfo() != null || uri.getFragment() != null
                    || (uri.getRawQuery() != null && !"sslmode=verify-full".equals(uri.getRawQuery()))) {
                throw unsafe();
            }
            if (!"127.0.0.1".equals(uri.getHost()) && !"localhost".equals(uri.getHost())
                    && !"sslmode=verify-full".equals(uri.getRawQuery())) {
                throw unsafe();
            }
        } catch (IllegalArgumentException invalid) {
            throw unsafe();
        }
    }

    private static IllegalStateException unsafe() {
        return new IllegalStateException("Dedicated PostgreSQL test target could not be verified.");
    }

    private Connection connect() throws SQLException {
        Connection connection = DriverManager.getConnection(url, "ukh_test_runner", password);
        try (var query = connection.createStatement(); var rows = query.executeQuery("""
                select current_database() = 'ukh_test' and current_user = 'ukh_test_runner'
                    and d.datdba <> pg_roles.oid and session_user = current_user
                    and not (rolsuper or rolcreatedb or rolcreaterole
                    or rolreplication or rolbypassrls)
                    and not exists (select from pg_auth_members where member = pg_roles.oid)
                    and shobj_description(d.oid, 'pg_database') = 'UKH Connect disposable test database'
                from pg_roles, pg_database d where rolname = current_user and datname = current_database()
                """)) {
            if (!rows.next() || !rows.getBoolean(1)) {
                throw unsafe();
            }
            return connection;
        } catch (SQLException | RuntimeException failure) {
            connection.close();
            throw unsafe();
        }
    }

    String schema() {
        return schema;
    }

    /** Record ownership only after successful creation and commit. */
    TestDatabase create() {
        if (schemaOid != 0) {
            throw new IllegalStateException("This test schema is already allocated.");
        }
        try (var connection = connect(); var statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            statement.execute("create schema " + schema);
            long oid = ownedOid(connection);
            connection.commit();
            schemaOid = oid;
            return this;
        } catch (SQLException failure) {
            throw unsafe();
        }
    }

    private long ownedOid(Connection connection) throws SQLException {
        try (var statement = connection.prepareStatement("""
                select oid from pg_namespace where nspname = ? and nspowner = current_user::regrole
                """)) {
            statement.setString(1, schema);
            try (var rows = statement.executeQuery()) {
                if (!rows.next()) {
                    throw unsafe();
                }
                return rows.getLong(1);
            }
        }
    }

    /** Bind Flyway and Hibernate to the same verified connection source. */
    void configure(ConfigurableApplicationContext context) {
        var registry = (BeanDefinitionRegistry) context.getBeanFactory();
        var source = new DriverManagerDataSource() {
            @Override
            public Connection getConnection() throws SQLException {
                try {
                    var connection = connect();
                    try {
                        if (schemaOid == 0 || ownedOid(connection) != schemaOid) {
                            throw unsafe();
                        }
                        connection.setSchema(schema);
                        return connection;
                    } catch (Exception failure) {
                        connection.close();
                        throw unsafe();
                    }
                } catch (SQLException failure) {
                    throw unsafe();
                }
            }
        };
        context.getBeanFactory().registerSingleton("dataSource", source);
        var migration = new RootBeanDefinition(Flyway.class);
        migration.setInstanceSupplier(() -> Flyway.configure().dataSource(source).schemas(schema)
                .createSchemas(false).cleanDisabled(true).locations("classpath:db/migration", "classpath:db/demo")
                .load());
        migration.setInitMethodName("migrate");
        registry.registerBeanDefinition("flyway", migration);
    }

    @Override
    public void close() {
        if (schemaOid == 0) {
            return;
        }
        if (!schema.matches("test_[0-9a-f]{32}")) {
            throw unsafe();
        }
        try (var connection = connect(); var statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            if (ownedOid(connection) != schemaOid) {
                throw unsafe();
            }
            // RESTRICT preserves external dependants. Drop the related tables together.
            var tables = new ArrayList<String>();
            try (var query = connection.prepareStatement("""
                    select format('%I.%I', schemaname, tablename) from pg_tables where schemaname = ?
                    """)) {
                query.setString(1, schema);
                try (var rows = query.executeQuery()) {
                    while (rows.next()) {
                        tables.add(rows.getString(1));
                    }
                }
            }
            if (!tables.isEmpty()) {
                statement.execute("drop table " + String.join(", ", tables) + " restrict");
            }
            statement.execute("drop schema " + schema + " restrict");
            connection.commit();
            schemaOid = 0;
        } catch (SQLException failure) {
            throw new IllegalStateException("Isolated test schema cleanup failed.");
        }
    }
}
