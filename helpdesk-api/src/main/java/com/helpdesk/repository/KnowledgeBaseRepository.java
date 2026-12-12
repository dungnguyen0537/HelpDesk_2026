package com.helpdesk.repository;

import com.helpdesk.entity.KnowledgeBase;
import com.helpdesk.enums.KnowledgeBaseStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface KnowledgeBaseRepository extends JpaRepository<KnowledgeBase, Long> {

    List<KnowledgeBase> findByStatusOrderByUsefulCountDescViewCountDesc(KnowledgeBaseStatus status);

    Optional<KnowledgeBase> findBySlug(String slug);

    boolean existsBySlug(String slug);
}
