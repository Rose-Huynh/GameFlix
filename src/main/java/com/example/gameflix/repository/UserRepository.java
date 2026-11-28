package com.example.gameflix.repository;

import com.example.gameflix.model.User;
import java.util.Optional;
import java.util.List;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

/*
Description: Provides database access for User entities through Spring Data JPA.
Supports saving users, finding users by ID,
and looking up users by email.

Author: Rose
Date: October 19, 2026
*/

// Inherit standard save, delete, and ID lookup operations from Spring Data JPA.
public interface UserRepository extends JpaRepository<User, Integer> {
    // Spring generates the email lookup; Optional is empty if no user matches.
    Optional<User> findByEmail(String email);
    boolean existsByEmailOrUsername(String email, String username);
    boolean existsByAccountRole(String accountRole);

    interface AccountAccess {
        String getAccountRole();
        boolean isSuspended();
        long getAuthVersion();
    }

    Optional<AccountAccess> findAccessById(int id);
    List<User> findByAccountRoleInAndSuspendedFalseOrderById(List<String> roles);
    Optional<User> findByIdAndAccountRoleInAndSuspendedFalse(int id, List<String> roles);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.accountRole = 'ADMIN' and u.suspended = false order by u.id")
    List<User> lockActiveAdmins();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findLocked(@Param("id") int id);
}
