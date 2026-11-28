package com.example.gameflix.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "feature_settings")
public class FeatureSetting {
    @Id @Column(name = "feature_key", length = 32)
    private String key;
    @Column(nullable = false)
    private boolean enabled;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by", foreignKey = @ForeignKey(name = "fk_feature_admin"))
    private User updatedBy;
    @Column(nullable = false)
    private Instant updatedAt;

    protected FeatureSetting() {}
}
