package com.helpdesk.repository;

import com.helpdesk.entity.ChatbotConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ChatbotConfigRepository extends JpaRepository<ChatbotConfig, Long> {
}
