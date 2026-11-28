package com.example.gameflix.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class Subscription {
    private Subscription() {}

    public record Plan(String id, String name, String description, BigDecimal monthlyPrice, List<String> benefits) {}

    public record Membership(long id, Plan plan, String status, BigDecimal monthlyPrice,
                             LocalDate startDate, LocalDate nextBillingDate, LocalDate endDate,
                             Instant canceledAt, String cancellationReason, boolean accessAvailable,
                             Instant createdAt, Instant updatedAt) {}

    public record State(String status, Membership subscription) {}
    public record Quote(Plan plan, LocalDate startDate, LocalDate nextBillingDate) {}
    public record Selection(String planId, Long currentId, LocalDate startDate, BigDecimal monthlyPrice) {}
    public record Cancellation(Long currentId, String reason) {}
    public record Error(String message) {}
}
