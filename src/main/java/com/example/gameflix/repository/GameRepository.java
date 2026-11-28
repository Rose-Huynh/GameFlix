package com.example.gameflix.repository;

import com.example.gameflix.model.Game;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Sort;
import java.util.List;
import java.util.Optional;

public interface GameRepository extends JpaRepository<Game, Integer> {
    List<Game> findByAvailableTrue(Sort sort);
    @Query(value = """
            select g.* from games g
            left join (select game_id, count(*) as saves from favorites group by game_id) f on f.game_id = g.id
            where g.available = true
            order by coalesce(f.saves, 0) desc, g.id desc
            """, nativeQuery = true)
    List<Game> findAvailableOrderByFavoriteCount();

    Optional<Game> findByIdAndAvailableTrue(int id);
    boolean existsByIdAndAvailableTrue(int id);
}
