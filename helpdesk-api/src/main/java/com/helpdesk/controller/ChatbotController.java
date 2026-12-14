package com.helpdesk.controller;

import com.helpdesk.dto.chatbot.ChatbotAdminStatsDto;
import com.helpdesk.dto.chatbot.ChatbotConfigDto;
import com.helpdesk.dto.chatbot.ChatbotContextResponse;
import com.helpdesk.dto.chatbot.ChatbotTurnLogRequest;
import com.helpdesk.dto.chatbot.ChatbotTurnLogResponse;
import com.helpdesk.dto.chatbot.KnowledgeArticleDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleUpsertRequest;
import com.helpdesk.dto.common.ApiResponse;
import com.helpdesk.service.ChatbotContextService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping({"/api/chatbot", "/chatbot"})
@RequiredArgsConstructor
@Tag(name = "Chatbot & Knowledge Base AI", description = "Quản trị cấu hình Chatbot AI, truy xuất ngữ cảnh DB phân quyền RBAC và Cơ sở tri thức")
public class ChatbotController {

    private final ChatbotContextService chatbotContextService;

    @GetMapping("/context")
    @Operation(summary = "Lấy ngữ cảnh dữ liệu hệ thống, ticket theo quyền RBAC và bài viết tri thức từ PostgreSQL cho Chatbot AI")
    public ResponseEntity<ApiResponse<ChatbotContextResponse>> getLiveContext(
            @RequestParam(value = "q", required = false) String query,
            @AuthenticationPrincipal UserDetails userDetails) {
        ChatbotContextResponse response = chatbotContextService.getLiveContext(userDetails.getUsername(), query);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/config")
    @Operation(summary = "Lấy cấu hình hoạt động và phân quyền hiện tại của Chatbot AI")
    public ResponseEntity<ApiResponse<ChatbotConfigDto>> getChatbotConfig() {
        return ResponseEntity.ok(ApiResponse.success(chatbotContextService.getChatbotConfig()));
    }

    @PutMapping("/config")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Cập nhật cấu hình quản trị Chatbot AI toàn hệ thống (Chỉ Admin)")
    public ResponseEntity<ApiResponse<ChatbotConfigDto>> updateChatbotConfig(
            @RequestBody ChatbotConfigDto request,
            @AuthenticationPrincipal UserDetails userDetails) {
        ChatbotConfigDto updated = chatbotContextService.updateChatbotConfig(request, userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Đã lưu cấu hình Trợ lý ảo Chatbot AI", updated));
    }

    @PostMapping("/config")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Cập nhật cấu hình quản trị Chatbot AI qua POST (tương thích CDN/WAF)")
    public ResponseEntity<ApiResponse<ChatbotConfigDto>> updateChatbotConfigPost(
            @RequestBody ChatbotConfigDto request,
            @AuthenticationPrincipal UserDetails userDetails) {
        return updateChatbotConfig(request, userDetails);
    }

    @PostMapping("/config/reset")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Khôi phục cấu hình Chatbot AI về mặc định chuẩn (Chỉ Admin)")
    public ResponseEntity<ApiResponse<ChatbotConfigDto>> resetChatbotConfig(
            @AuthenticationPrincipal UserDetails userDetails) {
        ChatbotConfigDto reset = chatbotContextService.resetChatbotConfig(userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Đã khôi phục cấu hình mặc định cho Chatbot AI", reset));
    }

    @PostMapping("/sessions/log")
    @Operation(summary = "Lưu một lượt hỏi đáp (USER + BOT) vào PostgreSQL khi chế độ lưu lịch sử được bật")
    public ResponseEntity<ApiResponse<ChatbotTurnLogResponse>> logChatTurn(
            @RequestBody ChatbotTurnLogRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        ChatbotTurnLogResponse logged = chatbotContextService.logChatTurn(request, userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success(logged));
    }

    @GetMapping("/sessions")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xem thống kê và nhật ký hội thoại Chatbot AI gần đây (Chỉ Admin)")
    public ResponseEntity<ApiResponse<ChatbotAdminStatsDto>> getChatbotSessions(
            @AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(chatbotContextService.getChatbotAdminStats(userDetails.getUsername())));
    }

    @DeleteMapping("/sessions/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xóa một phiên hội thoại Chatbot khỏi nhật ký (Chỉ Admin)")
    public ResponseEntity<ApiResponse<Void>> deleteChatbotSession(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails userDetails) {
        chatbotContextService.deleteChatbotSession(id, userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Đã xóa phiên hội thoại khỏi nhật ký", null));
    }

    @PostMapping("/sessions/{id}/delete")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xóa một phiên hội thoại Chatbot qua POST (tương thích CDN/WAF)")
    public ResponseEntity<ApiResponse<Void>> deleteChatbotSessionPost(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails userDetails) {
        return deleteChatbotSession(id, userDetails);
    }

    @PostMapping("/sessions/clear")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xóa toàn bộ nhật ký phiên hội thoại Chatbot AI (Chỉ Admin)")
    public ResponseEntity<ApiResponse<Void>> clearAllChatbotSessions(
            @AuthenticationPrincipal UserDetails userDetails) {
        chatbotContextService.clearAllChatbotSessions(userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Đã xóa toàn bộ nhật ký hội thoại Chatbot AI", null));
    }

    @GetMapping("/knowledge-base")
    @Operation(summary = "Lấy danh sách bài viết Cơ sở tri thức đã xuất bản từ PostgreSQL")
    public ResponseEntity<ApiResponse<List<KnowledgeArticleDto>>> getPublishedArticles(
            @RequestParam(value = "q", required = false) String query) {
        List<KnowledgeArticleDto> articles = chatbotContextService.getPublishedArticles(query);
        return ResponseEntity.ok(ApiResponse.success(articles));
    }

    @PostMapping("/knowledge-base")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    @Operation(summary = "Tạo mới bài viết Cơ sở tri thức vào PostgreSQL (Admin/Manager/Agent)")
    public ResponseEntity<ApiResponse<KnowledgeArticleDto>> createArticle(
            @Valid @RequestBody KnowledgeArticleUpsertRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        KnowledgeArticleDto created = chatbotContextService.createArticle(request, userDetails.getUsername());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Đã lưu bài viết vào Cơ sở tri thức", created));
    }

    @PutMapping("/knowledge-base/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    @Operation(summary = "Cập nhật bài viết Cơ sở tri thức trên PostgreSQL (Admin/Manager/Agent)")
    public ResponseEntity<ApiResponse<KnowledgeArticleDto>> updateArticle(
            @PathVariable Long id,
            @Valid @RequestBody KnowledgeArticleUpsertRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        KnowledgeArticleDto updated = chatbotContextService.updateArticle(id, request, userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Cập nhật bài viết tri thức thành công", updated));
    }

    @PostMapping("/knowledge-base/{id}/update")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    @Operation(summary = "Cập nhật bài viết Cơ sở tri thức qua POST (tương thích CDN/WAF)")
    public ResponseEntity<ApiResponse<KnowledgeArticleDto>> updateArticlePost(
            @PathVariable Long id,
            @Valid @RequestBody KnowledgeArticleUpsertRequest request,
            @AuthenticationPrincipal UserDetails userDetails) {
        return updateArticle(id, request, userDetails);
    }

    @DeleteMapping("/knowledge-base/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    @Operation(summary = "Lưu trữ / xóa bài viết Cơ sở tri thức trên PostgreSQL (Admin/Manager/Agent)")
    public ResponseEntity<ApiResponse<Void>> deleteArticle(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails userDetails) {
        chatbotContextService.deleteArticle(id, userDetails.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Đã xóa bài viết khỏi Cơ sở tri thức", null));
    }

    @PostMapping("/knowledge-base/{id}/delete")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    @Operation(summary = "Lưu trữ / xóa bài viết Cơ sở tri thức qua POST (tương thích CDN/WAF)")
    public ResponseEntity<ApiResponse<Void>> deleteArticlePost(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails userDetails) {
        return deleteArticle(id, userDetails);
    }
}
