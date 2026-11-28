package com.example.gameflix.service;

import com.example.gameflix.model.User;
import com.example.gameflix.repository.UserRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminInitializer {
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordEncoder passwords;

    public AdminInitializer(JdbcTemplate jdbc, UserRepository users, PasswordEncoder passwords) {
        this.jdbc = jdbc;
        this.users = users;
        this.passwords = passwords;
    }

    @Transactional
    public void initialize(String username, String email, String password) {
        if (username.isEmpty() && email.isEmpty() && password.isEmpty()) return;

        // The singleton row serializes initialization across application instances.
        jdbc.update("""
                insert into admin_initialization (id) values (1)
                on duplicate key update id = admin_initialization.id
                """);
        Timestamp completed = jdbc.queryForObject(
                "select completed_at from admin_initialization where id = 1 for update", Timestamp.class);
        if (completed != null) return;

        if (!users.existsByAccountRole(User.ADMIN_ROLE)) {
            if (!AccountValidation.validUsername(username.strip()) || !AccountValidation.validEmail(email)
                    || !AccountValidation.validLoginPassword(password) || password.length() < 12) {
                throw new IllegalStateException("Administrator initialization requires a valid ADMIN_USERNAME, ADMIN_EMAIL, and ADMIN_PASSWORD.");
            }

            String normalizedUsername = username.strip().toLowerCase(Locale.ROOT);
            String normalizedEmail = AccountValidation.normalizeEmail(email);
            if (users.existsByEmailOrUsername(normalizedEmail, normalizedUsername)) throw accountConflict();
            try {
                users.saveAndFlush(User.initialAdministrator(normalizedUsername, normalizedEmail, passwords.encode(password)));
            } catch (DataIntegrityViolationException duplicate) {
                // Avoid propagating a database error that could contain supplied identity values.
                throw accountConflict();
            }
        }
        jdbc.update("update admin_initialization set completed_at = ? where id = 1", Timestamp.from(Instant.now()));
    }

    private static IllegalStateException accountConflict() {
        return new IllegalStateException("Administrator initialization could not save a new account. Check that the configured email and username are unused.");
    }
}
