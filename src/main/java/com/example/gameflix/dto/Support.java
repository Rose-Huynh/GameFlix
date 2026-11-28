package com.example.gameflix.dto;

import com.example.gameflix.model.SupportTicket.*;
import com.example.gameflix.model.TicketEvent.SenderRole;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class Support {
    private Support() {}

    public record Create(String subject, Category category, String description, Integer gameId, String additionalInfo) {}
    public record Reply(String content) {}
    public record Transition(Status status) {}
    public record Management(Integer assignedId, Priority priority) {}
    public record Person(int id, String name) {}
    public record GameOption(int id, String title) {}
    public record Summary(long id, String number, String customer, String subject, Category category,
                          Priority priority, Status status, Person assigned, Instant createdAt, Instant updatedAt) {}
    public record Event(String sender, SenderRole role, String content, Status previousStatus, Status newStatus, Instant createdAt) {}
    public record Detail(Summary ticket, String description, String additionalInfo, GameOption relatedGame,
                         Instant resolvedAt, Instant closedAt, List<Event> conversation, List<Status> allowedStatuses,
                         boolean canReply) {}
    public record Queue(long total, Map<Status, Long> counts, List<Summary> tickets) {}
    public record Error(String message, Map<String, String> fields) {}
}
