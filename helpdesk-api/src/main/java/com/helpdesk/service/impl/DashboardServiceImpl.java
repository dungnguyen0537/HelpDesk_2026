package com.helpdesk.service.impl;

import com.helpdesk.dto.dashboard.DashboardStatisticsResponse;
import com.helpdesk.entity.Ticket;
import com.helpdesk.entity.User;
import com.helpdesk.enums.TicketStatus;
import com.helpdesk.enums.UserRole;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import com.helpdesk.service.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class DashboardServiceImpl implements DashboardService {

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public DashboardStatisticsResponse getStatistics() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getAuthorities() != null
                && auth.getAuthorities().stream().anyMatch(a -> "ROLE_AGENT".equals(a.getAuthority()))) {
            Optional<User> agentOpt = userRepository.findByUsername(auth.getName());
            if (agentOpt.isPresent()) {
                return buildAgentScopedStatistics(agentOpt.get().getId());
            }
        }

        long totalTickets = ticketRepository.count();
        long pendingTickets = ticketRepository.countByStatusIn(
                List.of(TicketStatus.NEW, TicketStatus.ASSIGNED, TicketStatus.PENDING)
        );
        long inProgressTickets = ticketRepository.countByStatus(TicketStatus.IN_PROGRESS);
        long resolvedTickets = ticketRepository.countByStatus(TicketStatus.RESOLVED);
        long closedTickets = ticketRepository.countByStatus(TicketStatus.CLOSED);
        long urgentTickets = ticketRepository.countByPriorityCode("URGENT");
        long highPriorityTickets = ticketRepository.countByPriorityCode("HIGH");
        long breachedTickets = ticketRepository.countBreachedTickets();

        long totalUsers = userRepository.count();
        long totalAgents = userRepository.countByRole(UserRole.AGENT);

        Map<String, Long> statusMap = new HashMap<>();
        List<Object[]> statusCounts = ticketRepository.countTicketsGroupedByStatus();
        if (statusCounts != null) {
            for (Object[] row : statusCounts) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    statusMap.merge(row[0].toString(), ((Number) row[1]).longValue(), Long::sum);
                }
            }
        }

        Map<String, Long> priorityMap = new HashMap<>();
        List<Object[]> priorityCounts = ticketRepository.countTicketsGroupedByPriority();
        if (priorityCounts != null) {
            for (Object[] row : priorityCounts) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    priorityMap.merge(row[0].toString(), ((Number) row[1]).longValue(), Long::sum);
                }
            }
        }

        Map<String, Long> categoryMap = new HashMap<>();
        List<Object[]> categoryCounts = ticketRepository.countTicketsGroupedByCategory();
        if (categoryCounts != null) {
            for (Object[] row : categoryCounts) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    categoryMap.merge(row[0].toString(), ((Number) row[1]).longValue(), Long::sum);
                }
            }
        }

        return DashboardStatisticsResponse.builder()
                .totalTickets(totalTickets)
                .pendingTickets(pendingTickets)
                .inProgressTickets(inProgressTickets)
                .resolvedTickets(resolvedTickets)
                .closedTickets(closedTickets)
                .urgentTickets(urgentTickets)
                .highPriorityTickets(highPriorityTickets)
                .breachedTickets(breachedTickets)
                .totalUsers(totalUsers)
                .totalAgents(totalAgents)
                .ticketsByStatus(statusMap)
                .ticketsByPriority(priorityMap)
                .ticketsByCategory(categoryMap)
                .build();
    }

    private DashboardStatisticsResponse buildAgentScopedStatistics(Long agentId) {
        Page<Ticket> page = ticketRepository.findByAssigneeId(agentId, Pageable.unpaged());
        List<Ticket> assigned = (page != null && page.getContent() != null) ? page.getContent() : List.of();

        long totalTickets = assigned.size();
        long pendingTickets = assigned.stream()
                .filter(t -> t.getStatus() == TicketStatus.ASSIGNED || t.getStatus() == TicketStatus.PENDING)
                .count();
        long inProgressTickets = assigned.stream().filter(t -> t.getStatus() == TicketStatus.IN_PROGRESS).count();
        long resolvedTickets = assigned.stream().filter(t -> t.getStatus() == TicketStatus.RESOLVED).count();
        long closedTickets = assigned.stream().filter(t -> t.getStatus() == TicketStatus.CLOSED).count();
        long urgentTickets = assigned.stream()
                .filter(t -> t.getPriority() != null && "URGENT".equalsIgnoreCase(t.getPriority().getCode()))
                .count();
        long highPriorityTickets = assigned.stream()
                .filter(t -> t.getPriority() != null && "HIGH".equalsIgnoreCase(t.getPriority().getCode()))
                .count();
        long breachedTickets = assigned.stream()
                .filter(t -> Boolean.TRUE.equals(t.getSlaResolutionBreached()) || Boolean.TRUE.equals(t.getSlaResponseBreached()))
                .count();

        Map<String, Long> statusMap = new HashMap<>();
        Map<String, Long> priorityMap = new HashMap<>();
        Map<String, Long> categoryMap = new HashMap<>();

        for (Ticket t : assigned) {
            if (t.getStatus() != null) {
                statusMap.merge(t.getStatus().name(), 1L, Long::sum);
            }
            String prioName = (t.getPriority() != null && t.getPriority().getName() != null)
                    ? t.getPriority().getName()
                    : "Chưa phân loại";
            priorityMap.merge(prioName, 1L, Long::sum);
            String catName = (t.getCategory() != null && t.getCategory().getName() != null)
                    ? t.getCategory().getName()
                    : "Chưa phân loại";
            categoryMap.merge(catName, 1L, Long::sum);
        }

        return DashboardStatisticsResponse.builder()
                .totalTickets(totalTickets)
                .pendingTickets(pendingTickets)
                .inProgressTickets(inProgressTickets)
                .resolvedTickets(resolvedTickets)
                .closedTickets(closedTickets)
                .urgentTickets(urgentTickets)
                .highPriorityTickets(highPriorityTickets)
                .breachedTickets(breachedTickets)
                .totalUsers(0L)
                .totalAgents(1L)
                .ticketsByStatus(statusMap)
                .ticketsByPriority(priorityMap)
                .ticketsByCategory(categoryMap)
                .build();
    }
}
