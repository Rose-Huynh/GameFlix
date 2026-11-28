package com.example.gameflix.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "admin_activity", indexes = @Index(name = "idx_activity_entity", columnList = "entity_type,entity_id,id"))
public class AdminActivity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "admin_id", foreignKey = @ForeignKey(name = "fk_activity_admin"))
    private User admin;
    @Column(nullable = false, length = 40)
    private String action;
    @Column(nullable = false, length = 30)
    private String entityType;
    @Column(nullable = false, length = 40)
    private String entityId;
    @Column(nullable = false, length = 255)
    private String details;
    @Column(nullable = false)
    private Instant createdAt;

    protected AdminActivity() {}
}
