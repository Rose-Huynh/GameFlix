package com.example.gameflix.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "support_tickets", indexes =
        @Index(name = "idx_tickets_customer_updated", columnList = "customer_id, updated_at"))
public class SupportTicket {
    public enum Category { ACCOUNT, SUBSCRIPTION, TECHNICAL, CATALOG, LOGIN, GENERAL, OTHER }
    public enum Status { OPEN, IN_PROGRESS, AWAITING_CUSTOMER, RESOLVED, CLOSED }
    public enum Priority { LOW, NORMAL, HIGH, URGENT }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", foreignKey = @ForeignKey(name = "fk_ticket_customer"))
    private User customer;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_id", foreignKey = @ForeignKey(name = "fk_ticket_staff"))
    private User assigned;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "game_id", foreignKey = @ForeignKey(name = "fk_ticket_game"))
    private Game game;
    @Column(nullable = false, length = 160)
    private String subject;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 24)
    private Category category;
    @Column(nullable = false, length = 6000)
    private String description;
    @Column(length = 2000)
    private String additionalInfo;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16)
    private Priority priority = Priority.NORMAL;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 24)
    private Status status = Status.OPEN;
    @Column(nullable = false)
    private Instant createdAt;
    @Column(nullable = false)
    private Instant updatedAt;
    private Instant resolvedAt;
    private Instant closedAt;

    protected SupportTicket() {}

    public SupportTicket(User customer, Game game, String subject, Category category,
                         String description, String additionalInfo, Instant now) {
        this.customer = customer;
        this.game = game;
        this.subject = subject;
        this.category = category;
        this.description = description;
        this.additionalInfo = additionalInfo;
        createdAt = updatedAt = now;
    }

    public void transition(Status target, Instant now) {
        status = target;
        if (target == Status.RESOLVED) resolvedAt = now;
        if (target == Status.CLOSED) closedAt = now;
        if (target == Status.IN_PROGRESS) {
            resolvedAt = null;
            closedAt = null;
        }
        touch(now);
    }

    public void manage(User staff, Priority priority, Instant now) {
        assigned = staff;
        this.priority = priority;
        touch(now);
    }

    public void touch(Instant now) { updatedAt = now; }
    public long getId() { return id; }
    public User getCustomer() { return customer; }
    public User getAssigned() { return assigned; }
    public Game getGame() { return game; }
    public String getSubject() { return subject; }
    public Category getCategory() { return category; }
    public String getDescription() { return description; }
    public String getAdditionalInfo() { return additionalInfo; }
    public Priority getPriority() { return priority; }
    public Status getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public Instant getClosedAt() { return closedAt; }
}
