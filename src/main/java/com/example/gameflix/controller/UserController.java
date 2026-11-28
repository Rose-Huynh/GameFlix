package com.example.gameflix.controller;

import com.example.gameflix.dto.Account;
import com.example.gameflix.service.UserService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/users/me")
public class UserController {
    private final UserService users;

    public UserController(UserService users) { this.users = users; }

    @GetMapping
    public Account.Profile me(@AuthenticationPrincipal Jwt jwt) {
        return users.profile(currentUser(jwt));
    }

    @PutMapping
    public Account.Profile update(@AuthenticationPrincipal Jwt jwt, @RequestBody Account.ProfileInput input) {
        return users.update(currentUser(jwt), input);
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void password(@AuthenticationPrincipal Jwt jwt, @RequestBody Account.PasswordChange change) {
        users.changePassword(currentUser(jwt), change);
    }

    private int currentUser(Jwt jwt) {
        try {
            return Integer.parseInt(jwt.getSubject());
        } catch (NumberFormatException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }
}
