package com.example.gameflix.repository;

import com.example.gameflix.model.SupportTicket;
import com.example.gameflix.model.SupportTicket.Status;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {
    @EntityGraph(attributePaths = {"customer", "assigned"})
    List<SupportTicket> findByCustomerIdOrderByUpdatedAtDescIdDesc(int customerId);
    @EntityGraph(attributePaths = {"customer", "assigned"})
    List<SupportTicket> findAllByOrderByUpdatedAtDescIdDesc();
    Optional<SupportTicket> findByIdAndCustomerId(long id, int customerId);
    long countByCustomerIdAndStatusIn(int customerId, Collection<Status> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from SupportTicket t where t.id = :id")
    Optional<SupportTicket> findLocked(@Param("id") long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from SupportTicket t where t.id = :id and t.customer.id = :customer")
    Optional<SupportTicket> findCustomerLocked(@Param("id") long id, @Param("customer") int customer);
}
