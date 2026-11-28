package com.example.gameflix.repository;

import com.example.gameflix.model.UserSubscription;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserSubscriptionRepository extends JpaRepository<UserSubscription, Long> {
    Optional<UserSubscription> findFirstByUserIdOrderByIdDesc(int userId);
    List<UserSubscription> findByUserIdOrderByIdDesc(int userId);
}
