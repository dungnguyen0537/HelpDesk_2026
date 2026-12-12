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
public class ChatbotTicketSummaryDto {
    private Long id;
    private String ticketNumber;
    private String title;
    private String status;
    private String priorityCode;
    private String priorityName;
    private String categoryName;
    private String departmentName;
    private String creatorName;
    private String assigneeName;
    private OffsetDateTime slaResolutionDeadline;
    private Boolean slaBreached;
    private OffsetDateTime createdAt;
    private String latestPublicReply;
}
