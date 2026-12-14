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
public class ChatbotContextResponse {
    private String currentUsername;
    private String currentFullName;
    private String currentRole;
    private String currentDepartment;

    private long totalScopedTickets;
    private long openTickets;
    private long inProgressTickets;
    private long waitingUserTickets;
    private long resolvedTickets;
    private long slaBreachedTickets;
    private long unassignedNewTickets;
    private long myAssignedActiveTickets;

    private List<String> departments;
    private List<String> categories;
    private List<ChatbotSlaSummaryDto> slaPolicies;
    private List<ChatbotTicketSummaryDto> recentTickets;
    private List<KnowledgeArticleDto> knowledgeArticles;
    private boolean internalKbMatched;
    private List<ExternalReferenceDto> externalReferences;
    private ChatbotConfigDto config;
}
