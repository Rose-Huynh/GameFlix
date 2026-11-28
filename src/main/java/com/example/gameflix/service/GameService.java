package com.example.gameflix.service;

import com.example.gameflix.model.Game;
import com.example.gameflix.repository.GameRepository;
import com.example.gameflix.service.FeatureService.Key;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
public class GameService {
    private final GameRepository games;
    private final FeatureService features;

    public GameService(GameRepository games, FeatureService features) {
        this.games = games;
        this.features = features;
    }

    public List<Game> list(String query, String genre, String sort) {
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

    public Optional<Game> details(int id) {
        features.require(Key.CATALOG);
        return games.findByIdAndAvailableTrue(id);
    }
}
