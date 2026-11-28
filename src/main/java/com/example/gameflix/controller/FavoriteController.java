package com.example.gameflix.controller;

import com.example.gameflix.repository.FavoriteRepository;
import com.example.gameflix.repository.GameRepository;
import com.example.gameflix.repository.UserRepository;
import com.example.gameflix.service.FeatureService;
import com.example.gameflix.service.FeatureService.Key;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/users/me/favorites")
public class FavoriteController {
    private final FavoriteRepository favorites;
    private final GameRepository games;
    private final UserRepository users;

    private final FeatureService features;

    public FavoriteController(FavoriteRepository favorites, GameRepository games, UserRepository users, FeatureService features) {
        this.features = features;
        this.favorites = favorites;
        this.games = games;
        this.users = users;
    }

    @GetMapping
    public List<Integer> list(@AuthenticationPrincipal Jwt jwt) {
        return favorites.findGameIds(currentUser(jwt));
    }

    @PutMapping("/{gameId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void add(@AuthenticationPrincipal Jwt jwt, @PathVariable("gameId") int gameId) {
        int userId = currentUser(jwt);
        if (!games.existsByIdAndAvailableTrue(gameId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        favorites.add(userId, gameId);
    }

    @DeleteMapping("/{gameId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal Jwt jwt, @PathVariable("gameId") int gameId) {
        favorites.remove(currentUser(jwt), gameId);
    }

    private int currentUser(Jwt jwt) {
        features.require(Key.FAVORITES);
        int userId;
        try {
            userId = Integer.parseInt(jwt.getSubject());
        } catch (NumberFormatException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        if (!users.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        return userId;
    }
}
