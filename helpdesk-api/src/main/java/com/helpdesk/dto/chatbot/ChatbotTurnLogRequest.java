package com.helpdesk.dto.chatbot;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatbotTurnLogRequest {
    private Long sessionId;
    private String userMessage;
    private String botReply;
}
