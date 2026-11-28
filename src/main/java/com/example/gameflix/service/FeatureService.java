package com.example.gameflix.service;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FeatureService {
    public enum Key {
        REGISTRATION("New account registration", "Allow visitors to create a new account."),
        CATALOG("Game catalog browsing", "Show the public catalog and game details."),
        GAME_SEARCH("Game search and filtering", "Allow title search and genre filters when the catalog is available."),
        FAVORITES("Favorites", "Allow customers to view, save, and remove favorites."),
        SUBSCRIPTION_ACTIVATE("New subscription activation", "Allow customers to start a simulated subscription."),
        SUBSCRIPTION_CHANGE("Subscription plan changes", "Allow customers to switch active plans."),
        SUPPORT_CREATE("Customer support submission", "Allow customers to submit new tickets. Existing conversations stay available.");

        public final String label;
        public final String description;
        Key(String label, String description) {
            this.label = label;
            this.description = description;
        }
    }

    public record Setting(Key key, String name, String description, boolean enabled, Integer updatedBy, Instant updatedAt) {}

    private final JdbcTemplate jdbc;

    public FeatureService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Bean
    ApplicationRunner seedFeatures() {
        return args -> {
            for (var key : Key.values()) {
                jdbc.update("""
                        insert into feature_settings (feature_key, enabled, updated_at) values (?, true, ?)
                        on duplicate key update feature_key = feature_settings.feature_key
                        """, key.name(), Timestamp.from(Instant.now()));
            }
        };
    }

    public boolean enabled(Key key) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select enabled from feature_settings where feature_key = ?",
                Boolean.class, key.name()));
    }

    public void require(Key key) {
        if (!enabled(key)) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, key.label + " is currently unavailable.");
        }
    }

    public List<Setting> settings() {
        var rows = jdbc.query("""
                select feature_key, enabled, updated_by, updated_at from feature_settings
                """, (rs, row) -> {
            var key = Key.valueOf(rs.getString("feature_key"));
            return new Setting(key, key.label, key.description, rs.getBoolean("enabled"),
                    rs.getObject("updated_by", Integer.class), rs.getTimestamp("updated_at").toInstant());
        });
        return rows.stream().sorted(java.util.Comparator.comparing(Setting::key)).toList();
    }

    public Map<Key, Boolean> publicFlags() {
        var flags = new LinkedHashMap<Key, Boolean>();
        for (var setting : settings()) flags.put(setting.key(), setting.enabled());
        return flags;
    }

    public int update(Key key, boolean enabled, int actor) {
        return jdbc.update("""
                update feature_settings set enabled = ?, updated_by = ?, updated_at = ?
                where feature_key = ? and enabled <> ?
                """, enabled, actor, Timestamp.from(Instant.now()), key.name(), enabled);
    }
}
