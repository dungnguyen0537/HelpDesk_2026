package com.helpdesk.controller;

import com.helpdesk.dto.chatbot.ChatbotContextResponse;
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
@Tag(name = "Chatbot & Knowledge Base AI", description = "Truy xuất ngữ cảnh DB phân quyền RBAC và Cơ sở tri thức cho AI Agent")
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
