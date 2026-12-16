package com.helpdesk.service.impl;

import com.helpdesk.dto.ticket.AssignTicketRequest;
import com.helpdesk.dto.ticket.CreateTicketRequest;
import com.helpdesk.dto.ticket.TicketCommentRequest;
import com.helpdesk.dto.ticket.TicketCommentResponse;
import com.helpdesk.dto.ticket.TicketFilterCriteria;
import com.helpdesk.dto.ticket.TicketResponse;
import com.helpdesk.dto.ticket.UpdateTicketPriorityRequest;
import com.helpdesk.dto.ticket.UpdateTicketStatusRequest;
import com.helpdesk.entity.AgentProfile;
import com.helpdesk.entity.Category;
import com.helpdesk.entity.Department;
import com.helpdesk.entity.Priority;
import com.helpdesk.entity.SlaPolicy;
import com.helpdesk.entity.Ticket;
import com.helpdesk.entity.TicketComment;
import com.helpdesk.entity.TicketHistory;
import com.helpdesk.entity.User;
import com.helpdesk.enums.TicketHistoryAction;
import com.helpdesk.enums.TicketStatus;
import com.helpdesk.enums.UserRole;
import com.helpdesk.exception.BadRequestException;
import com.helpdesk.exception.ForbiddenException;
import com.helpdesk.exception.ResourceNotFoundException;
import com.helpdesk.repository.AgentProfileRepository;
import com.helpdesk.repository.CategoryRepository;
import com.helpdesk.repository.DepartmentRepository;
import com.helpdesk.repository.PriorityRepository;
import com.helpdesk.repository.SlaPolicyRepository;
import com.helpdesk.repository.TicketCommentRepository;
import com.helpdesk.repository.TicketHistoryRepository;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import com.helpdesk.service.TicketRealtimeService;
import com.helpdesk.service.TicketService;
import com.helpdesk.util.DtoMapper;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TicketServiceImpl implements TicketService {

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final CategoryRepository categoryRepository;
    private final PriorityRepository priorityRepository;
    private final SlaPolicyRepository slaPolicyRepository;
    private final TicketCommentRepository ticketCommentRepository;
    private final TicketHistoryRepository ticketHistoryRepository;
    private final AgentProfileRepository agentProfileRepository;
    private final TicketRealtimeService ticketRealtimeService;

    @Override
    @Transactional
    public TicketResponse createTicket(CreateTicketRequest request, String currentUsername) {
        User creator = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        Category category = categoryRepository.findById(request.getCategoryId())
                .or(() -> categoryRepository.findByIsActiveTrue().stream().findFirst())
                .orElseThrow(() -> new ResourceNotFoundException("Danh mục", "id", request.getCategoryId()));

        Priority priority = priorityRepository.findById(request.getPriorityId())
                .orElseThrow(() -> new ResourceNotFoundException("Mức độ ưu tiên", "id", request.getPriorityId()));

        Department department = null;
        if (request.getDepartmentId() != null) {
            department = departmentRepository.findById(request.getDepartmentId())
                    .orElse(category.getDepartment());
        } else if (category.getDepartment() != null) {
            department = category.getDepartment();
        }

        // Determine SLA policy
        SlaPolicy slaPolicy = slaPolicyRepository.findByCategoryAndPriority(category, priority)
                .or(() -> slaPolicyRepository.findByPriorityAndCategoryIsNull(priority))
                .or(() -> slaPolicyRepository.findFirstByPriorityAndIsActiveTrueOrderByIdAsc(priority))
                .orElse(null);

        OffsetDateTime now = OffsetDateTime.now();
        int responseMinutes = (slaPolicy != null && slaPolicy.getFirstResponseTimeMinutes() != null && slaPolicy.getFirstResponseTimeMinutes() > 0)
                ? slaPolicy.getFirstResponseTimeMinutes()
                : defaultFirstResponseMinutes(priority.getCode());
        int resolutionMinutes = (slaPolicy != null && slaPolicy.getResolutionTimeMinutes() != null && slaPolicy.getResolutionTimeMinutes() > 0)
                ? slaPolicy.getResolutionTimeMinutes()
                : defaultResolutionMinutes(priority.getCode());
        OffsetDateTime responseDeadline = now.plusMinutes(responseMinutes);
        OffsetDateTime resolutionDeadline = now.plusMinutes(resolutionMinutes);

        String ticketNumber = generateTicketNumber();

        Ticket ticket = Ticket.builder()
                .ticketNumber(ticketNumber)
                .title(request.getTitle())
                .description(request.getDescription())
                .status(TicketStatus.NEW)
                .creator(creator)
                .department(department)
                .category(category)
                .priority(priority)
                .slaPolicy(slaPolicy)
                .slaResponseDeadline(responseDeadline)
                .slaResolutionDeadline(resolutionDeadline)
                .slaResponseBreached(false)
                .slaResolutionBreached(false)
                .build();

        Ticket savedTicket = ticketRepository.save(ticket);

        // Record history
        TicketHistory history = TicketHistory.builder()
                .ticket(savedTicket)
                .changedBy(creator)
                .fieldName("status")
                .oldValue(null)
                .newValue(TicketStatus.NEW.name())
                .action(TicketHistoryAction.CREATED)
                .build();
        ticketHistoryRepository.save(history);

        return DtoMapper.toTicketResponse(savedTicket);
    }

    @Override
    @Transactional(readOnly = true)
    public TicketResponse getTicketById(Long id, String currentUsername) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", id));

        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        validateAccess(ticket, currentUser);

        return DtoMapper.toTicketResponse(ticket);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<TicketResponse> getAllTickets(TicketFilterCriteria criteria, Pageable pageable, String currentUsername) {
        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        // Use custom pageable if criteria has paging specified and pageable is default
        Pageable effectivePageable = pageable;
        if (criteria != null) {
            int safePage = Math.max(0, criteria.getPage());
            int safeSize = Math.min(Math.max(1, criteria.getSize()), 100);
            String requestedSort = StringUtils.hasText(criteria.getSortBy()) ? criteria.getSortBy().trim() : "createdAt";
            List<String> allowedSortFields = List.of("createdAt", "updatedAt", "status", "ticketNumber", "slaResolutionDeadline", "id");
            String safeSortBy = allowedSortFields.contains(requestedSort) ? requestedSort : "createdAt";
            Sort sort = Sort.by(
                    "ASC".equalsIgnoreCase(criteria.getSortDirection()) ? Sort.Direction.ASC : Sort.Direction.DESC,
                    safeSortBy
            );
            effectivePageable = PageRequest.of(safePage, safeSize, sort);
        }

        Specification<Ticket> spec = createTicketSpecification(criteria, currentUser);
        Page<Ticket> page = ticketRepository.findAll(spec, effectivePageable);

        return page.map(DtoMapper::toTicketResponse);
    }

    @Override
    @Transactional
    public TicketResponse updateStatus(Long id, UpdateTicketStatusRequest request, String currentUsername) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", id));

        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        // Role check:
        // - CUSTOMER: can only cancel own ticket if NEW/ASSIGNED, or close/reopen if RESOLVED
        // - AGENT: ONLY the assigned AGENT can transition to IN_PROGRESS / PENDING / RESOLVED
        // - MANAGER / ADMIN: strictly forbidden from accepting or resolving tickets
        if (currentUser.getRole() == UserRole.CUSTOMER) {
            if (ticket.getCreator() == null || !ticket.getCreator().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("Bạn không có quyền cập nhật ticket này");
            }
            if (request.getStatus() == TicketStatus.CANCELLED) {
                if (ticket.getStatus() != TicketStatus.NEW && ticket.getStatus() != TicketStatus.ASSIGNED) {
                    throw new BadRequestException("Chỉ có thể hủy phiếu khi chưa có kỹ thuật viên tiếp nhận xử lý");
                }
            } else if (request.getStatus() == TicketStatus.CLOSED || request.getStatus() == TicketStatus.IN_PROGRESS) {
                if (ticket.getStatus() != TicketStatus.RESOLVED) {
                    throw new BadRequestException("Chỉ có thể đóng hoặc mở lại phiếu khi phiếu đang ở trạng thái Đã giải quyết");
                }
            } else {
                throw new ForbiddenException("Khách hàng chỉ có quyền hủy, xác nhận đóng hoặc mở lại phiếu của mình");
            }
        } else if (currentUser.getRole() == UserRole.AGENT) {
            validateAccess(ticket, currentUser);
            if (ticket.getStatus() == TicketStatus.CLOSED || ticket.getStatus() == TicketStatus.CANCELLED) {
                throw new BadRequestException("Phiếu đã đóng hoặc đã hủy, không thể thay đổi trạng thái xử lý");
            }
            TicketStatus requestedStatus = request.getStatus();
            if (requestedStatus != TicketStatus.IN_PROGRESS
                    && requestedStatus != TicketStatus.PENDING
                    && requestedStatus != TicketStatus.RESOLVED) {
                throw new ForbiddenException("Kỹ thuật viên chỉ có quyền tiếp nhận (IN_PROGRESS), tạm dừng chờ phản hồi (PENDING) hoặc đánh dấu đã giải quyết (RESOLVED) phiếu được giao");
            }
        } else {
            throw new ForbiddenException("Quản lý và Quản trị viên không được tiếp nhận hoặc giải quyết phiếu — chỉ Kỹ thuật viên (AGENT) đang được phân công mới được chuyển trạng thái xử lý");
        }

        TicketStatus oldStatus = ticket.getStatus();
        TicketStatus newStatus = request.getStatus();

        if (oldStatus != newStatus) {
            boolean isCustomerReopen = currentUser.getRole() == UserRole.CUSTOMER
                    && oldStatus == TicketStatus.RESOLVED
                    && newStatus == TicketStatus.IN_PROGRESS;
            long priorReopens = 0;
            if (isCustomerReopen) {
                List<TicketHistory> existingHistories = ticketHistoryRepository.findByTicketIdOrderByCreatedAtDesc(ticket.getId());
                if (existingHistories != null) {
                    priorReopens = existingHistories.stream()
                            .filter(h -> "status".equals(h.getFieldName())
                                    && TicketStatus.RESOLVED.name().equals(h.getOldValue())
                                    && TicketStatus.IN_PROGRESS.name().equals(h.getNewValue()))
                            .count();
                }
            }

            ticket.setStatus(newStatus);
            OffsetDateTime now = OffsetDateTime.now();

            boolean wasTerminal = oldStatus == TicketStatus.RESOLVED || oldStatus == TicketStatus.CLOSED || oldStatus == TicketStatus.CANCELLED;
            boolean isTerminal = newStatus == TicketStatus.RESOLVED || newStatus == TicketStatus.CLOSED || newStatus == TicketStatus.CANCELLED;

            if (newStatus == TicketStatus.RESOLVED) {
                if (ticket.getFirstRespondedAt() == null) {
                    ticket.setFirstRespondedAt(now);
                    if (ticket.getSlaResponseDeadline() != null && now.isAfter(ticket.getSlaResponseDeadline())) {
                        ticket.setSlaResponseBreached(true);
                    }
                }
                ticket.setResolvedAt(now);
                if (StringUtils.hasText(request.getSolutionNote())) {
                    ticket.setSolution(request.getSolutionNote().trim());
                }
                if (ticket.getSlaResolutionDeadline() != null && now.isAfter(ticket.getSlaResolutionDeadline())) {
                    ticket.setSlaResolutionBreached(true);
                }
            } else if (newStatus == TicketStatus.CLOSED && ticket.getClosedAt() == null) {
                ticket.setClosedAt(now);
            } else if (newStatus == TicketStatus.IN_PROGRESS) {
                if (oldStatus == TicketStatus.RESOLVED || oldStatus == TicketStatus.CLOSED) {
                    ticket.setResolvedAt(null);
                }
                if (ticket.getFirstRespondedAt() == null) {
                    ticket.setFirstRespondedAt(now);
                    if (ticket.getSlaResponseDeadline() != null && now.isAfter(ticket.getSlaResponseDeadline())) {
                        ticket.setSlaResponseBreached(true);
                    }
                }
            }

            // Adjust agent active ticket workload when entering/leaving terminal statuses
            if (ticket.getAssignee() != null && wasTerminal != isTerminal) {
                agentProfileRepository.findByUserId(ticket.getAssignee().getId()).ifPresent(profile -> {
                    int currentCount = profile.getCurrentTicketCount() != null ? profile.getCurrentTicketCount() : 0;
                    profile.setCurrentTicketCount(isTerminal ? Math.max(0, currentCount - 1) : currentCount + 1);
                    agentProfileRepository.save(profile);
                });
            }

            // Save history
            TicketHistory history = TicketHistory.builder()
                    .ticket(ticket)
                    .changedBy(currentUser)
                    .fieldName("status")
                    .oldValue(oldStatus.name())
                    .newValue(newStatus.name())
                    .action(TicketHistoryAction.STATUS_CHANGED)
                    .build();
            ticketHistoryRepository.save(history);

            // Automatic P1 (URGENT) escalation on 3rd customer reopen
            if (isCustomerReopen && (priorReopens + 1) >= 3) {
                priorityRepository.findByCodeIgnoreCase("URGENT").ifPresent(urgentPriority -> {
                    Priority prevPriority = ticket.getPriority();
                    String prevCode = prevPriority != null ? prevPriority.getCode() : null;
                    boolean prioChanged = prevPriority == null || !prevPriority.getId().equals(urgentPriority.getId());

                    ticket.setPriority(urgentPriority);
                    SlaPolicy escalatedSla = Optional.ofNullable(ticket.getCategory())
                            .flatMap(cat -> slaPolicyRepository.findByCategoryAndPriority(cat, urgentPriority))
                            .or(() -> slaPolicyRepository.findByPriorityAndCategoryIsNull(urgentPriority))
                            .or(() -> slaPolicyRepository.findFirstByPriorityAndIsActiveTrueOrderByIdAsc(urgentPriority))
                            .orElse(null);
                    ticket.setSlaPolicy(escalatedSla);

                    int respMins = (escalatedSla != null && escalatedSla.getFirstResponseTimeMinutes() != null && escalatedSla.getFirstResponseTimeMinutes() > 0)
                            ? escalatedSla.getFirstResponseTimeMinutes()
                            : defaultFirstResponseMinutes("URGENT");
                    int resMins = (escalatedSla != null && escalatedSla.getResolutionTimeMinutes() != null && escalatedSla.getResolutionTimeMinutes() > 0)
                            ? escalatedSla.getResolutionTimeMinutes()
                            : defaultResolutionMinutes("URGENT");

                    ticket.setSlaResponseDeadline(now.plusMinutes(respMins));
                    ticket.setSlaResolutionDeadline(now.plusMinutes(resMins));
                    ticket.setSlaResolutionBreached(false);

                    if (prioChanged) {
                        TicketHistory escalationHistory = TicketHistory.builder()
                                .ticket(ticket)
                                .changedBy(currentUser)
                                .fieldName("priority")
                                .oldValue(prevCode)
                                .newValue(urgentPriority.getCode())
                                .action(TicketHistoryAction.ESCALATED)
                                .build();
                        ticketHistoryRepository.save(escalationHistory);
                    }
                });
            }

            // If note provided, add formatted human-readable comment without raw status enum tags
            TicketComment savedStatusComment = null;
            if (StringUtils.hasText(request.getSolutionNote())) {
                TicketComment comment = TicketComment.builder()
                        .ticket(ticket)
                        .user(currentUser)
                        .content(formatStatusTransitionComment(newStatus, currentUser, request.getSolutionNote()))
                        .isInternal(false)
                        .build();
                savedStatusComment = ticketCommentRepository.save(comment);
            }

            Ticket updatedTicket = ticketRepository.save(ticket);
            TicketResponse response = DtoMapper.toTicketResponse(updatedTicket);
            if (ticketRealtimeService != null) {
                if (savedStatusComment != null) {
                    ticketRealtimeService.broadcastCommentAdded(
                            updatedTicket.getId(),
                            updatedTicket.getTicketNumber(),
                            DtoMapper.toTicketCommentResponse(savedStatusComment)
                    );
                }
                ticketRealtimeService.broadcastTicketUpdated(response);
            }
            return response;
        }

        Ticket updatedTicket = ticketRepository.save(ticket);
        return DtoMapper.toTicketResponse(updatedTicket);
    }

    @Override
    @Transactional
    public TicketResponse updatePriority(Long id, UpdateTicketPriorityRequest request, String currentUsername) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", id));

        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        if (currentUser.getRole() == UserRole.CUSTOMER || currentUser.getRole() == UserRole.AGENT) {
            throw new ForbiddenException("Chỉ Quản lý hoặc Quản trị viên mới có quyền cập nhật mức độ ưu tiên của phiếu");
        }

        if (request == null || (request.getPriorityId() == null && !StringUtils.hasText(request.getPriorityCode()))) {
            throw new BadRequestException("Vui lòng cung cấp priorityId hoặc priorityCode hợp lệ");
        }

        Priority newPriority;
        if (request.getPriorityId() != null) {
            newPriority = priorityRepository.findById(request.getPriorityId())
                    .orElseThrow(() -> new ResourceNotFoundException("Mức độ ưu tiên", "id", request.getPriorityId()));
        } else {
            String normalizedCode = normalizePriorityCode(request.getPriorityCode());
            newPriority = priorityRepository.findByCodeIgnoreCase(normalizedCode)
                    .orElseThrow(() -> new ResourceNotFoundException("Mức độ ưu tiên", "code", normalizedCode));
        }

        Priority oldPriority = ticket.getPriority();
        String oldPriorityCode = oldPriority != null ? oldPriority.getCode() : null;
        boolean priorityChanged = oldPriority == null || !oldPriority.getId().equals(newPriority.getId());

        ticket.setPriority(newPriority);

        SlaPolicy slaPolicy = Optional.ofNullable(ticket.getCategory())
                .flatMap(cat -> slaPolicyRepository.findByCategoryAndPriority(cat, newPriority))
                .or(() -> slaPolicyRepository.findByPriorityAndCategoryIsNull(newPriority))
                .or(() -> slaPolicyRepository.findFirstByPriorityAndIsActiveTrueOrderByIdAsc(newPriority))
                .orElse(null);
        ticket.setSlaPolicy(slaPolicy);

        OffsetDateTime now = OffsetDateTime.now();
        boolean isTerminal = ticket.getStatus() == TicketStatus.RESOLVED
                || ticket.getStatus() == TicketStatus.CLOSED
                || ticket.getStatus() == TicketStatus.CANCELLED;
        OffsetDateTime baseTime = !isTerminal
                ? now
                : (ticket.getCreatedAt() != null ? ticket.getCreatedAt() : now);

        int responseMinutes = (slaPolicy != null && slaPolicy.getFirstResponseTimeMinutes() != null && slaPolicy.getFirstResponseTimeMinutes() > 0)
                ? slaPolicy.getFirstResponseTimeMinutes()
                : defaultFirstResponseMinutes(newPriority.getCode());
        int resolutionMinutes = (slaPolicy != null && slaPolicy.getResolutionTimeMinutes() != null && slaPolicy.getResolutionTimeMinutes() > 0)
                ? slaPolicy.getResolutionTimeMinutes()
                : defaultResolutionMinutes(newPriority.getCode());

        OffsetDateTime responseDeadline = baseTime.plusMinutes(responseMinutes);
        OffsetDateTime resolutionDeadline = baseTime.plusMinutes(resolutionMinutes);
        ticket.setSlaResponseDeadline(responseDeadline);
        ticket.setSlaResolutionDeadline(resolutionDeadline);

        if (ticket.getFirstRespondedAt() != null) {
            ticket.setSlaResponseBreached(ticket.getFirstRespondedAt().isAfter(responseDeadline));
        } else if (!isTerminal) {
            ticket.setSlaResponseBreached(now.isAfter(responseDeadline));
        }

        if (ticket.getResolvedAt() != null) {
            ticket.setSlaResolutionBreached(ticket.getResolvedAt().isAfter(resolutionDeadline));
        } else if (!isTerminal) {
            ticket.setSlaResolutionBreached(now.isAfter(resolutionDeadline));
        }

        if (priorityChanged) {
            TicketHistory history = TicketHistory.builder()
                    .ticket(ticket)
                    .changedBy(currentUser)
                    .fieldName("priority")
                    .oldValue(oldPriorityCode)
                    .newValue(newPriority.getCode())
                    .action(TicketHistoryAction.UPDATED)
                    .build();
            ticketHistoryRepository.save(history);

            TicketComment savedPrioComment = null;
            if (StringUtils.hasText(request.getNote())) {
                TicketComment comment = TicketComment.builder()
                        .ticket(ticket)
                        .user(currentUser)
                        .content("[Cập nhật mức độ ưu tiên sang " + newPriority.getCode() + "]: " + request.getNote())
                        .isInternal(true)
                        .build();
                savedPrioComment = ticketCommentRepository.save(comment);
            }

            Ticket savedTicket = ticketRepository.save(ticket);
            TicketResponse response = DtoMapper.toTicketResponse(savedTicket);
            if (ticketRealtimeService != null) {
                if (savedPrioComment != null) {
                    ticketRealtimeService.broadcastCommentAdded(
                            savedTicket.getId(),
                            savedTicket.getTicketNumber(),
                            DtoMapper.toTicketCommentResponse(savedPrioComment)
                    );
                }
                ticketRealtimeService.broadcastTicketUpdated(response);
            }
            return response;
        }

        Ticket savedTicket = ticketRepository.save(ticket);
        return DtoMapper.toTicketResponse(savedTicket);
    }

    @Override
    @Transactional
    public TicketResponse assignTicket(Long id, AssignTicketRequest request, String currentUsername) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", id));

        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        if (currentUser.getRole() != UserRole.MANAGER) {
            throw new ForbiddenException("Chỉ duy nhất Quản lý (MANAGER) mới có quyền phân công hoặc điều phối phiếu hỗ trợ");
        }

        if (ticket.getStatus() == TicketStatus.CLOSED || ticket.getStatus() == TicketStatus.CANCELLED) {
            throw new BadRequestException("Không thể thay đổi phân công cho phiếu đã đóng hoặc đã hủy");
        }

        User oldAssignee = ticket.getAssignee();
        boolean isTicketActive = ticket.getStatus() != TicketStatus.RESOLVED
                && ticket.getStatus() != TicketStatus.CLOSED
                && ticket.getStatus() != TicketStatus.CANCELLED;

        if (request == null || request.getAssigneeId() == null) {
            if (ticket.getStatus() == TicketStatus.RESOLVED) {
                throw new BadRequestException("Phiếu đã giải quyết đang chờ người dùng nghiệm thu, chỉ có thể chuyển giao sang Kỹ thuật viên khác chứ không thể bỏ trống người phụ trách");
            }
            if (oldAssignee != null) {
                ticket.setAssignee(null);
                if (ticket.getStatus() == TicketStatus.ASSIGNED
                        || ticket.getStatus() == TicketStatus.IN_PROGRESS
                        || ticket.getStatus() == TicketStatus.PENDING) {
                    ticket.setStatus(TicketStatus.NEW);
                }
                if (isTicketActive) {
                    agentProfileRepository.findByUserId(oldAssignee.getId()).ifPresent(oldProfile -> {
                        int count = oldProfile.getCurrentTicketCount() != null ? oldProfile.getCurrentTicketCount() : 0;
                        oldProfile.setCurrentTicketCount(Math.max(0, count - 1));
                        agentProfileRepository.save(oldProfile);
                    });
                }
                TicketHistory history = TicketHistory.builder()
                        .ticket(ticket)
                        .changedBy(currentUser)
                        .fieldName("assignee_id")
                        .oldValue(oldAssignee.getFullName())
                        .newValue("Chưa phân công")
                        .action(TicketHistoryAction.ASSIGNED)
                        .build();
                ticketHistoryRepository.save(history);
            }
            Ticket savedUnassigned = ticketRepository.save(ticket);
            TicketResponse unassignedResponse = DtoMapper.toTicketResponse(savedUnassigned);
            if (ticketRealtimeService != null) {
                ticketRealtimeService.broadcastTicketUpdated(unassignedResponse);
            }
            return unassignedResponse;
        }

        User assignee = userRepository.findById(request.getAssigneeId())
                .orElseThrow(() -> new ResourceNotFoundException("Kỹ thuật viên", "id", request.getAssigneeId()));

        if (assignee.getRole() != UserRole.AGENT || !Boolean.TRUE.equals(assignee.getIsActive())) {
            throw new BadRequestException("Chỉ cho phép phân công phiếu cho tài khoản Kỹ thuật viên (AGENT) đang hoạt động");
        }

        boolean isSameAssignee = oldAssignee != null && oldAssignee.getId().equals(assignee.getId());
        ticket.setAssignee(assignee);

        if (ticket.getStatus() == TicketStatus.NEW) {
            ticket.setStatus(TicketStatus.ASSIGNED);
        }

        if (!isSameAssignee && isTicketActive) {
            if (oldAssignee != null) {
                agentProfileRepository.findByUserId(oldAssignee.getId()).ifPresent(oldProfile -> {
                    int count = oldProfile.getCurrentTicketCount() != null ? oldProfile.getCurrentTicketCount() : 0;
                    oldProfile.setCurrentTicketCount(Math.max(0, count - 1));
                    agentProfileRepository.save(oldProfile);
                });
            }
            agentProfileRepository.findByUserId(assignee.getId()).ifPresent(profile -> {
                int count = profile.getCurrentTicketCount() != null ? profile.getCurrentTicketCount() : 0;
                profile.setCurrentTicketCount(count + 1);
                agentProfileRepository.save(profile);
            });
        }

        // Record history
        TicketHistory history = TicketHistory.builder()
                .ticket(ticket)
                .changedBy(currentUser)
                .fieldName("assignee_id")
                .oldValue(oldAssignee != null ? oldAssignee.getFullName() : "Chưa phân công")
                .newValue(assignee.getFullName())
                .action(TicketHistoryAction.ASSIGNED)
                .build();
        ticketHistoryRepository.save(history);

        TicketComment savedAssignComment = null;
        if (StringUtils.hasText(request.getNote())) {
            TicketComment comment = TicketComment.builder()
                    .ticket(ticket)
                    .user(currentUser)
                    .content("[Phân công xử lý]: " + request.getNote())
                    .isInternal(true)
                    .build();
            savedAssignComment = ticketCommentRepository.save(comment);
        }

        Ticket savedTicket = ticketRepository.save(ticket);
        TicketResponse response = DtoMapper.toTicketResponse(savedTicket);
        if (ticketRealtimeService != null) {
            if (savedAssignComment != null) {
                ticketRealtimeService.broadcastCommentAdded(
                        savedTicket.getId(),
                        savedTicket.getTicketNumber(),
                        DtoMapper.toTicketCommentResponse(savedAssignComment)
                );
            }
            ticketRealtimeService.broadcastTicketUpdated(response);
        }
        return response;
    }

    @Override
    @Transactional
    public TicketCommentResponse addComment(Long id, TicketCommentRequest request, String currentUsername) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", id));

        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        validateAccess(ticket, currentUser);

        if (ticket.getStatus() == TicketStatus.CLOSED || ticket.getStatus() == TicketStatus.CANCELLED) {
            throw new BadRequestException("Phiếu đã đóng hoặc đã hủy, không thể gửi thêm bình luận mới");
        }

        boolean isInternal = Boolean.TRUE.equals(request.getIsInternal());
        boolean statusAutoResumed = false;
        if (currentUser.getRole() == UserRole.CUSTOMER) {
            isInternal = false;
            if (ticket.getStatus() == TicketStatus.PENDING) {
                ticket.setStatus(TicketStatus.IN_PROGRESS);
                ticketRepository.save(ticket);
                statusAutoResumed = true;
                TicketHistory resumeHistory = TicketHistory.builder()
                        .ticket(ticket)
                        .changedBy(currentUser)
                        .fieldName("status")
                        .oldValue(TicketStatus.PENDING.name())
                        .newValue(TicketStatus.IN_PROGRESS.name())
                        .action(TicketHistoryAction.STATUS_CHANGED)
                        .build();
                ticketHistoryRepository.save(resumeHistory);
            }
        }

        // If agent responded publicly for first time, update firstRespondedAt
        if (currentUser.getRole() != UserRole.CUSTOMER && !isInternal && ticket.getFirstRespondedAt() == null) {
            ticket.setFirstRespondedAt(OffsetDateTime.now());
            if (ticket.getSlaResponseDeadline() != null && ticket.getFirstRespondedAt().isAfter(ticket.getSlaResponseDeadline())) {
                ticket.setSlaResponseBreached(true);
            }
            ticketRepository.save(ticket);
        }

        TicketComment comment = TicketComment.builder()
                .ticket(ticket)
                .user(currentUser)
                .content(request.getContent())
                .isInternal(isInternal)
                .build();

        TicketComment savedComment = ticketCommentRepository.save(comment);
        TicketCommentResponse commentResponse = DtoMapper.toTicketCommentResponse(savedComment);
        if (ticketRealtimeService != null) {
            ticketRealtimeService.broadcastCommentAdded(ticket.getId(), ticket.getTicketNumber(), commentResponse);
            if (statusAutoResumed) {
                ticketRealtimeService.broadcastTicketUpdated(DtoMapper.toTicketResponse(ticket));
            }
        }
        return commentResponse;
    }

    @Override
    @Transactional(readOnly = true)
    public List<TicketCommentResponse> getCommentsByTicketId(Long id, String currentUsername) {
        Ticket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", id));

        User currentUser = userRepository.findByUsername(currentUsername)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", currentUsername));

        validateAccess(ticket, currentUser);

        List<TicketComment> comments;
        if (currentUser.getRole() == UserRole.CUSTOMER) {
            comments = ticketCommentRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(id);
        } else {
            comments = ticketCommentRepository.findByTicketIdOrderByCreatedAtAsc(id);
        }

        return comments.stream()
                .map(DtoMapper::toTicketCommentResponse)
                .collect(Collectors.toList());
    }

    private void validateAccess(Ticket ticket, User currentUser) {
        if (currentUser.getRole() == UserRole.CUSTOMER) {
            if (ticket.getCreator() == null || !ticket.getCreator().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("Bạn không có quyền truy cập ticket này");
            }
        } else if (currentUser.getRole() == UserRole.AGENT) {
            if (ticket.getAssignee() == null || !ticket.getAssignee().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("Nhân viên phụ trách chỉ được xem và xử lý các phiếu được giao cho mình");
            }
        }
    }

    private Specification<Ticket> createTicketSpecification(TicketFilterCriteria criteria, User currentUser) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            // Role based filtering
            if (currentUser.getRole() == UserRole.CUSTOMER) {
                predicates.add(cb.equal(root.get("creator").get("id"), currentUser.getId()));
            } else if (currentUser.getRole() == UserRole.AGENT) {
                predicates.add(cb.equal(root.get("assignee").get("id"), currentUser.getId()));
            }

            if (criteria == null) {
                return cb.and(predicates.toArray(new Predicate[0]));
            }

            if (StringUtils.hasText(criteria.getSearch())) {
                String pattern = "%" + criteria.getSearch().trim().toLowerCase() + "%";
                Predicate searchPred = cb.or(
                        cb.like(cb.lower(root.get("ticketNumber")), pattern),
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(root.get("description")), pattern)
                );
                predicates.add(searchPred);
            }

            if (criteria.getStatus() != null) {
                predicates.add(cb.equal(root.get("status"), criteria.getStatus()));
            }

            if (criteria.getPriorityId() != null) {
                predicates.add(cb.equal(root.get("priority").get("id"), criteria.getPriorityId()));
            }

            if (criteria.getCategoryId() != null) {
                predicates.add(cb.equal(root.get("category").get("id"), criteria.getCategoryId()));
            }

            if (criteria.getDepartmentId() != null) {
                predicates.add(cb.equal(root.get("department").get("id"), criteria.getDepartmentId()));
            }

            if (criteria.getCreatorId() != null && currentUser.getRole() != UserRole.CUSTOMER) {
                predicates.add(cb.equal(root.get("creator").get("id"), criteria.getCreatorId()));
            }

            if (criteria.getAssigneeId() != null) {
                predicates.add(cb.equal(root.get("assignee").get("id"), criteria.getAssigneeId()));
            }

            if (Boolean.TRUE.equals(criteria.getIsBreached())) {
                predicates.add(cb.or(
                        cb.isTrue(root.get("slaResponseBreached")),
                        cb.isTrue(root.get("slaResolutionBreached"))
                ));
            }

            if (criteria.getCreatedFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), criteria.getCreatedFrom()));
            }

            if (criteria.getCreatedTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), criteria.getCreatedTo()));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private String normalizePriorityCode(String rawCode) {
        if (!StringUtils.hasText(rawCode)) {
            return "";
        }
        String code = rawCode.trim().toUpperCase();
        return switch (code) {
            case "P1" -> "URGENT";
            case "P2" -> "HIGH";
            case "P3" -> "MEDIUM";
            case "P4" -> "LOW";
            default -> code;
        };
    }

    private int defaultFirstResponseMinutes(String priorityCode) {
        if (priorityCode == null) {
            return 60;
        }
        return switch (priorityCode.toUpperCase()) {
            case "URGENT" -> 15;
            case "HIGH" -> 30;
            case "LOW" -> 120;
            default -> 60;
        };
    }

    private int defaultResolutionMinutes(String priorityCode) {
        if (priorityCode == null) {
            return 480;
        }
        return switch (priorityCode.toUpperCase()) {
            case "URGENT" -> 120;
            case "HIGH" -> 240;
            case "LOW" -> 1440;
            default -> 480;
        };
    }

    private synchronized String generateTicketNumber() {
        String datePrefix = OffsetDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String prefix = "TIK-" + datePrefix + "-";

        for (int i = 0; i < 10; i++) {
            int randomNum = ThreadLocalRandom.current().nextInt(1000, 9999);
            String candidate = prefix + randomNum;
            if (!ticketRepository.existsByTicketNumber(candidate)) {
                return candidate;
            }
        }
        return prefix + System.currentTimeMillis() % 10000;
    }

    private String formatStatusTransitionComment(TicketStatus newStatus, User currentUser, String rawNote) {
        String cleaned = rawNote == null ? "" : rawNote.trim();
        cleaned = cleaned.replaceFirst("(?i)^\\[Cập nhật trạng thái sang [A-Z_]+\\]:\\s*", "").trim();
        if (cleaned.isEmpty()) {
            return "";
        }

        if (newStatus == TicketStatus.RESOLVED) {
            if (cleaned.startsWith("Đã hỗ trợ xử lý thành công")) {
                return cleaned;
            }
            java.util.regex.Matcher m = java.util.regex.Pattern
                    .compile("(?is)^Nguyên nhân:\\s*(.*?)\\s*(?:\\.\\s+|\\r?\\n+)Giải pháp:\\s*(.*)$")
                    .matcher(cleaned);
            if (m.matches()) {
                return "Đã hỗ trợ xử lý thành công\nNguyên nhân: " + m.group(1).trim()
                        + "\nGiải pháp: " + m.group(2).trim();
            }
            return "Đã hỗ trợ xử lý thành công\n" + cleaned;
        }

        if (newStatus == TicketStatus.CLOSED) {
            if (cleaned.startsWith("Người dùng đã đóng ticket")) {
                return cleaned;
            }
            java.util.regex.Matcher m = java.util.regex.Pattern
                    .compile("(?is)^Đánh giá\\s*:?\\s*([0-9]+/5\\s*sao)\\s*(?:[:\\-—]\\s*(.*))?$")
                    .matcher(cleaned);
            if (m.matches()) {
                String score = m.group(1).trim();
                String feedback = m.group(2) != null ? m.group(2).trim() : "";
                return feedback.isEmpty()
                        ? "Người dùng đã đóng ticket\nĐánh giá: " + score
                        : "Người dùng đã đóng ticket\nĐánh giá: " + score + " — " + feedback;
            }
            return "Người dùng đã đóng ticket\n" + cleaned;
        }

        if (newStatus == TicketStatus.CANCELLED) {
            if (cleaned.startsWith("Người dùng đã hủy ticket")) {
                return cleaned;
            }
            String body = cleaned.replaceFirst("(?i)^Lý do:\\s*", "").trim();
            return "Người dùng đã hủy ticket\nLý do: " + body;
        }

        if (newStatus == TicketStatus.IN_PROGRESS && currentUser != null && currentUser.getRole() == UserRole.CUSTOMER) {
            if (cleaned.startsWith("Người dùng đã mở lại ticket")) {
                return cleaned;
            }
            String body = cleaned.replaceFirst("(?i)^Mở lại phiếu:\\s*", "").replaceFirst("(?i)^Lý do:\\s*", "").trim();
            return "Người dùng đã mở lại ticket\nLý do: " + body;
        }

        return cleaned;
    }
}
