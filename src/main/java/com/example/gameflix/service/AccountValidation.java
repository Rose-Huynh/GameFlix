package com.example.gameflix.service;

import com.example.gameflix.dto.Account.ProfileInput;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

final class AccountValidation {
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9_]{3,30}");
    private static final Set<String> PLATFORMS = Set.of("PC", "PlayStation 4", "PlayStation 5",
            "Xbox One", "Xbox Series X/S", "Nintendo Switch", "macOS");
    private static final Set<String> GENRES = Set.of("Action", "Adventure", "RPG", "Simulation", "Strategy", "Sports");
    private static final int MAX_AVATAR_BYTES = 512 * 1024;

    private AccountValidation() {}

    static boolean validUsername(String username) {
        return USERNAME.matcher(username).matches();
    }

    static boolean validEmail(String email) {
        return email != null && email.strip().length() <= 255 && EMAIL.matcher(email.strip()).matches();
    }

    static boolean validLoginPassword(String password) {
        return password != null && !password.isBlank() && password.length() <= 64
                && password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    static void password(String password, String confirm, Map<String, String> errors) {
        if (!validLoginPassword(password) || password.length() < 12) {
            errors.put("password", "Use 12–64 characters (at most 72 UTF-8 bytes).");
        }
        if (confirm == null || confirm.isEmpty() || !confirm.equals(password)) {
            errors.put("confirmPassword", "Enter the same password again.");
        }
    }

    static ProfileInput profile(ProfileInput input, Map<String, String> errors) {
        if (input == null) input = new ProfileInput(null, null, null, null, null, null, null, null, null, null, null);
        String first = text(input.firstName(), "firstName", 80, true, errors);
        String last = text(input.lastName(), "lastName", 80, true, errors);
        String username = input.username() == null ? "" : input.username().strip();
        if (!validUsername(username)) {
            errors.put("username", "Use 3–30 letters, numbers, or underscores.");
        }
        if (!validEmail(input.email())) errors.put("email", "Enter a valid email address.");
        LocalDate birth = input.dateOfBirth();
        if (birth != null && (birth.getYear() < 1900 || birth.isAfter(LocalDate.now(ZoneOffset.UTC)))) {
            errors.put("dateOfBirth", "Enter a date from 1900 through today.");
        }
        String avatar = input.avatar();
        if (avatar != null && !validAvatar(avatar)) {
            errors.put("avatar", "Choose a valid PNG or JPEG up to 512 KB and 1024 × 1024 pixels.");
        }
        return new ProfileInput(first, last, username.toLowerCase(Locale.ROOT),
                validEmail(input.email()) ? normalizeEmail(input.email()) : null, birth,
                text(input.country(), "country", 80, false, errors), avatar,
                text(input.biography(), "biography", 500, false, errors),
                choices(input.platforms(), PLATFORMS, "platforms", errors),
                choices(input.genres(), GENRES, "genres", errors), input.currentPassword());
    }

    static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static String text(String value, String field, int limit, boolean required, Map<String, String> errors) {
        String clean = value == null ? "" : value.strip();
        if (required && clean.isEmpty()) errors.put(field, "This field is required.");
        if (clean.length() > limit) errors.put(field, "Use at most " + limit + " characters.");
        return clean.isEmpty() ? null : clean;
    }

    private static List<String> choices(List<String> values, Set<String> allowed, String field, Map<String, String> errors) {
        if (values == null) return List.of();
        if (values.size() > allowed.size() || values.stream().anyMatch(value -> value == null || !allowed.contains(value))) {
            errors.put(field, "Select values from the available options.");
            return List.of();
        }
        return values.stream().distinct().toList();
    }

    private static boolean validAvatar(String avatar) {
        String format;
        if (avatar.startsWith("data:image/png;base64,")) format = "png";
        else if (avatar.startsWith("data:image/jpeg;base64,")) format = "jpeg";
        else return false;
        if (avatar.length() > (MAX_AVATAR_BYTES + 2) / 3 * 4 + 24) return false;
        try {
            byte[] bytes = Base64.getDecoder().decode(avatar.substring(avatar.indexOf(',') + 1));
            if (bytes.length > MAX_AVATAR_BYTES) return false;
            try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers = ImageIO.getImageReaders(stream);
                if (!readers.hasNext()) return false;
                var reader = readers.next();
                try {
                    reader.setInput(stream, true, true);
                    return format.equalsIgnoreCase(reader.getFormatName())
                            && reader.getWidth(0) <= 1024 && reader.getHeight(0) <= 1024 && reader.read(0) != null;
                } finally {
                    reader.dispose();
                }
            }
        } catch (IllegalArgumentException | IOException exception) {
            return false;
        }
    }
}
