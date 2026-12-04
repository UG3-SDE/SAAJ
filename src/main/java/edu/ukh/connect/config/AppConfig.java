package edu.ukh.connect.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/** Enables service transactions shared by Hibernate and JDBC repositories. */
@Configuration
@EnableTransactionManagement
public class AppConfig {
}
