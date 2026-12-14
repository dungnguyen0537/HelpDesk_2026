package com.helpdesk.dto.chatbot;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatbotSessionDto {
    private Long id;
    private String username;
    private String fullName;
    private String userRole;
    private OffsetDateTime startedAt;
    private OffsetDateTime lastMessageAt;
    private int messageCount;
    private String lastPreview;
    private List<ChatbotMessageItemDto> messages;
}
