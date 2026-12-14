package com.helpdesk.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "chatbot_configs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatbotConfig {

    public static final Long SINGLETON_ID = 1L;

    @Id
    @Column(name = "id")
    private Long id;

    @Column(name = "enabled", nullable = false)
    private boolean enabled;

    @Column(name = "hidden_when_disabled", nullable = false)
    private boolean hiddenWhenDisabled;

    @Column(name = "allow_read_database", nullable = false)
    private boolean allowReadDatabase;

    @Column(name = "allow_read_sla_catalog", nullable = false)
    private boolean allowReadSlaCatalog;

    @Column(name = "allow_read_knowledge_base", nullable = false)
    private boolean allowReadKnowledgeBase;

    @Column(name = "allow_external_search", nullable = false)
    private boolean allowExternalSearch;

    @Column(name = "allow_deep_reasoning", nullable = false)
    private boolean allowDeepReasoning;

    @Column(name = "require_problem_verification", nullable = false)
    private boolean requireProblemVerification;

    @Column(name = "save_chat_history", nullable = false)
    private boolean saveChatHistory;

    @Column(name = "allow_customer_role", nullable = false)
    private boolean allowCustomerRole;

    @Column(name = "allow_agent_role", nullable = false)
    private boolean allowAgentRole;

    @Column(name = "allow_manager_role", nullable = false)
    private boolean allowManagerRole;

    @Column(name = "allow_admin_role", nullable = false)
    private boolean allowAdminRole;

    @Column(name = "show_quick_suggestions", nullable = false)
    private boolean showQuickSuggestions;

    @Column(name = "default_suggestions_mode", nullable = false, length = 20)
    private String defaultSuggestionsMode;

    @Column(name = "show_create_ticket_shortcut", nullable = false)
    private boolean showCreateTicketShortcut;

    @Column(name = "allow_markdown_links", nullable = false)
    private boolean allowMarkdownLinks;

    @Column(name = "preferred_model", nullable = false, length = 60)
    private String preferredModel;

    @Column(name = "response_style", nullable = false, length = 30)
    private String responseStyle;

    @Column(name = "temperature", nullable = false)
    private double temperature;

    @Column(name = "max_output_tokens", nullable = false)
    private int maxOutputTokens;

    @Column(name = "bot_name", nullable = false, length = 120)
    private String botName;

    @Column(name = "bot_subtitle", nullable = false, length = 200)
    private String botSubtitle;

    @Column(name = "welcome_message", nullable = false, columnDefinition = "TEXT")
    private String welcomeMessage;

    @Column(name = "maintenance_message", nullable = false, columnDefinition = "TEXT")
    private String maintenanceMessage;

    @Column(name = "custom_system_instructions", nullable = false, columnDefinition = "TEXT")
    private String customSystemInstructions;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public static ChatbotConfig createDefault(String updatedBy) {
        return ChatbotConfig.builder()
                .id(SINGLETON_ID)
                .enabled(true)
                .hiddenWhenDisabled(false)
                .allowReadDatabase(true)
                .allowReadSlaCatalog(true)
                .allowReadKnowledgeBase(true)
                .allowExternalSearch(true)
                .allowDeepReasoning(true)
                .requireProblemVerification(true)
                .saveChatHistory(true)
                .allowCustomerRole(true)
                .allowAgentRole(true)
                .allowManagerRole(true)
                .allowAdminRole(true)
                .showQuickSuggestions(true)
                .defaultSuggestionsMode("collapsed")
                .showCreateTicketShortcut(true)
                .allowMarkdownLinks(true)
                .preferredModel("gemini-3.5-flash-lite")
                .responseStyle("CONCISE")
                .temperature(0.2)
                .maxOutputTokens(1200)
                .botName("Trợ Lý Kỹ Thuật AI HelpDesk")
                .botSubtitle("Tra cứu tri thức, xác minh & suy luận kỹ thuật theo phân quyền")
                .welcomeMessage("Xin chào **{fullName}**. Tôi là **{botName}**.\nBạn hãy nhập câu hỏi cần hỗ trợ (tra cứu mã phiếu, hướng dẫn xử lý sự cố kỹ thuật hoặc quy định hệ thống).")
                .maintenanceMessage("Trợ lý ảo AI hiện đang tạm ngưng hoạt động theo cấu hình của Quản trị viên. Vui lòng tạo phiếu yêu cầu hỗ trợ hoặc liên hệ Hotline nội bộ 8888 để được kỹ thuật viên phục vụ trực tiếp.")
                .customSystemInstructions("")
                .updatedBy(updatedBy != null ? updatedBy : "system")
                .updatedAt(OffsetDateTime.now())
                .build();
    }
}
