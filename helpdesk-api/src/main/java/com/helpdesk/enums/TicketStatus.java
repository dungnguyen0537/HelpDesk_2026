package com.helpdesk.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum TicketStatus {
    NEW,
    ASSIGNED,
    IN_PROGRESS,
    PENDING,
    RESOLVED,
    CLOSED,
    CANCELLED;

    @JsonCreator
    public static TicketStatus fromValue(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim().toUpperCase();
        if ("WAITING_USER".equals(normalized)) {
            return PENDING;
        }
        return TicketStatus.valueOf(normalized);
    }
}
