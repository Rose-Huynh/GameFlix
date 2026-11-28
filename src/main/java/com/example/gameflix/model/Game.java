package com.example.gameflix.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "games")
public class Game {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private int id;
    @Column(nullable = false)
    private String title;
    @Column(nullable = false, length = 32)
    private String genre;
    @Column(nullable = false, length = 4000)
    private String description;
    @Column(length = 2048)
    private String coverUrl;
    @Column(length = 2048)
    private String bannerUrl;
    @Column(nullable = false)
    private Instant addedAt;
    @Column(nullable = false)
    private int popularity;
    @Column(nullable = false)
    private boolean featured;
    @Column(nullable = false, columnDefinition = "BOOLEAN DEFAULT TRUE")
    private boolean available = true;
    private LocalDate releaseDate;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "game_platforms", joinColumns = @JoinColumn(name = "game_id"),
            foreignKey = @ForeignKey(name = "fk_game_platforms_game"),
            uniqueConstraints = @UniqueConstraint(name = "uk_game_platforms", columnNames = {"game_id", "platform"}))
    @Column(name = "platform", nullable = false, length = 40)
    @OrderBy
    private Set<String> platforms = new LinkedHashSet<>();

    public Game() { addedAt = Instant.now(); }

    public void update(String title, String description, String genre, Set<String> platforms,
                       String coverUrl, String bannerUrl, LocalDate releaseDate, boolean available) {
        this.title = title;
        this.description = description;
        this.genre = genre;
        this.platforms.clear();
        this.platforms.addAll(platforms);
        this.coverUrl = coverUrl;
        this.bannerUrl = bannerUrl;
        this.releaseDate = releaseDate;
        this.available = available;
    }

    public void setAvailable(boolean available) { this.available = available; }
    public boolean isAvailable() { return available; }
    public LocalDate getReleaseDate() { return releaseDate; }

    public int getId() { return id; }
    public String getTitle() { return title; }
    public String getGenre() { return genre; }
    public String getDescription() { return description; }
    public String getCoverUrl() { return coverUrl; }
    public String getBannerUrl() { return bannerUrl; }
    public Instant getAddedAt() { return addedAt; }
    public int getPopularity() { return popularity; }
    public Set<String> getPlatforms() { return platforms; }
    public boolean isFeatured() { return featured; }
}
