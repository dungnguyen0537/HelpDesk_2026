package com.helpdesk.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.helpdesk.dto.chatbot.ChatbotAdminStatsDto;
import com.helpdesk.dto.chatbot.ChatbotConfigDto;
import com.helpdesk.dto.chatbot.ChatbotContextResponse;
import com.helpdesk.dto.chatbot.ChatbotMessageItemDto;
import com.helpdesk.dto.chatbot.ChatbotSessionDto;
import com.helpdesk.dto.chatbot.ChatbotSlaSummaryDto;
import com.helpdesk.dto.chatbot.ChatbotTicketSummaryDto;
import com.helpdesk.dto.chatbot.ChatbotTurnLogRequest;
import com.helpdesk.dto.chatbot.ChatbotTurnLogResponse;
import com.helpdesk.dto.chatbot.ExternalReferenceDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleUpsertRequest;
import com.helpdesk.entity.Category;
import com.helpdesk.entity.ChatbotConfig;
import com.helpdesk.entity.ChatbotMessage;
import com.helpdesk.entity.ChatbotSession;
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
import com.helpdesk.repository.ChatbotConfigRepository;
import com.helpdesk.repository.ChatbotMessageRepository;
import com.helpdesk.repository.ChatbotSessionRepository;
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
import java.time.OffsetDateTime;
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

    private static final Set<String> VALID_MODELS = Set.of(
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-3.7-flash",
            "LOCAL_RAG_ONLY"
    );

    private static final Set<String> VALID_SUGGESTIONS_MODES = Set.of(
            "expanded",
            "collapsed",
            "hidden"
    );

    private static final Set<String> VALID_RESPONSE_STYLES = Set.of(
            "CONCISE",
            "DETAILED"
    );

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
    private final ChatbotConfigRepository chatbotConfigRepository;
    private final ChatbotSessionRepository chatbotSessionRepository;
    private final ChatbotMessageRepository chatbotMessageRepository;

    @Override
    @Transactional(readOnly = true)
    public ChatbotConfigDto getChatbotConfig() {
        return toChatbotConfigDto(getChatbotConfigEntity());
    }

    @Override
    @Transactional
    public ChatbotConfigDto updateChatbotConfig(ChatbotConfigDto request, String currentUsername) {
        User admin = requireAdminUser(currentUsername);
        ChatbotConfig config = getChatbotConfigEntity();
        ChatbotConfig defaults = ChatbotConfig.createDefault(admin.getUsername());

        if (request != null) {
            if (request.getEnabled() != null) config.setEnabled(request.getEnabled());
            if (request.getHiddenWhenDisabled() != null) config.setHiddenWhenDisabled(request.getHiddenWhenDisabled());
            if (request.getAllowReadDatabase() != null) config.setAllowReadDatabase(request.getAllowReadDatabase());
            if (request.getAllowReadSlaCatalog() != null) config.setAllowReadSlaCatalog(request.getAllowReadSlaCatalog());
            if (request.getAllowReadKnowledgeBase() != null) config.setAllowReadKnowledgeBase(request.getAllowReadKnowledgeBase());
            if (request.getAllowExternalSearch() != null) config.setAllowExternalSearch(request.getAllowExternalSearch());
            if (request.getAllowDeepReasoning() != null) config.setAllowDeepReasoning(request.getAllowDeepReasoning());
            if (request.getRequireProblemVerification() != null) config.setRequireProblemVerification(request.getRequireProblemVerification());
            if (request.getSaveChatHistory() != null) config.setSaveChatHistory(request.getSaveChatHistory());

            if (request.getAllowCustomerRole() != null) config.setAllowCustomerRole(request.getAllowCustomerRole());
            if (request.getAllowAgentRole() != null) config.setAllowAgentRole(request.getAllowAgentRole());
            if (request.getAllowManagerRole() != null) config.setAllowManagerRole(request.getAllowManagerRole());
            if (request.getAllowAdminRole() != null) config.setAllowAdminRole(request.getAllowAdminRole());

            if (request.getShowQuickSuggestions() != null) config.setShowQuickSuggestions(request.getShowQuickSuggestions());
            if (StringUtils.hasText(request.getDefaultSuggestionsMode())) {
                String mode = request.getDefaultSuggestionsMode().trim().toLowerCase(Locale.ROOT);
                if (VALID_SUGGESTIONS_MODES.contains(mode)) {
                    config.setDefaultSuggestionsMode(mode);
                }
            }
            if (request.getShowCreateTicketShortcut() != null) config.setShowCreateTicketShortcut(request.getShowCreateTicketShortcut());
            if (request.getAllowMarkdownLinks() != null) config.setAllowMarkdownLinks(request.getAllowMarkdownLinks());

            if (StringUtils.hasText(request.getPreferredModel())) {
                String model = request.getPreferredModel().trim();
                if (VALID_MODELS.contains(model)) {
                    config.setPreferredModel(model);
                }
            }
            if (StringUtils.hasText(request.getResponseStyle())) {
                String style = request.getResponseStyle().trim().toUpperCase(Locale.ROOT);
                if (VALID_RESPONSE_STYLES.contains(style)) {
                    config.setResponseStyle(style);
                }
            }
            if (request.getTemperature() != null && Double.isFinite(request.getTemperature())) {
                double clampedTemp = Math.max(0.0, Math.min(0.8, request.getTemperature()));
                config.setTemperature(Math.round(clampedTemp * 100.0) / 100.0);
            }
            if (request.getMaxOutputTokens() != null) {
                int clampedTokens = Math.max(256, Math.min(4096, request.getMaxOutputTokens()));
                config.setMaxOutputTokens(clampedTokens);
            }

            if (request.getBotName() != null) {
                String name = request.getBotName().trim();
                config.setBotName(StringUtils.hasText(name)
                        ? (name.length() > 120 ? name.substring(0, 120) : name)
                        : defaults.getBotName());
            }
            if (request.getBotSubtitle() != null) {
                String subtitle = request.getBotSubtitle().trim();
                config.setBotSubtitle(StringUtils.hasText(subtitle)
                        ? (subtitle.length() > 200 ? subtitle.substring(0, 200) : subtitle)
                        : defaults.getBotSubtitle());
            }
            if (request.getWelcomeMessage() != null) {
                String welcome = request.getWelcomeMessage().trim();
                config.setWelcomeMessage(StringUtils.hasText(welcome) ? welcome : defaults.getWelcomeMessage());
            }
            if (request.getMaintenanceMessage() != null) {
                String maint = request.getMaintenanceMessage().trim();
                config.setMaintenanceMessage(StringUtils.hasText(maint) ? maint : defaults.getMaintenanceMessage());
            }
            if (request.getCustomSystemInstructions() != null) {
                config.setCustomSystemInstructions(request.getCustomSystemInstructions().trim());
            }
        }

        config.setId(ChatbotConfig.SINGLETON_ID);
        config.setUpdatedBy(admin.getUsername());
        config.setUpdatedAt(OffsetDateTime.now());

        ChatbotConfig saved = chatbotConfigRepository != null ? chatbotConfigRepository.save(config) : config;
        return toChatbotConfigDto(saved);
    }

    @Override
    @Transactional
    public ChatbotConfigDto resetChatbotConfig(String currentUsername) {
        User admin = requireAdminUser(currentUsername);
        ChatbotConfig reset = ChatbotConfig.createDefault(admin.getUsername());
        ChatbotConfig saved = chatbotConfigRepository != null ? chatbotConfigRepository.save(reset) : reset;
        return toChatbotConfigDto(saved);
    }

    @Override
    @Transactional
    public ChatbotTurnLogResponse logChatTurn(ChatbotTurnLogRequest request, String currentUsername) {
        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        ChatbotConfig cfg = getChatbotConfigEntity();
        if (!cfg.isEnabled()
                || !cfg.isSaveChatHistory()
                || !isRoleAllowed(cfg, currentUser.getRole())
                || chatbotSessionRepository == null
                || chatbotMessageRepository == null
                || request == null) {
            return ChatbotTurnLogResponse.builder()
                    .sessionId(request != null ? request.getSessionId() : null)
                    .logged(false)
                    .build();
        }

        String userMsg = request.getUserMessage() != null ? request.getUserMessage().trim() : "";
        String botReply = request.getBotReply() != null ? request.getBotReply().trim() : "";
        if (!StringUtils.hasText(userMsg) && !StringUtils.hasText(botReply)) {
            return ChatbotTurnLogResponse.builder()
                    .sessionId(request.getSessionId())
                    .logged(false)
                    .build();
        }

        ChatbotSession session = null;
        if (request.getSessionId() != null) {
            session = chatbotSessionRepository.findByIdAndUserId(request.getSessionId(), currentUser.getId())
                    .orElse(null);
        }
        if (session == null) {
            session = chatbotSessionRepository.save(
                    ChatbotSession.builder()
                            .user(currentUser)
                            .startedAt(OffsetDateTime.now())
                            .build()
            );
        }

        if (StringUtils.hasText(userMsg)) {
            chatbotMessageRepository.save(
                    ChatbotMessage.builder()
                            .session(session)
                            .senderType("USER")
                            .content(userMsg)
                            .build()
            );
        }
        if (StringUtils.hasText(botReply)) {
            chatbotMessageRepository.save(
                    ChatbotMessage.builder()
                            .session(session)
                            .senderType("BOT")
                            .content(botReply)
                            .build()
            );
        }

        return ChatbotTurnLogResponse.builder()
                .sessionId(session.getId())
                .logged(true)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public ChatbotAdminStatsDto getChatbotAdminStats(String currentUsername) {
        requireAdminUser(currentUsername);

        long totalSessions = chatbotSessionRepository != null ? chatbotSessionRepository.count() : 0L;
        long totalMessages = chatbotMessageRepository != null ? chatbotMessageRepository.count() : 0L;
        long totalPublishedArticles = Optional.ofNullable(
                knowledgeBaseRepository.findByStatusOrderByUsefulCountDescViewCountDesc(KnowledgeBaseStatus.PUBLISHED)
        ).orElse(List.of()).size();

        List<ChatbotSessionDto> recentSessionDtos = new ArrayList<>();
        if (chatbotSessionRepository != null && chatbotMessageRepository != null) {
            List<ChatbotSession> sessions = Optional.ofNullable(
                    chatbotSessionRepository.findRecentSessionsWithUser(PageRequest.of(0, 30))
            ).orElse(List.of());

            for (ChatbotSession session : sessions) {
                List<ChatbotMessage> msgs = Optional.ofNullable(
                        chatbotMessageRepository.findBySessionIdOrderByCreatedAtAscIdAsc(session.getId())
                ).orElse(List.of());

                List<ChatbotMessageItemDto> msgDtos = msgs.stream()
                        .map(m -> ChatbotMessageItemDto.builder()
                                .id(m.getId())
                                .senderType(m.getSenderType())
                                .content(m.getContent())
                                .createdAt(m.getCreatedAt())
                                .build())
                        .collect(Collectors.toList());

                OffsetDateTime lastAt = session.getStartedAt();
                String lastPreview = "Chưa có tin nhắn";
                if (!msgs.isEmpty()) {
                    ChatbotMessage firstUserMsg = msgs.stream()
                            .filter(m -> "USER".equalsIgnoreCase(m.getSenderType()))
                            .findFirst()
                            .orElse(msgs.get(msgs.size() - 1));
                    lastPreview = truncateSnippet(firstUserMsg.getContent(), 110);
                    ChatbotMessage lastMsg = msgs.get(msgs.size() - 1);
                    if (lastMsg.getCreatedAt() != null) {
                        lastAt = lastMsg.getCreatedAt();
                    }
                }

                User u = session.getUser();
                recentSessionDtos.add(ChatbotSessionDto.builder()
                        .id(session.getId())
                        .username(u != null ? u.getUsername() : "unknown")
                        .fullName(u != null ? u.getFullName() : "Người dùng")
                        .userRole(u != null && u.getRole() != null ? u.getRole().name() : "CUSTOMER")
                        .startedAt(session.getStartedAt())
                        .lastMessageAt(lastAt)
                        .messageCount(msgDtos.size())
                        .lastPreview(lastPreview)
                        .messages(msgDtos)
                        .build());
            }
        }

        return ChatbotAdminStatsDto.builder()
                .totalSessions(totalSessions)
                .totalMessages(totalMessages)
                .totalPublishedArticles(totalPublishedArticles)
                .recentSessions(recentSessionDtos)
                .build();
    }

    @Override
    @Transactional
    public void deleteChatbotSession(Long sessionId, String currentUsername) {
        requireAdminUser(currentUsername);
        if (chatbotSessionRepository == null) {
            return;
        }
        ChatbotSession session = chatbotSessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Phiên hội thoại Chatbot", "id", sessionId));
        chatbotSessionRepository.delete(session);
    }

    @Override
    @Transactional
    public void clearAllChatbotSessions(String currentUsername) {
        requireAdminUser(currentUsername);
        if (chatbotSessionRepository != null) {
            chatbotSessionRepository.deleteAll();
        }
    }

    @Override
    @Transactional(readOnly = true)
    public ChatbotContextResponse getLiveContext(String currentUsername, String query) {
        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        ChatbotConfig cfg = getChatbotConfigEntity();
        ChatbotConfigDto cfgDto = toChatbotConfigDto(cfg);
        String callerRoleName = currentUser.getRole() != null ? currentUser.getRole().name() : UserRole.CUSTOMER.name();
        String callerDeptName = currentUser.getDepartment() != null ? currentUser.getDepartment().getName() : "Chưa gán phòng ban";

        // Enforce Master Switch & Per-Role Chatbot Permission Gate
        if (!cfg.isEnabled() || !isRoleAllowed(cfg, currentUser.getRole())) {
            return ChatbotContextResponse.builder()
                    .currentUsername(currentUser.getUsername())
                    .currentFullName(currentUser.getFullName())
                    .currentRole(callerRoleName)
                    .currentDepartment(callerDeptName)
                    .totalScopedTickets(0L)
                    .openTickets(0L)
                    .inProgressTickets(0L)
                    .waitingUserTickets(0L)
                    .resolvedTickets(0L)
                    .slaBreachedTickets(0L)
                    .unassignedNewTickets(0L)
                    .myAssignedActiveTickets(0L)
                    .departments(List.of())
                    .categories(List.of())
                    .slaPolicies(List.of())
                    .recentTickets(List.of())
                    .knowledgeArticles(List.of())
                    .internalKbMatched(false)
                    .externalReferences(List.of())
                    .config(cfgDto)
                    .build();
        }

        boolean isCustomer = currentUser.getRole() == UserRole.CUSTOMER;
        boolean isAgent = currentUser.getRole() == UserRole.AGENT;
        String safeQuery = query != null ? query.trim() : "";
        List<String> queryTokens = extractTokens(safeQuery);

        long totalScopedTickets = 0L;
        long openTickets = 0L;
        long inProgressTickets = 0L;
        long waitingUserTickets = 0L;
        long resolvedTickets = 0L;
        long slaBreachedTickets = 0L;
        long unassignedNewTickets = 0L;
        long myAssignedActiveTickets = 0L;
        List<ChatbotTicketSummaryDto> recentTicketDtos = List.of();

        // 1. Enforce Database Read Permission (Tickets & Comments)
        if (cfg.isAllowReadDatabase()) {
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

            if (!queryTokens.isEmpty()) {
                candidateTickets.sort(Comparator.comparingInt((Ticket t) -> scoreTicket(t, queryTokens)).reversed());
            }

            recentTicketDtos = candidateTickets.stream()
                    .limit(12)
                    .map(this::toTicketSummaryDto)
                    .collect(Collectors.toList());
        }

        // 2. Enforce SLA Policies, Departments & Categories Catalog Read Permission
        List<String> deptNames = List.of();
        List<String> catNames = List.of();
        List<ChatbotSlaSummaryDto> slaDtos = List.of();
        if (cfg.isAllowReadSlaCatalog()) {
            deptNames = Optional.ofNullable(departmentRepository.findByIsActiveTrue())
                    .orElse(List.of())
                    .stream()
                    .map(Department::getName)
                    .filter(StringUtils::hasText)
                    .collect(Collectors.toList());

            catNames = Optional.ofNullable(categoryRepository.findByIsActiveTrue())
                    .orElse(List.of())
                    .stream()
                    .map(c -> c.getDepartment() != null
                            ? c.getName() + " (" + c.getDepartment().getName() + ")"
                            : c.getName())
                    .filter(StringUtils::hasText)
                    .collect(Collectors.toList());

            slaDtos = Optional.ofNullable(slaPolicyRepository.findByIsActiveTrue())
                    .orElse(List.of())
                    .stream()
                    .map(this::toSlaSummaryDto)
                    .collect(Collectors.toList());
        }

        // 3. Enforce Internal Knowledge Base Read Permission
        boolean internalKbMatched = false;
        List<KnowledgeArticleDto> articleDtos = List.of();
        if (cfg.isAllowReadKnowledgeBase()) {
            List<KnowledgeBase> publishedEntities = Optional.ofNullable(
                    knowledgeBaseRepository.findByStatusOrderByUsefulCountDescViewCountDesc(KnowledgeBaseStatus.PUBLISHED)
            ).orElse(List.of());

            int maxInternalKbScore = 0;
            if (!queryTokens.isEmpty()) {
                for (KnowledgeBase kb : publishedEntities) {
                    maxInternalKbScore = Math.max(maxInternalKbScore, scoreArticle(kb, queryTokens));
                }
            }
            internalKbMatched = maxInternalKbScore >= STRONG_INTERNAL_KB_SCORE;

            articleDtos = publishedEntities.stream()
                    .sorted(queryTokens.isEmpty()
                            ? (a, b) -> 0
                            : Comparator.comparingInt((KnowledgeBase kb) -> scoreArticle(kb, queryTokens)).reversed())
                    .limit(15)
                    .map(this::toKnowledgeArticleDto)
                    .collect(Collectors.toList());
        }

        // 4. Enforce External Technical Search Permission
        List<ExternalReferenceDto> externalRefs = List.of();
        if (cfg.isAllowExternalSearch() && shouldSearchExternalKnowledge(safeQuery, queryTokens, internalKbMatched)) {
            externalRefs = searchExternalTechnicalKnowledge(safeQuery);
        }

        return ChatbotContextResponse.builder()
                .currentUsername(currentUser.getUsername())
                .currentFullName(currentUser.getFullName())
                .currentRole(callerRoleName)
                .currentDepartment(callerDeptName)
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
                .config(cfgDto)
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

    private ChatbotConfig getChatbotConfigEntity() {
        if (chatbotConfigRepository == null) {
            return ChatbotConfig.createDefault("system");
        }
        return Optional.ofNullable(chatbotConfigRepository.findById(ChatbotConfig.SINGLETON_ID))
                .orElse(Optional.empty())
                .orElseGet(() -> ChatbotConfig.createDefault("system"));
    }

    private boolean isRoleAllowed(ChatbotConfig cfg, UserRole role) {
        if (role == null) {
            return cfg.isAllowCustomerRole();
        }
        return switch (role) {
            case ADMIN -> cfg.isAllowAdminRole();
            case MANAGER -> cfg.isAllowManagerRole();
            case AGENT -> cfg.isAllowAgentRole();
            case CUSTOMER -> cfg.isAllowCustomerRole();
        };
    }

    private ChatbotConfigDto toChatbotConfigDto(ChatbotConfig c) {
        return ChatbotConfigDto.builder()
                .enabled(c.isEnabled())
                .hiddenWhenDisabled(c.isHiddenWhenDisabled())
                .allowReadDatabase(c.isAllowReadDatabase())
                .allowReadSlaCatalog(c.isAllowReadSlaCatalog())
                .allowReadKnowledgeBase(c.isAllowReadKnowledgeBase())
                .allowExternalSearch(c.isAllowExternalSearch())
                .allowDeepReasoning(c.isAllowDeepReasoning())
                .requireProblemVerification(c.isRequireProblemVerification())
                .saveChatHistory(c.isSaveChatHistory())
                .allowCustomerRole(c.isAllowCustomerRole())
                .allowAgentRole(c.isAllowAgentRole())
                .allowManagerRole(c.isAllowManagerRole())
                .allowAdminRole(c.isAllowAdminRole())
                .showQuickSuggestions(c.isShowQuickSuggestions())
                .defaultSuggestionsMode(c.getDefaultSuggestionsMode())
                .showCreateTicketShortcut(c.isShowCreateTicketShortcut())
                .allowMarkdownLinks(c.isAllowMarkdownLinks())
                .preferredModel(c.getPreferredModel())
                .responseStyle(c.getResponseStyle())
                .temperature(c.getTemperature())
                .maxOutputTokens(c.getMaxOutputTokens())
                .botName(c.getBotName())
                .botSubtitle(c.getBotSubtitle())
                .welcomeMessage(c.getWelcomeMessage())
                .maintenanceMessage(c.getMaintenanceMessage())
                .customSystemInstructions(c.getCustomSystemInstructions())
                .updatedBy(c.getUpdatedBy())
                .updatedAt(c.getUpdatedAt())
                .build();
    }

    private User requireAdminUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", username));
        if (user.getRole() != UserRole.ADMIN) {
            throw new ForbiddenException("Chỉ Quản trị viên Hệ thống (ADMIN) mới có quyền cấu hình Chatbot AI");
        }
        return user;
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
