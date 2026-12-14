package com.helpdesk.service;

import com.helpdesk.dto.chatbot.ChatbotAdminStatsDto;
import com.helpdesk.dto.chatbot.ChatbotConfigDto;
import com.helpdesk.dto.chatbot.ChatbotContextResponse;
import com.helpdesk.dto.chatbot.ChatbotTurnLogRequest;
import com.helpdesk.dto.chatbot.ChatbotTurnLogResponse;
import com.helpdesk.dto.chatbot.KnowledgeArticleDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleUpsertRequest;

import java.util.List;

public interface ChatbotContextService {

    ChatbotContextResponse getLiveContext(String currentUsername, String query);

    ChatbotConfigDto getChatbotConfig();

    ChatbotConfigDto updateChatbotConfig(ChatbotConfigDto request, String currentUsername);

    ChatbotConfigDto resetChatbotConfig(String currentUsername);

    ChatbotTurnLogResponse logChatTurn(ChatbotTurnLogRequest request, String currentUsername);

    ChatbotAdminStatsDto getChatbotAdminStats(String currentUsername);

    void deleteChatbotSession(Long sessionId, String currentUsername);

    void clearAllChatbotSessions(String currentUsername);

    List<KnowledgeArticleDto> getPublishedArticles(String query);

    KnowledgeArticleDto createArticle(KnowledgeArticleUpsertRequest request, String currentUsername);

    KnowledgeArticleDto updateArticle(Long id, KnowledgeArticleUpsertRequest request, String currentUsername);

    void deleteArticle(Long id, String currentUsername);
}
