package com.example.gameflix.repository;

import com.example.gameflix.model.TicketEvent;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TicketEventRepository extends JpaRepository<TicketEvent, Long> {
    @EntityGraph(attributePaths = "sender")
    List<TicketEvent> findByTicketIdOrderByIdAsc(long id);
}
