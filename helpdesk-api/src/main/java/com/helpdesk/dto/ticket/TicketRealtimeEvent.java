package com.helpdesk.dto.ticket;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TicketRealtimeEvent {
    private String eventType; // COMMENT_ADDED, TICKET_UPDATED, CONNECTED
    private Long ticketId;
    private String ticketNumber;
    private TicketCommentResponse comment;
    private TicketResponse ticket;
    private OffsetDateTime timestamp;
}
