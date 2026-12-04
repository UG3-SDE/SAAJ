package edu.ukh.connect;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Main Spring Boot entry point for the UKH Connect web application.
 */
@SpringBootApplication
public class UkhConnectApplication {

    /**
     * Launches the UKH Connect embedded web server.
     */
    public static void main(String[] args) {
        SpringApplication.run(UkhConnectApplication.class, args);
    }
}