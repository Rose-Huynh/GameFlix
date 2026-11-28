package com.example.gameflix.service;

import com.example.gameflix.dto.Subscription;
import com.example.gameflix.model.SubscriptionPlan;
import com.example.gameflix.model.User;
import com.example.gameflix.model.UserSubscription;
import com.example.gameflix.model.UserSubscription.Status;
import com.example.gameflix.repository.SubscriptionPlanRepository;
import com.example.gameflix.repository.UserRepository;
import com.example.gameflix.repository.UserSubscriptionRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SubscriptionService {
    private final SubscriptionPlanRepository plans;
    private final UserSubscriptionRepository subscriptions;
    private final UserRepository users;

    public SubscriptionService(SubscriptionPlanRepository plans,
                               UserSubscriptionRepository subscriptions, UserRepository users) {
        this.plans = plans;
        this.subscriptions = subscriptions;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<Subscription.Plan> plans() {
        return plans.findByAvailableTrueOrderByDisplayOrder().stream().map(SubscriptionService::plan).toList();
    }

    @Transactional(readOnly = true)
    public Subscription.Quote quote(String planId) {
        var start = today(Instant.now());
        return new Subscription.Quote(plan(availablePlan(planId)), start, start.plusMonths(1));
    }

    @Transactional
    public Subscription.State current(int userId) {
        User user = lockUser(userId);
        Instant now = Instant.now();
        return state(latest(user, now));
    }

    @Transactional
    public List<Subscription.Membership> history(int userId) {
        User user = lockUser(userId);
        Instant now = Instant.now();
        return subscriptions.findByUserIdOrderByIdDesc(user.getId()).stream()
                .map(entry -> refresh(entry, now))
                .map(SubscriptionService::membership)
                .toList();
    }

    @Transactional
    public Subscription.State select(int userId, Subscription.Selection choice, boolean change) {
        var user = lockUser(userId);
        Instant now = Instant.now();
        LocalDate start = today(now);
        var previous = latest(user, now);
        requireCurrent(previous, choice.currentId());
        boolean active = previous != null && previous.getStatus() == Status.ACTIVE;
        if (change != active) {
            throw conflict(active ? "You already have an active subscription. Use Change Plan."
                    : "You no longer have an active subscription. Select a new plan.");
        }
        availablePlanId(choice.planId());
        SubscriptionPlan selected = plans.findLocked(choice.planId()).filter(SubscriptionPlan::isAvailable)
                .orElseThrow(SubscriptionService::unavailablePlan);
        if (active && previous.getPlan().getId().equals(selected.getId())) {
            throw conflict("You already have this subscription plan.");
        }
        if (!start.equals(choice.startDate()) || choice.monthlyPrice() == null
                || selected.getMonthlyPrice().compareTo(choice.monthlyPrice()) != 0) {
            throw conflict("The plan quote changed. Review the current price and dates before confirming.");
        }
        if (previous != null && previous.getStatus() != Status.EXPIRED) {
            previous.expire(start, now);
            subscriptions.flush();
        }
        return state(subscriptions.saveAndFlush(new UserSubscription(user, selected, start, now)));
    }

    @Transactional
    public Subscription.State cancel(int userId, Subscription.Cancellation input) {
        var user = lockUser(userId);
        Instant now = Instant.now();
        var current = latest(user, now);
        requireCurrent(current, input.currentId());
        if (current == null || current.getStatus() != Status.ACTIVE) {
            throw conflict("Only an active subscription can be canceled.");
        }
        String reason = input.reason() == null ? null : input.reason().strip();
        if (reason != null && reason.length() > 500) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use at most 500 characters for the cancellation reason.");
        }
        current.cancel(reason == null || reason.isEmpty() ? null : reason, now);
        return state(current);
    }

    private User lockUser(int userId) {
        return users.findLocked(userId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    private SubscriptionPlan availablePlan(String id) {
        availablePlanId(id);
        return plans.findByIdAndAvailableTrue(id).orElseThrow(SubscriptionService::unavailablePlan);
    }

    private static void availablePlanId(String id) {
        if (id == null || !id.matches("[a-z]{1,20}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a valid subscription plan.");
        }
    }

    private static ResponseStatusException unavailablePlan() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "This subscription plan is unavailable.");
    }

    private UserSubscription latest(User user, Instant now) {
        return subscriptions.findFirstByUserIdOrderByIdDesc(user.getId())
                .map(entry -> refresh(entry, now)).orElse(null);
    }

    private UserSubscription refresh(UserSubscription entry, Instant now) {
        if (entry.getStatus() != Status.EXPIRED) {
            LocalDate end = entry.getStatus() == Status.ACTIVE ? entry.getNextBillingDate() : entry.getEndDate();
            if (!today(now).isBefore(end)) entry.expire(end, now);
        }
        return entry;
    }

    private static void requireCurrent(UserSubscription current, Long expected) {
        Long actual = current == null ? null : current.getId();
        if (!Objects.equals(actual, expected)) {
            throw conflict("Your subscription changed. Review its current status and try again.");
        }
    }

    private static LocalDate today(Instant now) {
        return now.atOffset(ZoneOffset.UTC).toLocalDate();
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private static Subscription.Plan plan(SubscriptionPlan plan) {
        return new Subscription.Plan(plan.getId(), plan.getName(), plan.getDescription(),
                plan.getMonthlyPrice(), plan.getBenefits());
    }

    private static Subscription.Membership membership(UserSubscription entry) {
        var snapshot = new Subscription.Plan(entry.getPlan().getId(), entry.getPlanName(), entry.getPlanDescription(),
                entry.getMonthlyPrice(), entry.getPlanBenefits());
        return new Subscription.Membership(entry.getId(), snapshot, entry.getStatus().name(),
                entry.getMonthlyPrice(), entry.getStartDate(), entry.getNextBillingDate(), entry.getEndDate(),
                entry.getCanceledAt(), entry.getCancellationReason(), entry.getStatus() != Status.EXPIRED,
                entry.getCreatedAt(), entry.getUpdatedAt());
    }

    private static Subscription.State state(UserSubscription current) {
        return current == null ? new Subscription.State("NONE", null)
                : new Subscription.State(current.getStatus().name(), membership(current));
    }
}
