package com.example.gameflix.dto;

import com.example.gameflix.service.FeatureService.Key;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class Admin {
    private Admin() {}

    public record GameInput(String title, String description, String genre, Set<String> platforms,
                            String coverUrl, String bannerUrl, LocalDate releaseDate, Boolean available) {}
    public record Availability(Boolean available) {}
    public record Identity(String firstName, String lastName, String username, String email) {}
    public record Access(String role, Boolean suspended) {}
    public record PlanInput(String name, String description, BigDecimal monthlyPrice, List<String> benefits, Boolean available) {}
    public record Plan(String id, String name, String description, BigDecimal monthlyPrice, List<String> benefits, boolean available) {}
    public record Flags(Map<Key, Boolean> features) {}
    public record AdminUser(int id, String firstName, String lastName, String username, String email, String role,
                            boolean suspended, Instant createdAt, String avatar) {}
}
