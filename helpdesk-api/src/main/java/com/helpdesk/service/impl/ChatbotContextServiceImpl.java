package com.helpdesk.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.helpdesk.dto.chatbot.ChatbotContextResponse;
import com.helpdesk.dto.chatbot.ChatbotSlaSummaryDto;
import com.helpdesk.dto.chatbot.ChatbotTicketSummaryDto;
import com.helpdesk.dto.chatbot.ExternalReferenceDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleUpsertRequest;
import com.helpdesk.entity.Category;
import com.helpdesk.entity.Department;
import com.helpdesk.entity.KnowledgeBase;
import com.helpdesk.entity.SlaPolicy;
import com.helpdesk.entity.Ticket;
import com.helpdesk.entity.TicketComment;
import com.helpdesk.entity.User;
import com.helpdesk.enums.KnowledgeBaseStatus;
import com.helpdesk.enums.TicketStatus;
import com.helpdesk.enums.UserRole;
import com.helpdesk.exception.ForbiddenException;
import com.helpdesk.exception.ResourceNotFoundException;
import com.helpdesk.repository.CategoryRepository;
import com.helpdesk.repository.DepartmentRepository;
import com.helpdesk.repository.KnowledgeBaseRepository;
import com.helpdesk.repository.SlaPolicyRepository;
import com.helpdesk.repository.TicketCommentRepository;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import com.helpdesk.service.ChatbotContextService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.zip.GZIPInputStream;

@Service
@RequiredArgsConstructor
public class ChatbotContextServiceImpl implements ChatbotContextService {

    private static final Pattern TICKET_CODE_PATTERN = Pattern.compile("((?:TIK|HD)-[0-9]{4,8}-[0-9]{3,6})", Pattern.CASE_INSENSITIVE);
    private static final int STRONG_INTERNAL_KB_SCORE = 12;
    private static final long EXTERNAL_CACHE_TTL_MS = 10 * 60 * 1000L;

    private static final Set<String> GENERIC_NOISE_TOKENS = Set.copyOf(java.util.Arrays.asList(
            "toi", "ban", "cua", "cho", "voi", "nhu", "nao", "sao", "khi", "bi", "la", "va",
            "hay", "can", "giup", "ho", "tro", "xin", "hoi", "cach", "lam", "the", "tren", "trong",
            "may", "tinh", "loi", "khong", "duoc", "vao", "mo", "bao", "phan", "mem", "ung", "dung",
            "he", "thong", "cong", "ty", "em", "anh", "chi", "minh", "nay", "kia", "roi", "qua"
    ));

    private static final HttpClient EXTERNAL_HTTP_CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofMillis(1500))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private static final ObjectMapper JSON_MAPPER = new ObjectMapper();

    private record CachedExternalResult(long fetchedAt, List<ExternalReferenceDto> refs) {}

    private final Map<String, CachedExternalResult> externalSearchCache = new ConcurrentHashMap<>();

    private final UserRepository userRepository;
    private final TicketRepository ticketRepository;
    private final TicketCommentRepository ticketCommentRepository;
    private final DepartmentRepository departmentRepository;
    private final CategoryRepository categoryRepository;
    private final SlaPolicyRepository slaPolicyRepository;
    private final KnowledgeBaseRepository knowledgeBaseRepository;

    @Override
    @Transactional(readOnly = true)
    public ChatbotContextResponse getLiveContext(String currentUsername, String query) {
        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        boolean isCustomer = currentUser.getRole() == UserRole.CUSTOMER;
        boolean isAgent = currentUser.getRole() == UserRole.AGENT;
        String safeQuery = query != null ? query.trim() : "";

        long totalScopedTickets;
        long openTickets;
        long inProgressTickets;
        long waitingUserTickets;
        long resolvedTickets;
        long slaBreachedTickets;
        long unassignedNewTickets = 0L;
        long myAssignedActiveTickets = 0L;
        List<Ticket> candidateTickets = new ArrayList<>();

        if (isCustomer) {
            Page<Ticket> myPage = ticketRepository.findByCreatorId(
                    currentUser.getId(),
                    PageRequest.of(0, 50, Sort.by(Sort.Direction.DESC, "createdAt"))
            );
            List<Ticket> myTickets = (myPage != null && myPage.getContent() != null) ? myPage.getContent() : List.of();
            totalScopedTickets = myPage != null ? myPage.getTotalElements() : myTickets.size();
            openTickets = myTickets.stream()
                    .filter(t -> t.getStatus() == TicketStatus.NEW || t.getStatus() == TicketStatus.ASSIGNED || t.getStatus() == TicketStatus.PENDING)
                    .count();
            inProgressTickets = myTickets.stream().filter(t -> t.getStatus() == TicketStatus.IN_PROGRESS).count();
            waitingUserTickets = myTickets.stream().filter(t -> t.getStatus() == TicketStatus.PENDING).count();
            resolvedTickets = myTickets.stream().filter(t -> t.getStatus() == TicketStatus.RESOLVED || t.getStatus() == TicketStatus.CLOSED).count();
            slaBreachedTickets = myTickets.stream()
                    .filter(t -> Boolean.TRUE.equals(t.getSlaResolutionBreached()) || Boolean.TRUE.equals(t.getSlaResponseBreached()))
                    .count();
            candidateTickets.addAll(myTickets);
        } else if (isAgent) {
            Page<Ticket> assignedPage = ticketRepository.findByAssigneeId(
                    currentUser.getId(),
                    PageRequest.of(0, 50, Sort.by(Sort.Direction.DESC, "createdAt"))
            );
            List<Ticket> assignedTickets = (assignedPage != null && assignedPage.getContent() != null)
                    ? assignedPage.getContent()
                    : List.of();
            totalScopedTickets = assignedPage != null ? assignedPage.getTotalElements() : assignedTickets.size();
            openTickets = assignedTickets.stream()
                    .filter(t -> t.getStatus() == TicketStatus.ASSIGNED || t.getStatus() == TicketStatus.PENDING)
                    .count();
            inProgressTickets = assignedTickets.stream().filter(t -> t.getStatus() == TicketStatus.IN_PROGRESS).count();
            waitingUserTickets = assignedTickets.stream().filter(t -> t.getStatus() == TicketStatus.PENDING).count();
            resolvedTickets = assignedTickets.stream()
                    .filter(t -> t.getStatus() == TicketStatus.RESOLVED || t.getStatus() == TicketStatus.CLOSED)
                    .count();
            slaBreachedTickets = assignedTickets.stream()
                    .filter(t -> Boolean.TRUE.equals(t.getSlaResolutionBreached()) || Boolean.TRUE.equals(t.getSlaResponseBreached()))
                    .count();
            myAssignedActiveTickets = assignedTickets.stream()
                    .filter(t -> t.getStatus() == TicketStatus.ASSIGNED
                            || t.getStatus() == TicketStatus.IN_PROGRESS
                            || t.getStatus() == TicketStatus.PENDING)
                    .count();
            candidateTickets.addAll(assignedTickets);
        } else {
            totalScopedTickets = ticketRepository.count();
            unassignedNewTickets = ticketRepository.countByStatus(TicketStatus.NEW);
            openTickets = ticketRepository.countByStatusIn(List.of(TicketStatus.NEW, TicketStatus.ASSIGNED, TicketStatus.PENDING));
            inProgressTickets = ticketRepository.countByStatus(TicketStatus.IN_PROGRESS);
            waitingUserTickets = ticketRepository.countByStatus(TicketStatus.PENDING);
            resolvedTickets = ticketRepository.countByStatus(TicketStatus.RESOLVED) + ticketRepository.countByStatus(TicketStatus.CLOSED);
            slaBreachedTickets = ticketRepository.countBreachedTickets();
            myAssignedActiveTickets = ticketRepository.countActiveTicketsForAssignee(
                    currentUser.getId(),
                    List.of(TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS, TicketStatus.PENDING)
            );

            Map<Long, Ticket> deduplicated = new LinkedHashMap<>();
            if (StringUtils.hasText(safeQuery)) {
                Matcher matcher = TICKET_CODE_PATTERN.matcher(safeQuery);
                while (matcher.find()) {
                    String code = matcher.group(1).toUpperCase(Locale.ROOT);
                    ticketRepository.findByTicketNumber(code).ifPresent(found -> {
                        if (found.getId() != null) {
                            deduplicated.put(found.getId(), found);
                        }
                    });
                }
            }

            Page<Ticket> recentPage = ticketRepository.findAll(
                    PageRequest.of(0, 25, Sort.by(Sort.Direction.DESC, "createdAt"))
            );
            if (recentPage != null && recentPage.getContent() != null) {
                for (Ticket t : recentPage.getContent()) {
                    if (t.getId() != null) {
                        deduplicated.putIfAbsent(t.getId(), t);
                    }
                }
            }
            candidateTickets.addAll(deduplicated.values());
        }

        List<String> queryTokens = extractTokens(safeQuery);
        if (!queryTokens.isEmpty()) {
            candidateTickets.sort(Comparator.comparingInt((Ticket t) -> scoreTicket(t, queryTokens)).reversed());
        }

        List<ChatbotTicketSummaryDto> recentTicketDtos = candidateTickets.stream()
                .limit(12)
                .map(this::toTicketSummaryDto)
                .collect(Collectors.toList());

        List<String> deptNames = Optional.ofNullable(departmentRepository.findByIsActiveTrue())
                .orElse(List.of())
                .stream()
                .map(Department::getName)
                .filter(StringUtils::hasText)
                .collect(Collectors.toList());

        List<String> catNames = Optional.ofNullable(categoryRepository.findByIsActiveTrue())
                .orElse(List.of())
                .stream()
                .map(c -> c.getDepartment() != null
                        ? c.getName() + " (" + c.getDepartment().getName() + ")"
                        : c.getName())
                .filter(StringUtils::hasText)
                .collect(Collectors.toList());

        List<ChatbotSlaSummaryDto> slaDtos = Optional.ofNullable(slaPolicyRepository.findByIsActiveTrue())
                .orElse(List.of())
                .stream()
                .map(this::toSlaSummaryDto)
                .collect(Collectors.toList());

        List<KnowledgeBase> publishedEntities = Optional.ofNullable(
                knowledgeBaseRepository.findByStatusOrderByUsefulCountDescViewCountDesc(KnowledgeBaseStatus.PUBLISHED)
        ).orElse(List.of());

        int maxInternalKbScore = 0;
        if (!queryTokens.isEmpty()) {
            for (KnowledgeBase kb : publishedEntities) {
                maxInternalKbScore = Math.max(maxInternalKbScore, scoreArticle(kb, queryTokens));
            }
        }
        boolean internalKbMatched = maxInternalKbScore >= STRONG_INTERNAL_KB_SCORE;

        List<KnowledgeArticleDto> articleDtos = publishedEntities.stream()
                .sorted(queryTokens.isEmpty()
                        ? (a, b) -> 0
                        : Comparator.comparingInt((KnowledgeBase kb) -> scoreArticle(kb, queryTokens)).reversed())
                .limit(15)
                .map(this::toKnowledgeArticleDto)
                .collect(Collectors.toList());

        List<ExternalReferenceDto> externalRefs = List.of();
        if (shouldSearchExternalKnowledge(safeQuery, queryTokens, internalKbMatched)) {
            externalRefs = searchExternalTechnicalKnowledge(safeQuery);
        }

        return ChatbotContextResponse.builder()
                .currentUsername(currentUser.getUsername())
                .currentFullName(currentUser.getFullName())
                .currentRole(currentUser.getRole() != null ? currentUser.getRole().name() : UserRole.CUSTOMER.name())
                .currentDepartment(currentUser.getDepartment() != null ? currentUser.getDepartment().getName() : "Chưa gán phòng ban")
                .totalScopedTickets(totalScopedTickets)
                .openTickets(openTickets)
                .inProgressTickets(inProgressTickets)
                .waitingUserTickets(waitingUserTickets)
                .resolvedTickets(resolvedTickets)
                .slaBreachedTickets(slaBreachedTickets)
                .unassignedNewTickets(unassignedNewTickets)
                .myAssignedActiveTickets(myAssignedActiveTickets)
                .departments(deptNames)
                .categories(catNames)
                .slaPolicies(slaDtos)
                .recentTickets(recentTicketDtos)
                .knowledgeArticles(articleDtos)
                .internalKbMatched(internalKbMatched)
                .externalReferences(externalRefs)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<KnowledgeArticleDto> getPublishedArticles(String query) {
        List<KnowledgeBase> published = Optional.ofNullable(
                knowledgeBaseRepository.findByStatusOrderByUsefulCountDescViewCountDesc(KnowledgeBaseStatus.PUBLISHED)
        ).orElse(List.of());

        List<String> tokens = extractTokens(query);
        List<KnowledgeBase> ordered = new ArrayList<>(published);
        if (!tokens.isEmpty()) {
            ordered.sort(Comparator.comparingInt((KnowledgeBase kb) -> scoreArticle(kb, tokens)).reversed());
        }

        return ordered.stream()
                .limit(15)
                .map(this::toKnowledgeArticleDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public KnowledgeArticleDto createArticle(KnowledgeArticleUpsertRequest request, String currentUsername) {
        User author = requireStaffUser(currentUsername);
        Category category = resolveCategory(request.getCategoryId(), request.getCategoryCode());
        String cleanTitle = request.getTitle().trim();
        String slug = buildUniqueSlug(cleanTitle, null);

        KnowledgeBase entity = KnowledgeBase.builder()
                .title(cleanTitle)
                .slug(slug)
                .category(category)
                .author(author)
                .content(request.getContent().trim())
                .status(KnowledgeBaseStatus.PUBLISHED)
                .viewCount(1)
                .usefulCount(0)
                .build();

        KnowledgeBase saved = knowledgeBaseRepository.save(entity);
        return toKnowledgeArticleDto(saved);
    }

    @Override
    @Transactional
    public KnowledgeArticleDto updateArticle(Long id, KnowledgeArticleUpsertRequest request, String currentUsername) {
        requireStaffUser(currentUsername);
        KnowledgeBase existing = knowledgeBaseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Bài viết tri thức", "id", id));

        String cleanTitle = request.getTitle().trim();
        existing.setTitle(cleanTitle);
        existing.setSlug(buildUniqueSlug(cleanTitle, existing.getId()));
        existing.setContent(request.getContent().trim());
        Category category = resolveCategory(request.getCategoryId(), request.getCategoryCode());
        if (category != null) {
            existing.setCategory(category);
        }
        existing.setStatus(KnowledgeBaseStatus.PUBLISHED);

        KnowledgeBase saved = knowledgeBaseRepository.save(existing);
        return toKnowledgeArticleDto(saved);
    }

    @Override
    @Transactional
    public void deleteArticle(Long id, String currentUsername) {
        requireStaffUser(currentUsername);
        KnowledgeBase existing = knowledgeBaseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Bài viết tri thức", "id", id));
        existing.setStatus(KnowledgeBaseStatus.ARCHIVED);
        knowledgeBaseRepository.save(existing);
    }

    private User requireStaffUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", username));
        if (user.getRole() == UserRole.CUSTOMER) {
            throw new ForbiddenException("Khách hàng không có quyền chỉnh sửa Cơ sở tri thức");
        }
        return user;
    }

    private Category resolveCategory(Long categoryId, String categoryCode) {
        if (categoryId != null) {
            Optional<Category> byId = categoryRepository.findById(categoryId);
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (StringUtils.hasText(categoryCode)) {
            String normalized = categoryCode.trim().toUpperCase(Locale.ROOT);
            List<String> candidates = switch (normalized) {
                case "VPN_NET" -> List.of("NETWORK_VPN", "NETWORK", "VPN_NET");
                case "PRINTER_HW" -> List.of("HARDWARE", "PRINTER_HW");
                case "AUTH_SEC" -> List.of("ACCOUNT", "AUTH_SEC");
                case "OFFICE_MAIL" -> List.of("SOFTWARE", "OFFICE_MAIL");
                default -> List.of(normalized);
            };
            for (String code : candidates) {
                Optional<Category> found = categoryRepository.findByCode(code);
                if (found.isPresent()) {
                    return found.get();
                }
            }
        }
        return Optional.ofNullable(categoryRepository.findByIsActiveTrue())
                .orElse(List.of())
                .stream()
                .findFirst()
                .orElse(null);
    }

    private String buildUniqueSlug(String title, Long excludeId) {
        String normalized = Normalizer.normalize(title, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
        String baseSlug = StringUtils.hasText(normalized) ? normalized : "kb-article";
        if (baseSlug.length() > 200) {
            baseSlug = baseSlug.substring(0, 200);
        }

        String candidate = baseSlug;
        int suffix = 1;
        while (true) {
            Optional<KnowledgeBase> existing = knowledgeBaseRepository.findBySlug(candidate);
            if (existing.isEmpty() || (excludeId != null && excludeId.equals(existing.get().getId()))) {
                return candidate;
            }
            candidate = baseSlug + "-" + suffix;
            suffix++;
        }
    }

    private ChatbotTicketSummaryDto toTicketSummaryDto(Ticket ticket) {
        String latestPublicReply = null;
        if (ticket.getId() != null) {
            List<TicketComment> publicComments = ticketCommentRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(ticket.getId());
            if (publicComments != null && !publicComments.isEmpty()) {
                TicketComment last = publicComments.get(publicComments.size() - 1);
                String authorName = last.getUser() != null ? last.getUser().getFullName() : "Hệ thống";
                String content = last.getContent() != null ? last.getContent().trim() : "";
                if (content.length() > 160) {
                    content = content.substring(0, 157) + "...";
                }
                latestPublicReply = authorName + ": " + content;
            }
        }

        return ChatbotTicketSummaryDto.builder()
                .id(ticket.getId())
                .ticketNumber(ticket.getTicketNumber())
                .title(ticket.getTitle())
                .status(ticket.getStatus() != null ? ticket.getStatus().name() : "NEW")
                .priorityCode(ticket.getPriority() != null ? ticket.getPriority().getCode() : "MEDIUM")
                .priorityName(ticket.getPriority() != null ? ticket.getPriority().getName() : "Trung bình")
                .categoryName(ticket.getCategory() != null ? ticket.getCategory().getName() : "Hỗ trợ kỹ thuật")
                .departmentName(ticket.getDepartment() != null ? ticket.getDepartment().getName() : "IT Operations")
                .creatorName(ticket.getCreator() != null ? ticket.getCreator().getFullName() : "Người dùng")
                .assigneeName(ticket.getAssignee() != null ? ticket.getAssignee().getFullName() : "Chưa phân công")
                .slaResolutionDeadline(ticket.getSlaResolutionDeadline())
                .slaBreached(Boolean.TRUE.equals(ticket.getSlaResolutionBreached()) || Boolean.TRUE.equals(ticket.getSlaResponseBreached()))
                .createdAt(ticket.getCreatedAt())
                .latestPublicReply(latestPublicReply)
                .build();
    }

    private ChatbotSlaSummaryDto toSlaSummaryDto(SlaPolicy sla) {
        return ChatbotSlaSummaryDto.builder()
                .name(sla.getName())
                .priorityCode(sla.getPriority() != null ? sla.getPriority().getCode() : "MEDIUM")
                .categoryName(sla.getCategory() != null ? sla.getCategory().getName() : "Tất cả danh mục")
                .firstResponseMinutes(sla.getFirstResponseTimeMinutes())
                .resolutionMinutes(sla.getResolutionTimeMinutes())
                .build();
    }

    private KnowledgeArticleDto toKnowledgeArticleDto(KnowledgeBase kb) {
        return KnowledgeArticleDto.builder()
                .id(kb.getId())
                .title(kb.getTitle())
                .slug(kb.getSlug())
                .categoryCode(kb.getCategory() != null ? kb.getCategory().getCode() : "GENERAL")
                .categoryName(kb.getCategory() != null ? kb.getCategory().getName() : "Cơ sở tri thức")
                .authorName(kb.getAuthor() != null ? kb.getAuthor().getFullName() : "Bộ phận Kỹ thuật")
                .content(kb.getContent())
                .viewCount(kb.getViewCount() != null ? kb.getViewCount() : 0)
                .usefulCount(kb.getUsefulCount() != null ? kb.getUsefulCount() : 0)
                .updatedAt(kb.getUpdatedAt() != null ? kb.getUpdatedAt() : kb.getCreatedAt())
                .build();
    }

    private List<String> extractTokens(String raw) {
        if (!StringUtils.hasText(raw)) {
            return List.of();
        }
        String[] parts = raw.toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}\\-]+", " ")
                .trim()
                .split("\\s+");
        List<String> tokens = new ArrayList<>();
        for (String part : parts) {
            if (part.length() >= 2) {
                tokens.add(part);
            }
        }
        return tokens;
    }

    private int scoreArticle(KnowledgeBase kb, List<String> tokens) {
        String title = normalizeViSearch(kb.getTitle());
        String cat = (kb.getCategory() != null) ? normalizeViSearch(kb.getCategory().getName()) : "";
        String content = normalizeViSearch(kb.getContent());

        int score = 0;
        for (String rawTok : tokens) {
            String tok = normalizeViSearch(rawTok);
            if (tok.length() < 2 || GENERIC_NOISE_TOKENS.contains(tok)) {
                continue;
            }
            if (title.contains(tok)) score += 6;
            if (cat.contains(tok)) score += 3;
            if (content.contains(tok)) score += 2;
        }
        return score;
    }

    private String normalizeViSearch(String value) {
        if (!StringUtils.hasText(value)) {
            return "";
        }
        return Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .trim();
    }

    private boolean shouldSearchExternalKnowledge(String safeQuery, List<String> tokens, boolean internalKbMatched) {
        if (!StringUtils.hasText(safeQuery) || internalKbMatched || tokens.size() < 2) {
            return false;
        }
        if (TICKET_CODE_PATTERN.matcher(safeQuery).find()) {
            return false;
        }
        String norm = normalizeViSearch(safeQuery);
        if (norm.matches("^(hi|hello|hey|alo|xin chao|chao|cam on|thank|thanks|ok|oke|da|vang)(\\s+\\S+){0,4}$")) {
            return false;
        }
        if (norm.contains("ticket cua toi")
                || norm.contains("phieu cua toi")
                || norm.contains("danh sach phieu")
                || norm.contains("thong ke phieu")
                || norm.contains("phan quyen 4 vai tro")) {
            return false;
        }
        long meaningfulCount = tokens.stream()
                .map(this::normalizeViSearch)
                .filter(t -> t.length() >= 2 && !GENERIC_NOISE_TOKENS.contains(t))
                .count();
        return meaningfulCount >= 1;
    }

    private List<ExternalReferenceDto> searchExternalTechnicalKnowledge(String query) {
        String cacheKey = normalizeViSearch(query);
        long now = System.currentTimeMillis();
        CachedExternalResult cached = externalSearchCache.get(cacheKey);
        if (cached != null && (now - cached.fetchedAt()) < EXTERNAL_CACHE_TTL_MS) {
            return cached.refs();
        }

        if (externalSearchCache.size() > 128) {
            externalSearchCache.clear();
        }

        CompletableFuture<List<ExternalReferenceDto>> msLearnFuture =
                CompletableFuture.supplyAsync(() -> queryMicrosoftLearn(query)).exceptionally(ex -> List.of());
        CompletableFuture<List<ExternalReferenceDto>> stackExFuture =
                CompletableFuture.supplyAsync(() -> queryStackExchange(query)).exceptionally(ex -> List.of());
        CompletableFuture<List<ExternalReferenceDto>> wikiFuture =
                CompletableFuture.supplyAsync(() -> queryWikipediaVi(query)).exceptionally(ex -> List.of());

        try {
            CompletableFuture.allOf(msLearnFuture, stackExFuture, wikiFuture).get(2400, TimeUnit.MILLISECONDS);
        } catch (Exception ignored) {
            // Proceed with whichever sources completed within 2.4s budget
        }

        List<ExternalReferenceDto> combined = new ArrayList<>();
        if (msLearnFuture.isDone() && !msLearnFuture.isCompletedExceptionally()) {
            combined.addAll(msLearnFuture.join());
        }
        if (stackExFuture.isDone() && !stackExFuture.isCompletedExceptionally()) {
            combined.addAll(stackExFuture.join());
        }
        if (wikiFuture.isDone() && !wikiFuture.isCompletedExceptionally()) {
            combined.addAll(wikiFuture.join());
        }

        List<ExternalReferenceDto> limited = combined.stream().limit(5).collect(Collectors.toList());
        externalSearchCache.put(cacheKey, new CachedExternalResult(now, limited));
        return limited;
    }

    private List<ExternalReferenceDto> queryMicrosoftLearn(String query) {
        try {
            String encoded = URLEncoder.encode(query, StandardCharsets.UTF_8);
            String url = "https://learn.microsoft.com/api/search?search=" + encoded + "&locale=vi-vn&$top=2";
            String body = executeGetString(url);
            if (!StringUtils.hasText(body)) {
                return List.of();
            }
            JsonNode root = JSON_MAPPER.readTree(body);
            JsonNode results = root.path("results");
            List<ExternalReferenceDto> out = new ArrayList<>();
            if (results.isArray()) {
                for (JsonNode item : results) {
                    String title = cleanHtmlText(item.path("title").asText(""));
                    String desc = cleanHtmlText(item.path("description").asText(""));
                    String link = item.path("url").asText("");
                    if (StringUtils.hasText(title) && StringUtils.hasText(desc)) {
                        out.add(ExternalReferenceDto.builder()
                                .source("Microsoft Learn")
                                .title(title)
                                .snippet(truncateSnippet(desc, 260))
                                .url(link)
                                .build());
                    }
                }
            }
            return out;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<ExternalReferenceDto> queryStackExchange(String query) {
        try {
            String encoded = URLEncoder.encode(query, StandardCharsets.UTF_8);
            String url = "https://api.stackexchange.com/2.3/search/excerpts?order=desc&sort=relevance&q="
                    + encoded + "&site=superuser&pagesize=2";
            String body = executeGetString(url);
            if (!StringUtils.hasText(body)) {
                return List.of();
            }
            JsonNode root = JSON_MAPPER.readTree(body);
            JsonNode items = root.path("items");
            List<ExternalReferenceDto> out = new ArrayList<>();
            if (items.isArray()) {
                for (JsonNode item : items) {
                    String title = cleanHtmlText(item.path("title").asText(""));
                    String excerpt = cleanHtmlText(item.path("excerpt").asText(""));
                    long qId = item.path("question_id").asLong(0L);
                    String link = qId > 0 ? "https://superuser.com/questions/" + qId : "";
                    if (StringUtils.hasText(title)) {
                        out.add(ExternalReferenceDto.builder()
                                .source("SuperUser Technical Q&A")
                                .title(title)
                                .snippet(truncateSnippet(excerpt, 260))
                                .url(link)
                                .build());
                    }
                }
            }
            return out;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<ExternalReferenceDto> queryWikipediaVi(String query) {
        try {
            String encoded = URLEncoder.encode(query, StandardCharsets.UTF_8);
            String url = "https://vi.wikipedia.org/w/api.php?action=query&list=search&srsearch="
                    + encoded + "&utf8=1&format=json&srlimit=2";
            String body = executeGetString(url);
            if (!StringUtils.hasText(body)) {
                return List.of();
            }
            JsonNode root = JSON_MAPPER.readTree(body);
            JsonNode items = root.path("query").path("search");
            List<ExternalReferenceDto> out = new ArrayList<>();
            if (items.isArray()) {
                for (JsonNode item : items) {
                    String title = cleanHtmlText(item.path("title").asText(""));
                    String snippet = cleanHtmlText(item.path("snippet").asText(""));
                    if (StringUtils.hasText(title) && StringUtils.hasText(snippet)) {
                        out.add(ExternalReferenceDto.builder()
                                .source("Wikipedia Kỹ thuật")
                                .title(title)
                                .snippet(truncateSnippet(snippet, 240))
                                .url("https://vi.wikipedia.org/wiki/" + URLEncoder.encode(title.replace(' ', '_'), StandardCharsets.UTF_8))
                                .build());
                    }
                }
            }
            return out;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String executeGetString(String url) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofMillis(2200))
                .header("User-Agent", "HelpDeskEnterprise/1.0")
                .header("Accept", "application/json")
                .header("Accept-Encoding", "gzip")
                .GET()
                .build();
        HttpResponse<byte[]> resp = EXTERNAL_HTTP_CLIENT.send(req, HttpResponse.BodyHandlers.ofByteArray());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            return "";
        }
        byte[] bytes = resp.body();
        if (bytes == null || bytes.length == 0) {
            return "";
        }
        boolean isGzip = (bytes.length >= 2 && bytes[0] == (byte) 0x1f && bytes[1] == (byte) 0x8b)
                || resp.headers().firstValue("Content-Encoding")
                        .map(v -> v.toLowerCase(Locale.ROOT).contains("gzip"))
                        .orElse(false);
        if (isGzip) {
            try (GZIPInputStream gis = new GZIPInputStream(new ByteArrayInputStream(bytes))) {
                return new String(gis.readAllBytes(), StandardCharsets.UTF_8);
            }
        }
        return new String(bytes, StandardCharsets.UTF_8);
    }

    private String cleanHtmlText(String raw) {
        if (!StringUtils.hasText(raw)) {
            return "";
        }
        return raw.replaceAll("<[^>]+>", " ")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&apos;", "'")
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&hellip;", "...")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private String truncateSnippet(String text, int maxLen) {
        if (!StringUtils.hasText(text) || text.length() <= maxLen) {
            return text;
        }
        return text.substring(0, maxLen - 3).trim() + "...";
    }

    private int scoreTicket(Ticket t, List<String> tokens) {
        String code = t.getTicketNumber() != null ? t.getTicketNumber().toLowerCase(Locale.ROOT) : "";
        String title = t.getTitle() != null ? t.getTitle().toLowerCase(Locale.ROOT) : "";
        String desc = t.getDescription() != null ? t.getDescription().toLowerCase(Locale.ROOT) : "";

        int score = 0;
        for (String tok : tokens) {
            if (code.contains(tok)) score += 15;
            if (title.contains(tok)) score += 5;
            if (desc.contains(tok)) score += 2;
        }
        return score;
    }
}
