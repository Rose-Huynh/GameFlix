package com.example.gameflix.repository;

import com.example.gameflix.model.SubscriptionPlan;
import java.util.List;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlan, String> {
    List<SubscriptionPlan> findByAvailableTrueOrderByDisplayOrder();
    List<SubscriptionPlan> findAllByOrderByDisplayOrder();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from SubscriptionPlan p where p.id = :id")
    Optional<SubscriptionPlan> findLocked(@Param("id") String id);
    Optional<SubscriptionPlan> findByIdAndAvailableTrue(String id);
}
