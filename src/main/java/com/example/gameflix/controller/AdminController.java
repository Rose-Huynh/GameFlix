package com.example.gameflix.controller;

import com.example.gameflix.dto.Admin;
import com.example.gameflix.dto.Subscription;
import com.example.gameflix.model.Game;
import com.example.gameflix.service.AdminService;
import com.example.gameflix.service.FeatureService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AdminService admin;
    private final FeatureService features;

    public AdminController(AdminService admin, FeatureService features) {
        this.admin = admin;
        this.features = features;
    }

    @GetMapping("/dashboard")
    public Map<String, Object> dashboard() { return admin.dashboard(); }

    @GetMapping("/games")
    public List<Game> games() { return admin.games(); }

    @PostMapping("/games")
    @ResponseStatus(HttpStatus.CREATED)
    public Game createGame(@AuthenticationPrincipal Jwt jwt, @RequestBody Admin.GameInput request) {
        return admin.saveGame(id(jwt), null, request);
    }

    @PutMapping("/games/{id}")
    public Game updateGame(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id, @RequestBody Admin.GameInput request) {
        return admin.saveGame(id(jwt), id, request);
    }

    @PutMapping("/games/{id}/availability")
    public Game availability(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id, @RequestBody Admin.Availability input) {
        return admin.availability(id(jwt), id, input);
    }

    @GetMapping("/users")
    public List<Map<String, Object>> users() { return admin.users(); }

    @GetMapping("/users/{id}")
    public Map<String, Object> user(@PathVariable("id") int id) { return admin.userDetails(id); }

    @PutMapping("/users/{id}")
    public Admin.AdminUser identity(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id, @RequestBody Admin.Identity input) {
        return admin.identity(id(jwt), id, input);
    }

    @PutMapping("/users/{id}/access")
    public Admin.AdminUser access(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id, @RequestBody Admin.Access input) {
        return admin.access(id(jwt), id, input);
    }

    @GetMapping("/subscriptions")
    public List<Map<String, Object>> subscriptions() { return admin.subscriptions(); }

    @GetMapping("/subscriptions/users/{id}")
    public Map<String, Object> customerSubscriptions(@PathVariable("id") int id) { return admin.subscriptionDetails(id); }

    @PostMapping("/subscriptions/users/{id}")
    @ResponseStatus(HttpStatus.CREATED)
    public Subscription.State activate(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id,
                                       @RequestBody Subscription.Selection input) {
        return admin.select(id(jwt), id, input, false);
    }

    @PutMapping("/subscriptions/users/{id}")
    public Subscription.State change(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id,
                                     @RequestBody Subscription.Selection input) {
        return admin.select(id(jwt), id, input, true);
    }

    @PostMapping("/subscriptions/users/{id}/cancel")
    public Subscription.State cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") int id,
                                     @RequestBody Subscription.Cancellation input) {
        return admin.cancel(id(jwt), id, input);
    }

    @GetMapping("/subscription-plans")
    public List<Admin.Plan> plans() { return admin.plans(); }

    @PutMapping("/subscription-plans/{id}")
    public List<Admin.Plan> updatePlan(@AuthenticationPrincipal Jwt jwt, @PathVariable("id") String id,
                                      @RequestBody Admin.PlanInput input) {
        return admin.updatePlan(id(jwt), id, input);
    }

    @GetMapping("/features")
    public List<FeatureService.Setting> features() { return features.settings(); }

    @PutMapping("/features")
    public List<FeatureService.Setting> updateFeatures(@AuthenticationPrincipal Jwt jwt, @RequestBody Admin.Flags input) {
        return admin.updateFeatures(id(jwt), input);
    }

    @GetMapping("/activity-logs")
    public List<Map<String, Object>> activity() { return admin.activity(); }

    private static int id(Jwt jwt) { return Integer.parseInt(jwt.getSubject()); }
}
