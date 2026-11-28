package com.example.gameflix.config;

import com.example.gameflix.service.AdminInitializer;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AdminInitializationConfig {
    @Bean
    ApplicationRunner initializeAdministrator(AdminInitializer initializer) {
        return args -> initializer.initialize(environment("ADMIN_USERNAME"), environment("ADMIN_EMAIL"),
                environment("ADMIN_PASSWORD"));
    }

    private static String environment(String name) {
        String value = System.getenv(name);
        return value == null ? "" : value;
    }
}
