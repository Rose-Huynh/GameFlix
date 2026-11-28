package com.example.gameflix.model;

import com.example.gameflix.dto.Account.ProfileInput;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Entity
@Table(name = "users", uniqueConstraints = {
        @UniqueConstraint(name = "uk_users_email", columnNames = "email"),
        @UniqueConstraint(name = "uk_users_username", columnNames = "username")
})
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private int id;
    // Retain the legacy column and its contents during the migration.
    @Column(name = "user_name")
    private String legacyUserName;
    @Column(length = 30)
    private String username;
    @Column(nullable = false)
    private String email;
    @Column(name = "password", nullable = false)
    private String passwordHash;
    @Column(length = 80)
    private String firstName;
    @Column(length = 80)
    private String lastName;
    private LocalDate dateOfBirth;
    @Column(length = 80)
    private String country;
    @Lob
    @Column(columnDefinition = "MEDIUMTEXT")
    private String avatar;
    @Column(length = 500)
    private String biography;
    @Column(length = 255)
    private String preferredPlatforms;
    @Column(length = 255)
    private String favoriteGenres;
    @Column(nullable = false, length = 16, columnDefinition = "VARCHAR(16) DEFAULT 'USER'")
    private String accountRole = "USER";
    @Column(nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    private boolean suspended;
    @Column(nullable = false, columnDefinition = "BIGINT DEFAULT 0")
    private long authVersion;
    private Instant createdAt;
    private Instant termsAcceptedAt;

    protected User() {}

    public User(ProfileInput profile, String passwordHash) {
        updateProfile(profile);
        this.passwordHash = passwordHash;
        this.createdAt = Instant.now();
        this.termsAcceptedAt = createdAt;
    }

    public static User initialAdministrator(String username, String email, String passwordHash) {
        User user = new User();
        user.username = username;
        user.email = email;
        user.passwordHash = passwordHash;
        user.accountRole = ADMIN_ROLE;
        user.createdAt = Instant.now();
        return user;
    }

    public void updateProfile(ProfileInput profile) {
        firstName = profile.firstName();
        lastName = profile.lastName();
        username = profile.username();
        email = profile.email();
        dateOfBirth = profile.dateOfBirth();
        country = profile.country();
        avatar = profile.avatar();
        biography = profile.biography();
        preferredPlatforms = String.join(",", profile.platforms());
        favoriteGenres = String.join(",", profile.genres());
    }

    public void changePassword(String hash) { passwordHash = hash; }

    public static final String SUPPORT_ROLE = "SUPPORT";
    public static final String ADMIN_ROLE = "ADMIN";

    public void updateIdentity(String firstName, String lastName, String username, String email) {
        this.firstName = firstName;
        this.lastName = lastName;
        this.username = username;
        this.email = email;
    }

    public void updateAccess(String role, boolean suspended) {
        if (this.suspended != suspended || !accountRole.equals(role)) authVersion++;
        accountRole = role;
        this.suspended = suspended;
    }

    public String getAccountRole() { return accountRole; }
    public boolean isAdmin() { return ADMIN_ROLE.equals(accountRole); }
    public boolean isSuspended() { return suspended; }
    public long getAuthVersion() { return authVersion; }

    public boolean isSupportStaff() { return SUPPORT_ROLE.equals(accountRole) || isAdmin(); }

    public String displayName(String fallback) {
        String name = ((firstName == null ? "" : firstName) + " " + (lastName == null ? "" : lastName)).strip();
        if (!name.isEmpty()) return name;
        return username == null ? fallback : username;
    }

    public int getId() { return id; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }
    public String getFirstName() { return firstName; }
    public String getLastName() { return lastName; }
    public String getUsername() { return username; }
    public Instant getCreatedAt() { return createdAt; }
    public LocalDate getDateOfBirth() { return dateOfBirth; }
    public String getCountry() { return country; }
    public String getAvatar() { return avatar; }
    public String getBiography() { return biography; }
    public List<String> getPreferredPlatforms() { return split(preferredPlatforms); }
    public List<String> getFavoriteGenres() { return split(favoriteGenres); }

    private static List<String> split(String value) {
        return value == null || value.isEmpty() ? List.of() : List.of(value.split(","));
    }
}
