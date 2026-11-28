package com.example.gameflix.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class Account {
    private Account() {}

    public record ProfileInput(String firstName, String lastName, String username, String email,
                               LocalDate dateOfBirth, String country, String avatar, String biography,
                               List<String> platforms, List<String> genres, String currentPassword) {}

    public record RegistrationProfile(String firstName, String lastName, String username,
                                      String email, LocalDate dateOfBirth) {
        public ProfileInput toProfileInput() {
            return new ProfileInput(firstName, lastName, username, email, dateOfBirth,
                    null, null, null, null, null, null);
        }
    }

    public record Registration(RegistrationProfile profile, String password, String confirmPassword,
                               boolean acceptTerms) {}

    public record PasswordChange(String currentPassword, String password, String confirmPassword) {}

    public record Profile(int id, String email, String firstName, String lastName, String username,
                          Instant createdAt, LocalDate dateOfBirth, String country, String avatar,
                          String biography, List<String> platforms, List<String> genres, long favoritesCount, long unresolvedTickets, boolean supportStaff, boolean admin) {}

    public record Error(String message, Map<String, String> fields) {}
}
