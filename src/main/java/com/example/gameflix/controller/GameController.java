package com.example.gameflix.controller;

import com.example.gameflix.model.Game;
import com.example.gameflix.service.GameService;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/games")
public class GameController {
    private final GameService games;

    public GameController(GameService games) {
        this.games = games;
    }

    @GetMapping
    public List<Game> list(@RequestParam(name = "q", required = false) String query,
                           @RequestParam(name = "genre", required = false) String genre,
                           @RequestParam(name = "sort", required = false) String sort) {
        return games.list(query, genre, sort);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Game> details(@PathVariable("id") int id) {
        return ResponseEntity.of(games.details(id));
    }
}
