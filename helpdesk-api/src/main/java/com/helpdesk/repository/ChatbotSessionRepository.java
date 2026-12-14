package com.helpdesk.repository;

import com.helpdesk.entity.ChatbotSession;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChatbotSessionRepository extends JpaRepository<ChatbotSession, Long> {

    @Query("SELECT s FROM ChatbotSession s JOIN FETCH s.user ORDER BY s.startedAt DESC")
    List<ChatbotSession> findRecentSessionsWithUser(Pageable pageable);

    Optional<ChatbotSession> findByIdAndUserId(Long id, Long userId);
}
