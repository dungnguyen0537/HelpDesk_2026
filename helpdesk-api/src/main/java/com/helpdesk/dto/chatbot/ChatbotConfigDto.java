package com.helpdesk.dto.chatbot;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatbotConfigDto {
    private Boolean enabled;
    private Boolean hiddenWhenDisabled;
    private Boolean allowReadDatabase;
    private Boolean allowReadSlaCatalog;
    private Boolean allowReadKnowledgeBase;
    private Boolean allowExternalSearch;
    private Boolean allowDeepReasoning;
    private Boolean requireProblemVerification;
    private Boolean saveChatHistory;

    private Boolean allowCustomerRole;
    private Boolean allowAgentRole;
    private Boolean allowManagerRole;
    private Boolean allowAdminRole;

    private Boolean showQuickSuggestions;
    private String defaultSuggestionsMode;
    private Boolean showCreateTicketShortcut;
    private Boolean allowMarkdownLinks;

    private String preferredModel;
    private String responseStyle;
    private Double temperature;
    private Integer maxOutputTokens;

    private String botName;
    private String botSubtitle;
    private String welcomeMessage;
    private String maintenanceMessage;
    private String customSystemInstructions;

    private String updatedBy;
    private OffsetDateTime updatedAt;
}
