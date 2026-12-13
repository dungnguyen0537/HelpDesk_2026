package com.helpdesk.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.helpdesk.dto.ticket.TicketCommentResponse;
import com.helpdesk.dto.ticket.TicketRealtimeEvent;
import com.helpdesk.dto.ticket.TicketResponse;
import com.helpdesk.entity.Ticket;
import com.helpdesk.entity.User;
import com.helpdesk.enums.UserRole;
import com.helpdesk.exception.ForbiddenException;
import com.helpdesk.exception.ResourceNotFoundException;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
@RequiredArgsConstructor
public class TicketRealtimeService {

    private static final Logger log = LoggerFactory.getLogger(TicketRealtimeService.class);
    private static final long SSE_TIMEOUT_MS = 30 * 60 * 1000L; // 30 minutes

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    private record SseSubscriber(SseEmitter emitter, Long userId, UserRole role) {}
    private record WsSubscriber(WebSocketSession session, Long userId, UserRole role) {}

    private final Map<Long, CopyOnWriteArrayList<SseSubscriber>> sseSubscribers = new ConcurrentHashMap<>();
    private final Map<Long, CopyOnWriteArrayList<WsSubscriber>> wsSubscribers = new ConcurrentHashMap<>();

    public User validateTicketSubscription(Long ticketId, String username) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", ticketId));
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", username));

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new ForbiddenException("Tài khoản đã bị vô hiệu hóa");
        }
        if (user.getRole() == UserRole.CUSTOMER) {
            if (ticket.getCreator() == null || !ticket.getCreator().getId().equals(user.getId())) {
                throw new ForbiddenException("Bạn không có quyền theo dõi luồng trao đổi của ticket này");
            }
        } else if (user.getRole() == UserRole.AGENT) {
            if (ticket.getAssignee() == null || !ticket.getAssignee().getId().equals(user.getId())) {
                throw new ForbiddenException("Nhân viên phụ trách chỉ được theo dõi luồng trao đổi của phiếu được phân công cho mình");
            }
        }
        return user;
    }

    public SseEmitter subscribeSse(Long ticketId, String username) {
        User user = validateTicketSubscription(ticketId, username);
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        SseSubscriber sub = new SseSubscriber(emitter, user.getId(), user.getRole());

        CopyOnWriteArrayList<SseSubscriber> list =
                sseSubscribers.computeIfAbsent(ticketId, k -> new CopyOnWriteArrayList<>());
        list.add(sub);

        Runnable cleanup = () -> removeSseSubscriber(ticketId, sub);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(e -> cleanup.run());

        try {
            TicketRealtimeEvent connected = TicketRealtimeEvent.builder()
                    .eventType("CONNECTED")
                    .ticketId(ticketId)
                    .timestamp(OffsetDateTime.now())
                    .build();
            emitter.send(SseEmitter.event()
                    .name("ticket-event")
                    .data(connected, MediaType.APPLICATION_JSON));
        } catch (IOException ex) {
            cleanup.run();
        }

        return emitter;
    }

    public void registerWebSocket(Long ticketId, WebSocketSession session, User user) {
        unregisterWebSocket(session);
        WsSubscriber sub = new WsSubscriber(session, user.getId(), user.getRole());
        wsSubscribers.computeIfAbsent(ticketId, k -> new CopyOnWriteArrayList<>()).add(sub);
        session.getAttributes().put("subscribedTicketId", ticketId);
    }

    public void unregisterWebSocket(WebSocketSession session) {
        Object existingId = session.getAttributes().get("subscribedTicketId");
        if (existingId instanceof Long ticketId) {
            List<WsSubscriber> list = wsSubscribers.get(ticketId);
            if (list != null) {
                list.removeIf(sub -> sub.session().getId().equals(session.getId()));
                if (list.isEmpty()) {
                    wsSubscribers.remove(ticketId);
                }
            }
        }
    }

    public void broadcastCommentAdded(Long ticketId, String ticketNumber, TicketCommentResponse comment) {
        if (ticketId == null || comment == null) {
            return;
        }
        boolean internalOnly = Boolean.TRUE.equals(comment.getIsInternal());
        TicketRealtimeEvent event = TicketRealtimeEvent.builder()
                .eventType("COMMENT_ADDED")
                .ticketId(ticketId)
                .ticketNumber(ticketNumber)
                .comment(comment)
                .timestamp(OffsetDateTime.now())
                .build();
        dispatchEvent(ticketId, event, internalOnly);
    }

    public void broadcastTicketUpdated(TicketResponse ticket) {
        if (ticket == null || ticket.getId() == null) {
            return;
        }
        TicketRealtimeEvent event = TicketRealtimeEvent.builder()
                .eventType("TICKET_UPDATED")
                .ticketId(ticket.getId())
                .ticketNumber(ticket.getTicketNumber())
                .ticket(ticket)
                .timestamp(OffsetDateTime.now())
                .build();
        dispatchEvent(ticket.getId(), event, false);
    }

    private void dispatchEvent(Long ticketId, TicketRealtimeEvent event, boolean staffOnly) {
        // 1. Dispatch to SSE subscribers
        List<SseSubscriber> sseList = sseSubscribers.get(ticketId);
        if (sseList != null && !sseList.isEmpty()) {
            for (SseSubscriber sub : sseList) {
                if (staffOnly && sub.role() == UserRole.CUSTOMER) {
                    continue;
                }
                try {
                    sub.emitter().send(SseEmitter.event()
                            .name("ticket-event")
                            .data(event, MediaType.APPLICATION_JSON));
                } catch (Exception ex) {
                    removeSseSubscriber(ticketId, sub);
                }
            }
        }

        // 2. Dispatch to WebSocket subscribers
        List<WsSubscriber> wsList = wsSubscribers.get(ticketId);
        if (wsList != null && !wsList.isEmpty()) {
            String jsonPayload;
            try {
                jsonPayload = objectMapper.writeValueAsString(event);
            } catch (Exception ex) {
                log.warn("Failed to serialize TicketRealtimeEvent: {}", ex.getMessage());
                return;
            }
            TextMessage textMessage = new TextMessage(jsonPayload);
            for (WsSubscriber sub : wsList) {
                if (staffOnly && sub.role() == UserRole.CUSTOMER) {
                    continue;
                }
                WebSocketSession session = sub.session();
                if (!session.isOpen()) {
                    unregisterWebSocket(session);
                    continue;
                }
                try {
                    synchronized (session) {
                        session.sendMessage(textMessage);
                    }
                } catch (Exception ex) {
                    unregisterWebSocket(session);
                }
            }
        }
    }

    @Scheduled(fixedRate = 25000)
    public void sendKeepAliveHeartbeats() {
        for (Map.Entry<Long, CopyOnWriteArrayList<SseSubscriber>> entry : sseSubscribers.entrySet()) {
            Long ticketId = entry.getKey();
            for (SseSubscriber sub : entry.getValue()) {
                try {
                    sub.emitter().send(SseEmitter.event().comment("keepalive"));
                } catch (Exception ex) {
                    removeSseSubscriber(ticketId, sub);
                }
            }
        }
    }

    private void removeSseSubscriber(Long ticketId, SseSubscriber sub) {
        List<SseSubscriber> list = sseSubscribers.get(ticketId);
        if (list != null) {
            list.remove(sub);
            if (list.isEmpty()) {
                sseSubscribers.remove(ticketId);
            }
        }
    }
}
