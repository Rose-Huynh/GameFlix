package com.example.gameflix.service;

import com.example.gameflix.dto.Account;
import com.example.gameflix.model.User;
import com.example.gameflix.repository.FavoriteRepository;
import com.example.gameflix.repository.UserRepository;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserService {
    private final UserRepository repository;
    private final FavoriteRepository favorites;
    private final SupportService support;
    private final PasswordEncoder encoder;
    private final String dummyHash;

    public UserService(UserRepository repository, FavoriteRepository favorites, PasswordEncoder encoder, SupportService support) {
        this.repository = repository;
        this.favorites = favorites;
        this.support = support;
        this.encoder = encoder;
        this.dummyHash = encoder.encode("unknown-user-timing-placeholder");
    }

    public static final class InvalidAccount extends RuntimeException {
        private final boolean conflict;
        private final Map<String, String> fields;

        InvalidAccount(boolean conflict, Map<String, String> fields) {
            this.conflict = conflict;
            this.fields = Map.copyOf(fields);
        }

        public boolean isConflict() { return conflict; }
        public Map<String, String> getFields() { return fields; }
    }

    public void register(Account.Registration registration) {
        var errors = new LinkedHashMap<String, String>();
        var profile = AccountValidation.profile(registration.profile() == null ? null : registration.profile().toProfileInput(), errors);
        AccountValidation.password(registration.password(), registration.confirmPassword(), errors);
        if (!registration.acceptTerms()) errors.put("acceptTerms", "Accept the terms and privacy policy to continue.");
        validate(errors);
        save(new User(profile, encoder.encode(registration.password())));
    }

    public Optional<User> login(String email, String password) {
        if (!AccountValidation.validEmail(email) || !AccountValidation.validLoginPassword(password)) return Optional.empty();
        var user = repository.findByEmail(AccountValidation.normalizeEmail(email)).filter(account -> !account.isSuspended());
        boolean matches = encoder.matches(password, user.map(User::getPasswordHash).orElse(dummyHash));
        return matches ? user : Optional.empty();
    }

    @Transactional(readOnly = true)
    public Account.Profile profile(int id) {
        return response(repository.findById(id).orElseThrow(UserService::unauthorized));
    }

    @Transactional
    public Account.Profile update(int id, Account.ProfileInput input) {
        var errors = new LinkedHashMap<String, String>();
        var profile = AccountValidation.profile(input, errors);
        validate(errors);
        var user = repository.findLocked(id).orElseThrow(UserService::unauthorized);
        if (!user.getEmail().equals(profile.email())) requirePassword(user, profile.currentPassword());
        user.updateProfile(profile);
        save(user);
        return response(user);
    }

    @Transactional
    public void changePassword(int id, Account.PasswordChange change) {
        var errors = new LinkedHashMap<String, String>();
        AccountValidation.password(change.password(), change.confirmPassword(), errors);
        validate(errors);
        var user = repository.findLocked(id).orElseThrow(UserService::unauthorized);
        requirePassword(user, change.currentPassword());
        user.changePassword(encoder.encode(change.password()));
    }

    private void requirePassword(User user, String password) {
        if (!AccountValidation.validLoginPassword(password) || !encoder.matches(password, user.getPasswordHash())) {
            throw new InvalidAccount(false, Map.of("currentPassword", "The current password is incorrect."));
        }
    }

    private void save(User user) {
        try {
            repository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
                if (cause instanceof ConstraintViolationException violation && violation.getConstraintName() != null) {
                    String constraint = violation.getConstraintName().toLowerCase(Locale.ROOT);
                    if (constraint.contains("uk_users_email")) {
                        throw new InvalidAccount(true, Map.of("email", "Email already registered."));
                    }
                    if (constraint.contains("uk_users_username")) {
                        throw new InvalidAccount(true, Map.of("username", "Username already taken."));
                    }
                }
            }
            throw exception;
        }
    }

    private Account.Profile response(User user) {
        return new Account.Profile(user.getId(), user.getEmail(), user.getFirstName(), user.getLastName(),
                user.getUsername(), user.getCreatedAt(), user.getDateOfBirth(), user.getCountry(), user.getAvatar(),
                user.getBiography(), user.getPreferredPlatforms(), user.getFavoriteGenres(), favorites.countByUserId(user.getId()),
                support.unresolvedCount(user.getId()), user.isSupportStaff(), user.isAdmin());
    }

    private static void validate(Map<String, String> errors) {
        if (!errors.isEmpty()) throw new InvalidAccount(false, errors);
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }
}
