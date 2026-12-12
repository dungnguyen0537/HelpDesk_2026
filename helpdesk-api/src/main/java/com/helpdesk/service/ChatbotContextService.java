package com.helpdesk.service;

import com.helpdesk.dto.chatbot.ChatbotContextResponse;
import com.helpdesk.dto.chatbot.KnowledgeArticleDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleUpsertRequest;

import java.util.List;

public interface ChatbotContextService {

    ChatbotContextResponse getLiveContext(String currentUsername, String query);

    List<KnowledgeArticleDto> getPublishedArticles(String query);

    KnowledgeArticleDto createArticle(KnowledgeArticleUpsertRequest request, String currentUsername);

    KnowledgeArticleDto updateArticle(Long id, KnowledgeArticleUpsertRequest request, String currentUsername);

    void deleteArticle(Long id, String currentUsername);
}
