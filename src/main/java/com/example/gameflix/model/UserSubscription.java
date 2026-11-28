package com.example.gameflix.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import org.hibernate.annotations.Check;

@Entity
@Table(name = "user_subscriptions", uniqueConstraints =
        @UniqueConstraint(name = "uk_subscriptions_active_user", columnNames = "active_user_id"),
        indexes = @Index(name = "idx_subscriptions_user_history", columnList = "user_id, id"))
@Check(name = "ck_subscriptions_active_user", constraints = """
        (status = 'ACTIVE' and active_user_id is not null and active_user_id = user_id)
        or (status <> 'ACTIVE' and active_user_id is null)
        """)
public class UserSubscription {
    public enum Status { ACTIVE, CANCELED, EXPIRED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", foreignKey = @ForeignKey(name = "fk_subscriptions_user"))
    private User user;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "plan_id", foreignKey = @ForeignKey(name = "fk_subscriptions_plan"))
    private SubscriptionPlan plan;
    private Integer activeUserId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status;
    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal monthlyPrice;
    @Column(length = 60)
    private String planName;
    @Column(length = 255)
    private String planDescription;
    @Column(length = 1000)
    private String planBenefits;
    @Column(nullable = false)
    private LocalDate startDate;
    @Column(nullable = false)
    private LocalDate nextBillingDate;
    private LocalDate endDate;
    private Instant canceledAt;
    @Column(length = 500)
    private String cancellationReason;
    @Column(nullable = false)
    private Instant createdAt;
    @Column(nullable = false)
    private Instant updatedAt;

    protected UserSubscription() {}

    public UserSubscription(User user, SubscriptionPlan plan, LocalDate start, Instant now) {
        this.user = user;
        this.plan = plan;
        activeUserId = user.getId();
        status = Status.ACTIVE;
        monthlyPrice = plan.getMonthlyPrice();
        planName = plan.getName();
        planDescription = plan.getDescription();
        planBenefits = String.join("\n", plan.getBenefits());
        startDate = start;
        nextBillingDate = start.plusMonths(1);
        createdAt = now;
        updatedAt = now;
    }

    public void cancel(String reason, Instant now) {
        status = Status.CANCELED;
        activeUserId = null;
        canceledAt = now;
        cancellationReason = reason;
        endDate = nextBillingDate;
        updatedAt = now;
    }

    public void expire(LocalDate end, Instant now) {
        status = Status.EXPIRED;
        activeUserId = null;
        endDate = end;
        updatedAt = now;
    }

    public String getPlanName() { return planName == null ? plan.getName() : planName; }
    public String getPlanDescription() { return planDescription == null ? plan.getDescription() : planDescription; }
    public java.util.List<String> getPlanBenefits() { return planBenefits == null ? plan.getBenefits() : planBenefits.lines().toList(); }

    public long getId() { return id; }
    public SubscriptionPlan getPlan() { return plan; }
    public Status getStatus() { return status; }
    public BigDecimal getMonthlyPrice() { return monthlyPrice; }
    public LocalDate getStartDate() { return startDate; }
    public LocalDate getNextBillingDate() { return nextBillingDate; }
    public LocalDate getEndDate() { return endDate; }
    public Instant getCanceledAt() { return canceledAt; }
    public String getCancellationReason() { return cancellationReason; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
