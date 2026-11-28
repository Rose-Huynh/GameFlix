package com.example.gameflix.controller;

import com.example.gameflix.dto.Account;
import com.example.gameflix.service.TokenService;
import com.example.gameflix.service.FeatureService;
import com.example.gameflix.service.FeatureService.Key;
import com.example.gameflix.service.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/*
Description: Provides the registration and login REST endpoints.
Delegates credential checks to UserService and returns
a signed JWT after a successful login.

Author: Rose
Date: October 18, 2026
*/

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserService users;

    private final TokenService tokens;
    private final FeatureService features;

    public AuthController(UserService users, TokenService tokens, FeatureService features) {
        this.users = users;
        this.tokens = tokens;
        this.features = features;
    }

    // Define the JSON request fields and message response.
    public record Credentials(String email, String password) {}
    public record Message(String message) {}

    @PostMapping("/register")
    public ResponseEntity<Message> register(@RequestBody Account.Registration registration) {
        features.require(Key.REGISTRATION);
        users.register(registration);
        return ResponseEntity.status(201).body(new Message("User registered successfully"));
    }

    // Return a signed token on success or the same generic error for bad credentials.
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Credentials credentials) {
        var user = users.login(credentials.email(), credentials.password());
        if (user.isEmpty()) {
            return ResponseEntity.status(401).body(new Message("Invalid email or password"));
        }
        return ResponseEntity.ok(tokens.issue(user.get().getId(), user.get().getAuthVersion()));
    }
}
