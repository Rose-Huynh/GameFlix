package com.example.gameflix.service;

import com.example.gameflix.model.Game;
import com.example.gameflix.repository.GameRepository;
import com.example.gameflix.service.FeatureService.Key;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@SpringBootTest(classes = GameService.class, webEnvironment = SpringBootTest.WebEnvironment.NONE)
class GameServiceTest {
    @Autowired
    private GameService gameService;

    @MockitoBean
    private GameRepository games;

    @MockitoBean
    private FeatureService features;

    @Test
    void listReturnsAvailableGames() {
        Game farm = game("Meadow Farm", "Simulation");
        Game quest = game("Mountain Quest", "Adventure, RPG");
        when(games.findByAvailableTrue(Sort.by(Sort.Order.desc("popularity"), Sort.Order.desc("id"))))
                .thenReturn(List.of(farm, quest));

        List<Game> result = gameService.list(null, null, null);

        assertFalse(result.isEmpty());
        assertEquals(List.of(farm, quest), result);
        verify(features).require(Key.CATALOG);
    }

    @Test
    void listMatchesTitleAndMultiGenreCaseInsensitively() {
        Game quest = game("Mountain Quest", "Adventure, RPG");
        when(games.findByAvailableTrue(any(Sort.class)))
                .thenReturn(List.of(quest, game("Forest Quest", "Adventure"), game("Space Journey", "RPG")));

        assertEquals(List.of(quest), gameService.list("  QUEST ", " rpg ", null));
        verify(features).require(Key.GAME_SEARCH);
    }

    @Test
    void listReturnsEmptyWhenNoGameMatches() {
        when(games.findByAvailableTrue(any(Sort.class)))
                .thenReturn(List.of(game("Meadow Farm", "Simulation")));

        assertEquals(List.of(), gameService.list("unmatched title", null, null));
    }

    private Game game(String title, String genre) {
        Game game = new Game();
        game.update(title, "Catalog test fixture", genre, Set.of("PC"), null, null, null, true);
        return game;
    }
}
