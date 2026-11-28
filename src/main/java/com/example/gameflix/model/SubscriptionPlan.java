package com.example.gameflix.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.List;

@Entity
@Table(name = "subscription_plans")
public class SubscriptionPlan {
    @Id
    @Column(length = 20)
    private String id;
    @Column(nullable = false, length = 60)
    private String name;
    @Column(nullable = false, length = 255)
    private String description;
    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal monthlyPrice;
    @Column(nullable = false, length = 1000)
    private String benefits;
    @Column(nullable = false)
    private boolean available;
    @Column(nullable = false)
    private int displayOrder;

    protected SubscriptionPlan() {}

    public void update(String name, String description, BigDecimal monthlyPrice, List<String> benefits, boolean available) {
        this.name = name;
        this.description = description;
        this.monthlyPrice = monthlyPrice;
        this.benefits = String.join("\n", benefits);
        this.available = available;
    }

    public boolean isAvailable() { return available; }
    public String getId() { return id; }
    public String getName() { return name; }
    public String getDescription() { return description; }
    public BigDecimal getMonthlyPrice() { return monthlyPrice; }
    public List<String> getBenefits() { return benefits.lines().toList(); }
    public int getDisplayOrder() { return displayOrder; }
}
