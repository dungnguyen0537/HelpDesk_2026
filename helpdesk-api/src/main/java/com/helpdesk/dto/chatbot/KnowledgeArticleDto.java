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
public class KnowledgeArticleDto {
    private Long id;
    private String title;
    private String slug;
    private String categoryCode;
    private String categoryName;
    private String authorName;
    private String content;
    private Integer viewCount;
    private Integer usefulCount;
    private OffsetDateTime updatedAt;
}
