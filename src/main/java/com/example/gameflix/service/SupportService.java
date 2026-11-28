package com.example.gameflix.service;

import com.example.gameflix.dto.Support;
import com.example.gameflix.model.SupportTicket;
import com.example.gameflix.model.SupportTicket.Status;
import com.example.gameflix.model.TicketEvent;
import com.example.gameflix.model.TicketEvent.SenderRole;
import com.example.gameflix.model.User;
import com.example.gameflix.repository.*;
import java.time.Instant;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class SupportService {
    private static final List<String> STAFF_ROLES = List.of(User.SUPPORT_ROLE, User.ADMIN_ROLE);
    private static final List<Status> UNRESOLVED = List.of(Status.OPEN, Status.IN_PROGRESS, Status.AWAITING_CUSTOMER);
    private final SupportTicketRepository tickets;
    private final TicketEventRepository events;
    private final UserRepository users;
    private final GameRepository games;

    public SupportService(SupportTicketRepository tickets, TicketEventRepository events,
                          UserRepository users, GameRepository games) {
        this.tickets = tickets;
        this.events = events;
        this.users = users;
        this.games = games;
    }

    public static final class Validation extends RuntimeException {
        private final Map<String, String> fields;
        Validation(Map<String, String> fields) { this.fields = Map.copyOf(fields); }
        public Map<String, String> fields() { return fields; }
    }

    @Transactional(readOnly = true)
    public long unresolvedCount(int id) {
        return tickets.countByCustomerIdAndStatusIn(id, UNRESOLVED);
    }

    public Support.Detail create(int id, Support.Create input) {
        User actor = actor(id, false);
        Map<String, String> errors = new LinkedHashMap<>();
        String subject = text(input.subject(), "subject", 160, true, errors);
        String description = text(input.description(), "description", 6000, true, errors);
        String extra = text(input.additionalInfo(), "additionalInfo", 2000, false, errors);
        if (input.category() == null) errors.put("category", "Choose an issue category.");
        var game = input.gameId() == null ? null : games.findByIdAndAvailableTrue(input.gameId()).orElse(null);
        if (input.gameId() != null && game == null) errors.put("gameId", "Choose a valid game.");
        validate(errors);
        var ticket = tickets.save(new SupportTicket(actor, game, subject, input.category(), description, extra, Instant.now()));
        return detail(ticket, false);
    }

    @Transactional(readOnly = true)
    public List<Support.Summary> customerTickets(int id) {
        actor(id, false);
        return tickets.findByCustomerIdOrderByUpdatedAtDescIdDesc(id).stream().map(SupportService::summary).toList();
    }

    @Transactional(readOnly = true)
    public Support.Queue staffTickets(int id) {
        actor(id, true);
        var rows = tickets.findAllByOrderByUpdatedAtDescIdDesc();
        var counts = new EnumMap<Status, Long>(Status.class);
        for (var ticket : rows) counts.merge(ticket.getStatus(), 1L, Long::sum);
        return new Support.Queue(rows.size(), counts, rows.stream().map(SupportService::summary).toList());
    }

    @Transactional(readOnly = true)
    public List<Support.Person> staffDirectory(int id) {
        actor(id, true);
        return users.findByAccountRoleInAndSuspendedFalseOrderById(STAFF_ROLES).stream().map(SupportService::person).toList();
    }

    @Transactional(readOnly = true)
    public Support.Detail get(int actorId, long id, boolean staff) {
        actor(actorId, staff);
        var ticket = staff ? tickets.findById(id) : tickets.findByIdAndCustomerId(id, actorId);
        return detail(ticket.orElseThrow(SupportService::missing), staff);
    }

    public Support.Detail reply(int actorId, long id, boolean staff, Support.Reply input) {
        User actor = actor(actorId, staff);
        SupportTicket ticket = lock(actorId, id, staff);
        if (!canReply(ticket.getStatus(), staff)) throw conflict("Replies are unavailable in this status.");
        Map<String, String> errors = new LinkedHashMap<>();
        String content = text(input.content(), "content", 6000, true, errors);
        validate(errors);
        Instant now = Instant.now();
        events.save(new TicketEvent(ticket, actor, role(staff), content, null, null, now));
        ticket.touch(now);
        if (!staff && ticket.getStatus() == Status.AWAITING_CUSTOMER) {
            transition(ticket, actor, false, Status.IN_PROGRESS, now);
        }
        return detail(ticket, staff);
    }

    public Support.Detail changeStatus(int actorId, long id, boolean staff, Support.Transition input) {
        User actor = actor(actorId, staff);
        SupportTicket ticket = lock(actorId, id, staff);
        if (input.status() == null || !allowed(ticket.getStatus(), staff).contains(input.status())) {
            throw conflict("This ticket cannot move to the selected status.");
        }
        transition(ticket, actor, staff, input.status(), Instant.now());
        return detail(ticket, staff);
    }

    public Support.Detail manage(int actorId, long id, Support.Management input) {
        actor(actorId, true);
        SupportTicket ticket = lock(actorId, id, true);
        if (input.priority() == null) throw new Validation(Map.of("priority", "Choose a priority."));
        User assignee = input.assignedId() == null ? null : users.findByIdAndAccountRoleInAndSuspendedFalse(input.assignedId(), STAFF_ROLES)
                .orElseThrow(() -> new Validation(Map.of("assignedId", "Select an authorized support staff member.")));
        ticket.manage(assignee, input.priority(), Instant.now());
        return detail(ticket, true);
    }

    private void transition(SupportTicket ticket, User actor, boolean staff, Status target, Instant now) {
        Status previous = ticket.getStatus();
        ticket.transition(target, now);
        events.save(new TicketEvent(ticket, actor, role(staff), null, previous, target, now));
    }

    private User actor(int id, boolean staff) {
        User user = users.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (staff && !user.isSupportStaff()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Support staff access is required.");
        return user;
    }

    private SupportTicket lock(int actor, long id, boolean staff) {
        return (staff ? tickets.findLocked(id) : tickets.findCustomerLocked(id, actor))
                .orElseThrow(SupportService::missing);
    }

    private Support.Detail detail(SupportTicket ticket, boolean staff) {
        var history = events.findByTicketIdOrderByIdAsc(ticket.getId()).stream()
                .map(event -> new Support.Event(event.getSender().displayName(event.getSenderRole() == SenderRole.SUPPORT
                        ? "Support staff" : "Customer"), event.getSenderRole(), event.getContent(),
                        event.getPreviousStatus(), event.getNewStatus(), event.getCreatedAt()))
                .toList();
        var game = Optional.ofNullable(ticket.getGame()).map(item -> new Support.GameOption(item.getId(), item.getTitle())).orElse(null);
        return new Support.Detail(summary(ticket), ticket.getDescription(), ticket.getAdditionalInfo(), game,
                ticket.getResolvedAt(), ticket.getClosedAt(), history, allowed(ticket.getStatus(), staff),
                canReply(ticket.getStatus(), staff));
    }

    private static Support.Summary summary(SupportTicket ticket) {
        return new Support.Summary(ticket.getId(), "GF-" + (ticket.getId() + 1000), ticket.getCustomer().displayName("Customer"),
                ticket.getSubject(), ticket.getCategory(), ticket.getPriority(), ticket.getStatus(),
                Optional.ofNullable(ticket.getAssigned()).map(SupportService::person).orElse(null),
                ticket.getCreatedAt(), ticket.getUpdatedAt());
    }

    private static Support.Person person(User user) {
        return new Support.Person(user.getId(), user.displayName("Support staff"));
    }

    private static SenderRole role(boolean staff) { return staff ? SenderRole.SUPPORT : SenderRole.CUSTOMER; }

    private static boolean canReply(Status status, boolean staff) {
        return UNRESOLVED.contains(status) || staff && status == Status.RESOLVED;
    }

    private static List<Status> allowed(Status status, boolean staff) {
        if (!staff) return status == Status.RESOLVED ? List.of(Status.CLOSED, Status.IN_PROGRESS) : List.of();
        return switch (status) {
            case OPEN -> List.of(Status.IN_PROGRESS, Status.AWAITING_CUSTOMER, Status.RESOLVED, Status.CLOSED);
            case IN_PROGRESS -> List.of(Status.AWAITING_CUSTOMER, Status.RESOLVED, Status.CLOSED);
            case AWAITING_CUSTOMER -> List.of(Status.IN_PROGRESS, Status.RESOLVED, Status.CLOSED);
            case RESOLVED -> List.of(Status.IN_PROGRESS, Status.CLOSED);
            case CLOSED -> List.of(Status.IN_PROGRESS);
        };
    }

    private static String text(String value, String field, int limit, boolean required, Map<String, String> errors) {
        String cleaned = value == null ? "" : value.strip();
        if (required && cleaned.isEmpty()) errors.put(field, "This field is required.");
        else if (cleaned.length() > limit) errors.put(field, "Use at most " + limit + " characters.");
        return cleaned.isEmpty() ? null : cleaned;
    }

    private static void validate(Map<String, String> errors) {
        if (!errors.isEmpty()) throw new Validation(errors);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Ticket not found.");
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
