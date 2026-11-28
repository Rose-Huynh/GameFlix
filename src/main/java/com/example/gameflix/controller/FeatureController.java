package com.example.gameflix.controller;

import com.example.gameflix.service.FeatureService;
import com.example.gameflix.service.FeatureService.Key;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
public class FeatureController {
    private final FeatureService features;

    public FeatureController(FeatureService features) { this.features = features; }

    @GetMapping("/api/features")
    public Map<Key, Boolean> flags() { return features.publicFlags(); }
}
