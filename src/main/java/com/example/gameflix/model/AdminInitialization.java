package com.example.gameflix.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "admin_initialization")
public class AdminInitialization {
    @Id
    private int id;
    @Column(name = "completed_at")
    private Instant completedAt;

    protected AdminInitialization() {}
}
