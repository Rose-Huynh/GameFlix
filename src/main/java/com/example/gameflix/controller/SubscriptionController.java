package com.example.gameflix.controller;

import com.example.gameflix.dto.Subscription;
import com.example.gameflix.service.SubscriptionService;
import com.example.gameflix.service.FeatureService;
import com.example.gameflix.service.FeatureService.Key;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/subscriptions")
public class SubscriptionController {
    private final SubscriptionService service;

    private final FeatureService features;

    public SubscriptionController(SubscriptionService service, FeatureService features) {
        this.features = features; this.service = service; }

    @GetMapping("/plans")
    public List<Subscription.Plan> plans() { return service.plans(); }

    @GetMapping("/plans/{id}/quote")
    public Subscription.Quote quote(@PathVariable("id") String id) { return service.quote(id); }

    @GetMapping("/me")
    public Subscription.State current(@AuthenticationPrincipal Jwt jwt) {
        return service.current(userId(jwt));
    }

    @GetMapping("/me/history")
    public List<Subscription.Membership> history(@AuthenticationPrincipal Jwt jwt) {
        return service.history(userId(jwt));
    }

    @PostMapping("/me")
    @ResponseStatus(HttpStatus.CREATED)
    public Subscription.State activate(@AuthenticationPrincipal Jwt jwt, @RequestBody Subscription.Selection choice) {
        features.require(Key.SUBSCRIPTION_ACTIVATE);
        return service.select(userId(jwt), choice, false);
    }

    @PutMapping("/me")
    public Subscription.State change(@AuthenticationPrincipal Jwt jwt, @RequestBody Subscription.Selection choice) {
        features.require(Key.SUBSCRIPTION_CHANGE);
        return service.select(userId(jwt), choice, true);
    }

    @PostMapping("/me/cancel")
    public Subscription.State cancel(@AuthenticationPrincipal Jwt jwt, @RequestBody Subscription.Cancellation input) {
        return service.cancel(userId(jwt), input);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Subscription.Error> error(ResponseStatusException failure) {
        return ResponseEntity.status(failure.getStatusCode()).body(new Subscription.Error(failure.getReason()));
    }

    private static int userId(Jwt jwt) {
        try {
            return Integer.parseInt(jwt.getSubject());
        } catch (NumberFormatException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }
}
