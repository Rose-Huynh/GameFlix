package com.example.gameflix.model;

import com.example.gameflix.model.SupportTicket.Status;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "ticket_events", indexes = @Index(name = "idx_ticket_events_ticket", columnList = "ticket_id, id"))
public class TicketEvent {
    public enum SenderRole { CUSTOMER, SUPPORT }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ticket_id", foreignKey = @ForeignKey(name = "fk_event_ticket"))
    private SupportTicket ticket;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", foreignKey = @ForeignKey(name = "fk_event_sender"))
    private User sender;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 12)
    private SenderRole senderRole;
    @Column(length = 6000)
    private String content;
    @Enumerated(EnumType.STRING) @Column(length = 24)
    private Status previousStatus;
    @Enumerated(EnumType.STRING) @Column(length = 24)
    private Status newStatus;
    @Column(nullable = false)
    private Instant createdAt;

    protected TicketEvent() {}

    public TicketEvent(SupportTicket ticket, User sender, SenderRole role, String content,
                       Status previous, Status next, Instant now) {
        this.ticket = ticket;
        this.sender = sender;
        senderRole = role;
        this.content = content;
        previousStatus = previous;
        newStatus = next;
        createdAt = now;
    }

    public User getSender() { return sender; }
    public SenderRole getSenderRole() { return senderRole; }
    public String getContent() { return content; }
    public Status getPreviousStatus() { return previousStatus; }
    public Status getNewStatus() { return newStatus; }
    public Instant getCreatedAt() { return createdAt; }
}
