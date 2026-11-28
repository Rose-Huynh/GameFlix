package com.example.gameflix.service;

import com.example.gameflix.dto.Admin;
import com.example.gameflix.dto.Subscription;
import com.example.gameflix.model.Game;
import com.example.gameflix.model.User;
import com.example.gameflix.repository.*;
import java.math.BigDecimal;
import java.net.URI;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class AdminService {
    private static final Set<String> ROLES = Set.of("USER", "SUPPORT", "ADMIN");
    private static final Set<String> PLATFORMS = Set.of("PC", "PlayStation 4", "PlayStation 5",
            "Xbox One", "Xbox Series X/S", "Nintendo Switch", "macOS");
    private static final String EFFECTIVE_STATUS = """
            case when s.status = 'ACTIVE' and s.next_billing_date <= utc_date() then 'EXPIRED'
                 when s.status = 'CANCELED' and s.end_date <= utc_date() then 'EXPIRED' else s.status end
            """;
    private static final String USER_LIST = """
            select u.id, u.first_name as firstName, u.last_name as lastName, u.username,
                   u.email, u.account_role as role, u.suspended, u.created_at as createdAt,
                   coalesce((select %s from user_subscriptions s where s.user_id = u.id
                     order by s.id desc limit 1), 'NONE') as subscriptionStatus
            from users u order by u.id desc
            """.formatted(EFFECTIVE_STATUS);
    private static final String AUDIT = """
            select id, admin_id as adminId, action, entity_type as entityType,
                   entity_id as entityId, details, created_at as createdAt from admin_activity
            """;

    private final JdbcTemplate jdbc;
    private final GameRepository games;
    private final UserRepository users;
    private final FavoriteRepository favorites;
    private final SubscriptionPlanRepository plans;
    private final SubscriptionService subscriptions;
    private final FeatureService features;

    public AdminService(JdbcTemplate jdbc, GameRepository games, UserRepository users, FavoriteRepository favorites,
                        SubscriptionPlanRepository plans, SubscriptionService subscriptions, FeatureService features) {
        this.jdbc = jdbc;
        this.games = games;
        this.users = users;
        this.favorites = favorites;
        this.plans = plans;
        this.subscriptions = subscriptions;
        this.features = features;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard() {
        var totals = new LinkedHashMap<String, Long>();
        totals.put("Total registered users", count("select count(*) from users"));
        totals.put("Active user accounts", count("select count(*) from users where suspended = false"));
        totals.put("Total games in catalog", count("select count(*) from games"));
        totals.put("Active subscriptions", count("select count(*) from user_subscriptions where status='ACTIVE' and next_billing_date > utc_date()"));
        totals.put("Canceled subscriptions", count("select count(*) from user_subscriptions where status='CANCELED' and end_date > utc_date()"));
        totals.put("Open support tickets", count("select count(*) from support_tickets where status in ('OPEN','IN_PROGRESS','AWAITING_CUSTOMER')"));
        return Map.of("totals", totals,
                "distribution", jdbc.queryForList("""
                        select p.name, count(s.id) as total from subscription_plans p left join user_subscriptions s
                          on s.plan_id = p.id and s.status='ACTIVE' and s.next_billing_date > utc_date()
                        group by p.id, p.name, p.display_order order by p.display_order
                        """),
                "users", jdbc.queryForList("""
                        select id, first_name as firstName, last_name as lastName, username, created_at as createdAt
                        from users where created_at is not null order by created_at desc, id desc limit 5
                        """),
                "games", jdbc.queryForList("select id, title, genre, added_at as addedAt from games order by added_at desc, id desc limit 5"),
                "activity", jdbc.queryForList(AUDIT + " order by id desc limit 5"),
                "tickets", jdbc.queryForList("""
                        select id, concat('GF-',id+1000) as number, subject, status, created_at as createdAt
                        from support_tickets order by created_at desc, id desc limit 5
                        """));
    }

    @Transactional(readOnly = true)
    public List<Game> games() { return games.findAll(Sort.by(Sort.Order.desc("id"))); }

    public Game saveGame(int actor, Integer id, Admin.GameInput data) {
        String title = required(data.title(), "Title", 255);
        String description = required(data.description(), "Description", 4000);
        String genre = required(data.genre(), "Genre", 32);
        if (data.platforms() == null || data.platforms().isEmpty() || data.platforms().stream().anyMatch(java.util.Objects::isNull)
                || !PLATFORMS.containsAll(data.platforms())) throw bad("Select at least one supported platform.");
        if (data.available() == null) throw bad("Choose an availability status.");
        var game = id == null ? new Game() : game(id);
        boolean before = game.isAvailable();
        game.update(title, description, genre, data.platforms(), url(data.coverUrl()), url(data.bannerUrl()),
                data.releaseDate(), data.available());
        games.saveAndFlush(game);
        log(actor, id == null ? "GAME_CREATED" : "GAME_UPDATED", "GAME", game.getId(), "Catalog fields saved.");
        if (id != null && before != data.available()) gameAvailabilityLog(actor, game);
        return game;
    }

    public Game availability(int actor, int id, Admin.Availability input) {
        if (input.available() == null) throw bad("Choose an availability status.");
        var game = game(id);
        if (game.isAvailable() != input.available()) {
            game.setAvailable(input.available());
            gameAvailabilityLog(actor, game);
        }
        return game;
    }

    private void gameAvailabilityLog(int actor, Game game) {
        log(actor, game.isAvailable() ? "GAME_RESTORED" : "GAME_ARCHIVED", "GAME", game.getId(),
                game.isAvailable() ? "Game restored to the public catalog." : "Game archived with relationships preserved.");
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> users() { return jdbc.queryForList(USER_LIST); }

    public Map<String, Object> userDetails(int id) {
        var user = user(id);
        return Map.of("user", account(user), "favorites", favorites.countByUserId(id),
                "subscription", subscriptions.current(id), "history", subscriptions.history(id),
                "tickets", jdbc.queryForList("""
                        select id, concat('GF-',id+1000) as number, subject, status, updated_at as updatedAt
                        from support_tickets where customer_id = ? order by updated_at desc, id desc
                        """, id),
                "activity", jdbc.queryForList(AUDIT + """
                        where (entity_type = 'USER' and entity_id = ?)
                           or (entity_type = 'SUBSCRIPTION' and entity_id in
                               (select cast(id as char) from user_subscriptions where user_id = ?))
                        order by id desc
                        """, String.valueOf(id), id));
    }

    public Admin.AdminUser identity(int actor, int id, Admin.Identity input) {
        String first = required(input.firstName(), "First name", 80);
        String last = required(input.lastName(), "Last name", 80);
        String username = required(input.username(), "Username", 30).toLowerCase(java.util.Locale.ROOT);
        if (!username.matches("[a-z0-9_]{3,30}")) throw bad("Use 3–30 letters, numbers, or underscores for the username.");
        if (!AccountValidation.validEmail(input.email())) throw bad("Enter a valid email address.");
        var user = users.findLocked(id).orElseThrow(() -> missing("Account"));
        user.updateIdentity(first, last, username, AccountValidation.normalizeEmail(input.email()));
        try {
            users.flush();
        } catch (DataIntegrityViolationException conflict) {
            throw conflict("The email address or username is already in use.");
        }
        log(actor, "USER_UPDATED", "USER", id, "Editable account identity fields saved.");
        return account(user);
    }

    public Admin.AdminUser access(int actor, int id, Admin.Access input) {
        if (input.role() == null || !ROLES.contains(input.role()) || input.suspended() == null) throw bad("Choose a valid role and account status.");
        if (actor == id) throw conflict("You cannot change your own administrative access.");
        var admins = users.lockActiveAdmins();
        if (admins.stream().noneMatch(admin -> admin.getId() == actor)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Active administrator access is required.");
        }
        var user = users.findLocked(id).orElseThrow(() -> missing("Account"));
        if (user.isAdmin() && !user.isSuspended() && admins.size() <= 1 && (!"ADMIN".equals(input.role()) || input.suspended())) {
            throw conflict("Keep at least one active administrator.");
        }
        if (!user.getAccountRole().equals(input.role())) {
            log(actor, "USER_ROLE_CHANGED", "USER", id, user.getAccountRole() + " to " + input.role() + ".");
        }
        if (user.isSuspended() != input.suspended()) {
            log(actor, input.suspended() ? "USER_SUSPENDED" : "USER_REACTIVATED", "USER", id,
                    input.suspended() ? "Access suspended and existing sessions revoked." : "Account reactivated.");
        }
        user.updateAccess(input.role(), input.suspended());
        return account(user);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> subscriptions() {
        return jdbc.queryForList("""
                select s.id, s.user_id as userId, u.first_name as firstName, u.last_name as lastName,
                       u.username, u.email, s.plan_id as planId, coalesce(s.plan_name, p.name) as planName,
                       s.monthly_price as monthlyPrice, %s as status, s.start_date as startDate,
                       s.next_billing_date as nextBillingDate, s.end_date as endDate, s.canceled_at as canceledAt
                from user_subscriptions s join users u on u.id = s.user_id
                join subscription_plans p on p.id = s.plan_id order by s.id desc
                """.formatted(EFFECTIVE_STATUS));
    }

    public Map<String, Object> subscriptionDetails(int id) {
        var user = user(id);
        return Map.of("id", id, "name", user.displayName("Account " + id), "email", user.getEmail(),
                "suspended", user.isSuspended(), "current", subscriptions.current(id), "history", subscriptions.history(id));
    }

    public Subscription.State select(int actor, int userId, Subscription.Selection input, boolean change) {
        var customer = users.findLocked(userId).orElseThrow(() -> missing("Account"));
        if (customer.isSuspended()) throw conflict("Reactivate the account before starting or changing its subscription.");
        var result = subscriptions.select(userId, input, change);
        log(actor, change ? "SUBSCRIPTION_CHANGED" : "SUBSCRIPTION_ACTIVATED", "SUBSCRIPTION",
                result.subscription().id(), "User " + userId + " selected plan " + result.subscription().plan().id() + ".");
        return result;
    }

    public Subscription.State cancel(int actor, int userId, Subscription.Cancellation input) {
        user(userId);
        var result = subscriptions.cancel(userId, input);
        log(actor, "SUBSCRIPTION_CANCELED", "SUBSCRIPTION", result.subscription().id(), "Canceled subscription for user " + userId + ".");
        return result;
    }

    @Transactional(readOnly = true)
    public List<Admin.Plan> plans() {
        return plans.findAllByOrderByDisplayOrder().stream().map(p -> new Admin.Plan(p.getId(), p.getName(),
                p.getDescription(), p.getMonthlyPrice(), p.getBenefits(), p.isAvailable())).toList();
    }

    public List<Admin.Plan> updatePlan(int actor, String id, Admin.PlanInput input) {
        String name = required(input.name(), "Name", 60);
        String description = required(input.description(), "Description", 255);
        if (input.monthlyPrice() == null || input.monthlyPrice().scale() > 2
                || input.monthlyPrice().signum() < 0 || input.monthlyPrice().compareTo(new BigDecimal("999999.99")) > 0) {
            throw bad("Enter a monthly price between 0 and 999999.99 with up to two decimal places.");
        }
        if (input.available() == null || input.benefits() == null || input.benefits().isEmpty() || input.benefits().size() > 20) {
            throw bad("Enter at least one benefit and choose a plan availability status.");
        }
        var benefits = input.benefits().stream().map(line -> required(line, "Benefit", 255)).toList();
        if (String.join("\\n", benefits).length() > 1000 || benefits.stream().anyMatch(line -> line.lines().count() != 1)) {
            throw bad("Enter one benefit per line, up to 1000 characters total.");
        }
        var plan = plans.findLocked(id).orElseThrow(() -> missing("Plan"));
        jdbc.update("""
                update user_subscriptions set plan_name = ?, plan_description = ?, plan_benefits = ?
                where plan_id = ? and plan_name is null
                """, plan.getName(), plan.getDescription(), String.join("\\n", plan.getBenefits()), id);
        plan.update(name, description, input.monthlyPrice(), benefits, input.available());
        plans.flush();
        log(actor, "PLAN_UPDATED", "PLAN", id, "Plan details, price, or availability saved. Historical agreements retained.");
        return plans();
    }

    public List<FeatureService.Setting> updateFeatures(int actor, Admin.Flags input) {
        if (input.features() == null || input.features().isEmpty() || input.features().containsValue(null)) {
            throw bad("Choose at least one valid feature setting.");
        }
        for (var key : FeatureService.Key.values()) {
            Boolean enabled = input.features().get(key);
            if (enabled != null && features.update(key, enabled, actor) == 1) {
                log(actor, "FEATURE_CHANGED", "FEATURE", key.name(), enabled ? "Feature enabled." : "Feature disabled.");
            }
        }
        return features.settings();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> activity() { return jdbc.queryForList(AUDIT + " order by id desc"); }

    private void log(int actor, String action, String type, Object id, String details) {
        jdbc.update("""
                insert into admin_activity (admin_id, action, entity_type, entity_id, details, created_at)
                values (?, ?, ?, ?, ?, ?)
                """, actor, action, type, String.valueOf(id), details, Timestamp.from(Instant.now()));
    }

    private long count(String query) { return jdbc.queryForObject(query, Long.class); }
    private Game game(int id) { return games.findById(id).orElseThrow(() -> missing("Game")); }
    private User user(int id) { return users.findById(id).orElseThrow(() -> missing("Account")); }

    private static Admin.AdminUser account(User user) {
        return new Admin.AdminUser(user.getId(), user.getFirstName(), user.getLastName(), user.getUsername(),
                user.getEmail(), user.getAccountRole(), user.isSuspended(), user.getCreatedAt(), user.getAvatar());
    }

    private static String required(String text, String field, int max) {
        if (text == null || text.isBlank() || text.strip().length() > max) throw bad(field + " is required and can contain up to " + max + " characters.");
        return text.strip();
    }

    private static String url(String text) {
        if (text == null || text.isBlank()) return null;
        String value = text.strip();
        if (value.length() <= 2048) {
            try {
                var uri = URI.create(value);
                if ((value.startsWith("/") && !value.startsWith("//") && !uri.isAbsolute()) ||
                        (("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                                && uri.getHost() != null && uri.getUserInfo() == null)) return value;
            } catch (IllegalArgumentException ignored) { }
        }
        throw bad("Image URLs must be HTTP(S) URLs or same-origin paths.");
    }

    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }
    private static ResponseStatusException missing(String type) { return new ResponseStatusException(HttpStatus.NOT_FOUND, type + " not found."); }
}
