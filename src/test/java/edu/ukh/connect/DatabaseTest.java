package edu.ukh.connect;

import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ContextConfiguration;

/** Close each test context before releasing its disposable database schema. */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@ContextConfiguration(initializers = DatabaseTest.SchemaInitializer.class)
public abstract class DatabaseTest {
    static class SchemaInitializer implements ApplicationContextInitializer<ConfigurableApplicationContext> {
        @Override
        public void initialize(ConfigurableApplicationContext context) {
            var database = new TestDatabase().create();
            try {
                var factory = (DefaultListableBeanFactory) context.getBeanFactory();
                factory.registerDisposableBean("testSchemaLease", database::close);
                database.configure(context);
            } catch (RuntimeException failure) {
                database.close();
                throw failure;
            }
        }
    }
}
