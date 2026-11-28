package com.example.gameflix.repository;

import com.example.gameflix.model.Favorite;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface FavoriteRepository extends JpaRepository<Favorite, Integer> {
    @Query("select f.game.id from Favorite f where f.user.id = :userId order by f.id desc")
    List<Integer> findGameIds(@Param("userId") int userId);

    long countByUserId(int userId);

    @Modifying
    @Transactional
    @Query(value = """
            insert into favorites (user_id, game_id) values (:userId, :gameId)
            on duplicate key update id = id
            """, nativeQuery = true)
    void add(@Param("userId") int userId, @Param("gameId") int gameId);

    @Modifying
    @Transactional
    @Query("delete from Favorite f where f.user.id = :userId and f.game.id = :gameId")
    void remove(@Param("userId") int userId, @Param("gameId") int gameId);
}
