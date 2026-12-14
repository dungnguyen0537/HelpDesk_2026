package com.helpdesk.dto.chatbot;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatbotAdminStatsDto {
    private long totalSessions;
    private long totalMessages;
    private long totalPublishedArticles;
    private List<ChatbotSessionDto> recentSessions;
}
