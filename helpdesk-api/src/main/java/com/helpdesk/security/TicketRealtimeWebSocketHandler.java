package com.helpdesk.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.helpdesk.entity.User;
import com.helpdesk.service.TicketRealtimeService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class TicketRealtimeWebSocketHandler extends TextWebSocketHandler {

    private final JwtTokenProvider jwtTokenProvider;
    private final TicketRealtimeService ticketRealtimeService;
    private final ObjectMapper objectMapper;

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        JsonNode node = objectMapper.readTree(message.getPayload());
        String type = node.path("type").asText("");

        if ("PING".equalsIgnoreCase(type)) {
            synchronized (session) {
                session.sendMessage(new TextMessage("{\"eventType\":\"PONG\"}"));
            }
            return;
        }

        if ("SUBSCRIBE".equalsIgnoreCase(type)) {
            String token = node.path("token").asText("");
            long ticketId = node.path("ticketId").asLong(-1L);

            if (!StringUtils.hasText(token)
                    || ticketId <= 0
                    || !jwtTokenProvider.validateToken(token)
                    || jwtTokenProvider.isRefreshToken(token)) {
                session.close(CloseStatus.POLICY_VIOLATION);
                return;
            }

            try {
                String username = jwtTokenProvider.getUsernameFromJWT(token);
                User user = ticketRealtimeService.validateTicketSubscription(ticketId, username);
                ticketRealtimeService.registerWebSocket(ticketId, session, user);

                String ack = objectMapper.writeValueAsString(Map.of(
                        "eventType", "CONNECTED",
                        "ticketId", ticketId
                ));
                synchronized (session) {
                    session.sendMessage(new TextMessage(ack));
                }
            } catch (Exception ex) {
                session.close(CloseStatus.POLICY_VIOLATION);
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        ticketRealtimeService.unregisterWebSocket(session);
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        ticketRealtimeService.unregisterWebSocket(session);
    }
}
