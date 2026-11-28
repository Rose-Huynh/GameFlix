package com.example.gameflix.controller;

import com.example.gameflix.model.Game;
import com.example.gameflix.repository.GameRepository;
import com.example.gameflix.service.FeatureService;
import com.example.gameflix.service.FeatureService.Key;
import java.util.Arrays;
import java.util.Locale;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/games")
public class GameController {
    private final GameRepository games;

    private final FeatureService features;

    public GameController(GameRepository games, FeatureService features) {
        this.games = games;
        this.features = features;
    }

    @GetMapping
    public List<Game> list(@RequestParam(name = "q", required = false) String query,
                           @RequestParam(name = "genre", required = false) String genre,
                           @RequestParam(name = "sort", required = false) String sort) {
        features.require(Key.CATALOG);
        if (query != null || genre != null) features.require(Key.GAME_SEARCH);
        var catalog = "popular".equals(sort) ? games.findAvailableOrderByFavoriteCount()
                : games.findByAvailableTrue(Sort.by(Sort.Order.desc("popularity"), Sort.Order.desc("id")));
        if (query == null && genre == null) return catalog;
        String title = query == null ? "" : query.strip().toLowerCase(Locale.ROOT);
        return catalog.stream().filter(game -> game.getTitle().toLowerCase(Locale.ROOT).contains(title))
                .filter(game -> genre == null || genre.isBlank() ||
                        Arrays.stream(game.getGenre().split(",")).anyMatch(value -> value.strip().equalsIgnoreCase(genre.strip())))
                .toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Game> details(@PathVariable("id") int id) {
        features.require(Key.CATALOG);
        return ResponseEntity.of(games.findByIdAndAvailableTrue(id));
    }
}
