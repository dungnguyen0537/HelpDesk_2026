package com.helpdesk.dto.chatbot;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatbotSlaSummaryDto {
    private String name;
    private String priorityCode;
    private String categoryName;
    private Integer firstResponseMinutes;
    private Integer resolutionMinutes;
}
