package com.helpdesk;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.helpdesk.config.SecurityConfig;
import com.helpdesk.dto.chatbot.ChatbotConfigDto;
import com.helpdesk.dto.chatbot.ChatbotContextResponse;
import com.helpdesk.dto.chatbot.ChatbotTurnLogRequest;
import com.helpdesk.dto.chatbot.ChatbotTurnLogResponse;
import com.helpdesk.dto.chatbot.KnowledgeArticleDto;
import com.helpdesk.dto.chatbot.KnowledgeArticleUpsertRequest;
import com.helpdesk.dto.dashboard.DashboardStatisticsResponse;
import com.helpdesk.dto.ticket.AssignTicketRequest;
import com.helpdesk.dto.ticket.CreateTicketRequest;
import com.helpdesk.dto.ticket.TicketCommentResponse;
import com.helpdesk.dto.ticket.TicketResponse;
import com.helpdesk.dto.ticket.UpdateTicketPriorityRequest;
import com.helpdesk.dto.ticket.UpdateTicketStatusRequest;
import com.helpdesk.dto.user.CreateUserRequest;
import com.helpdesk.dto.user.UpdateUserRequest;
import com.helpdesk.dto.user.UserResponse;
import com.helpdesk.entity.Category;
import com.helpdesk.entity.ChatbotConfig;
import com.helpdesk.entity.ChatbotMessage;
import com.helpdesk.entity.ChatbotSession;
import com.helpdesk.entity.Department;
import com.helpdesk.entity.KnowledgeBase;
import com.helpdesk.entity.Priority;
import com.helpdesk.entity.SlaPolicy;
import com.helpdesk.entity.Ticket;
import com.helpdesk.entity.TicketComment;
import com.helpdesk.entity.TicketHistory;
import com.helpdesk.entity.User;
import com.helpdesk.enums.KnowledgeBaseStatus;
import com.helpdesk.enums.TicketHistoryAction;
import com.helpdesk.enums.TicketStatus;
import com.helpdesk.enums.UserRole;
import com.helpdesk.exception.BadRequestException;
import com.helpdesk.exception.ConflictException;
import com.helpdesk.exception.ForbiddenException;
import com.helpdesk.repository.AgentProfileRepository;
import com.helpdesk.repository.CategoryRepository;
import com.helpdesk.repository.ChatbotConfigRepository;
import com.helpdesk.repository.ChatbotMessageRepository;
import com.helpdesk.repository.ChatbotSessionRepository;
import com.helpdesk.repository.DepartmentRepository;
import com.helpdesk.repository.KnowledgeBaseRepository;
import com.helpdesk.repository.PriorityRepository;
import com.helpdesk.repository.SlaPolicyRepository;
import com.helpdesk.repository.TicketCommentRepository;
import com.helpdesk.repository.TicketHistoryRepository;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import com.helpdesk.security.JwtAuthenticationFilter;
import com.helpdesk.service.TicketRealtimeService;
import com.helpdesk.service.impl.ChatbotContextServiceImpl;
import com.helpdesk.service.impl.DashboardServiceImpl;
import com.helpdesk.service.impl.TicketServiceImpl;
import com.helpdesk.service.impl.UserServiceImpl;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ApiHardeningUnitTest {

    @Nested
    @ExtendWith(MockitoExtension.class)
    class ServiceHardeningTests {

        @Mock
        private TicketRepository ticketRepository;
        @Mock
        private UserRepository userRepository;
        @Mock
        private DepartmentRepository departmentRepository;
        @Mock
        private CategoryRepository categoryRepository;
        @Mock
        private PriorityRepository priorityRepository;
        @Mock
        private SlaPolicyRepository slaPolicyRepository;
        @Mock
        private TicketCommentRepository ticketCommentRepository;
        @Mock
        private TicketHistoryRepository ticketHistoryRepository;
        @Mock
        private AgentProfileRepository agentProfileRepository;
        @Mock
        private KnowledgeBaseRepository knowledgeBaseRepository;
        @Mock
        private ChatbotConfigRepository chatbotConfigRepository;
        @Mock
        private ChatbotSessionRepository chatbotSessionRepository;
        @Mock
        private ChatbotMessageRepository chatbotMessageRepository;
        @Mock
        private TicketRealtimeService ticketRealtimeService;
        @Mock
        private PasswordEncoder passwordEncoder;

        @InjectMocks
        private TicketServiceImpl ticketService;

        @InjectMocks
        private UserServiceImpl userService;

        @InjectMocks
        private DashboardServiceImpl dashboardService;

        @InjectMocks
        private ChatbotContextServiceImpl chatbotContextService;

        @Test
        void updatePriority_recalculatesSlaAndLogsHistory_andRejectsCustomer() {
            Priority medium = Priority.builder().id(2L).code("MEDIUM").name("Trung bình").levelWeight(20).build();
            Priority urgent = Priority.builder().id(4L).code("URGENT").name("Khẩn cấp").levelWeight(40).build();
            Category network = Category.builder().id(3L).code("NETWORK").name("Mạng").build();
            SlaPolicy urgentSla = SlaPolicy.builder()
                    .id(1L)
                    .name("SLA Khẩn cấp")
                    .category(network)
                    .priority(urgent)
                    .firstResponseTimeMinutes(15)
                    .resolutionTimeMinutes(120)
                    .isActive(true)
                    .build();

            User customer = User.builder().id(5L).username("customer").role(UserRole.CUSTOMER).isActive(true).build();
            User manager = User.builder().id(2L).username("manager").fullName("Lê Thị Cúc").role(UserRole.MANAGER).isActive(true).build();

            Ticket ticket = Ticket.builder()
                    .id(10L)
                    .ticketNumber("TIK-20261209-1001")
                    .title("Mất kết nối VPN")
                    .description("Không truy cập được VPN")
                    .status(TicketStatus.IN_PROGRESS)
                    .creator(customer)
                    .category(network)
                    .priority(medium)
                    .createdAt(OffsetDateTime.now().minusHours(1))
                    .build();

            when(ticketRepository.findById(10L)).thenReturn(Optional.of(ticket));
            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(customer));

            assertThrows(ForbiddenException.class, () ->
                    ticketService.updatePriority(10L, UpdateTicketPriorityRequest.builder().priorityCode("URGENT").build(), "customer")
            );

            when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
            when(priorityRepository.findByCodeIgnoreCase("URGENT")).thenReturn(Optional.of(urgent));
            when(slaPolicyRepository.findByCategoryAndPriority(network, urgent)).thenReturn(Optional.of(urgentSla));
            when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

            TicketResponse response = ticketService.updatePriority(
                    10L,
                    UpdateTicketPriorityRequest.builder().priorityCode("URGENT").build(),
                    "manager"
            );

            assertEquals("URGENT", response.getPriority().getCode());
            assertEquals(15, response.getSlaPolicy().getFirstResponseTimeMinutes());
            assertEquals(120, response.getSlaPolicy().getResolutionTimeMinutes());
            assertNotNull(response.getSlaResponseDeadline());
            assertNotNull(response.getSlaResolutionDeadline());

            ArgumentCaptor<TicketHistory> historyCaptor = ArgumentCaptor.forClass(TicketHistory.class);
            verify(ticketHistoryRepository).save(historyCaptor.capture());
            TicketHistory logged = historyCaptor.getValue();
            assertEquals(TicketHistoryAction.UPDATED, logged.getAction());
            assertEquals("priority", logged.getFieldName());
            assertEquals("MEDIUM", logged.getOldValue());
            assertEquals("URGENT", logged.getNewValue());
        }

        @Test
        void getActiveAgents_returnsStrictlyActiveAgentRoleWithWorkloadCounts() {
            User agent = User.builder().id(3L).username("agent").fullName("Trần Văn Bình").role(UserRole.AGENT).isActive(true).build();

            when(ticketRepository.countActiveTicketsByAssigneeAndStatus(
                    List.of(TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS, TicketStatus.PENDING)
            )).thenReturn(List.of(
                    new Object[]{3L, TicketStatus.IN_PROGRESS, 2L},
                    new Object[]{3L, TicketStatus.ASSIGNED, 1L}
            ));
            when(userRepository.findByRoleInAndIsActiveTrueOrderByFullNameAsc(
                    List.of(UserRole.AGENT)
            )).thenReturn(List.of(agent));

            List<UserResponse> result = userService.getActiveAgents();
            assertEquals(1, result.size());
            assertEquals(UserRole.AGENT, result.get(0).getRole());
            assertEquals(3, result.get(0).getActiveTicketCount());
            assertEquals(2, result.get(0).getInProgressTicketCount());
            assertEquals(1, result.get(0).getAssignedWaitingIntakeCount());
            assertEquals(0, result.get(0).getWaitingUserTicketCount());
        }

        @Test
        void dashboardStatistics_countsAllAwaitingStatusesAndSafeNumberCasts() {
            when(ticketRepository.count()).thenReturn(10L);
            when(ticketRepository.countByStatusIn(List.of(TicketStatus.NEW, TicketStatus.ASSIGNED, TicketStatus.PENDING)))
                    .thenReturn(4L);
            when(ticketRepository.countByStatus(TicketStatus.IN_PROGRESS)).thenReturn(3L);
            when(ticketRepository.countByStatus(TicketStatus.RESOLVED)).thenReturn(2L);
            when(ticketRepository.countByStatus(TicketStatus.CLOSED)).thenReturn(1L);
            when(ticketRepository.countByPriorityCode("URGENT")).thenReturn(2L);
            when(ticketRepository.countByPriorityCode("HIGH")).thenReturn(3L);
            when(ticketRepository.countBreachedTickets()).thenReturn(1L);
            when(userRepository.count()).thenReturn(6L);
            when(userRepository.countByRole(UserRole.AGENT)).thenReturn(2L);

            when(ticketRepository.countTicketsGroupedByStatus()).thenReturn(List.of(
                    new Object[]{TicketStatus.NEW, Integer.valueOf(2)},
                    new Object[]{TicketStatus.IN_PROGRESS, Long.valueOf(3L)}
            ));
            when(ticketRepository.countTicketsGroupedByPriority()).thenReturn(List.<Object[]>of(
                    new Object[]{"Chưa phân loại", Integer.valueOf(1)}
            ));
            when(ticketRepository.countTicketsGroupedByCategory()).thenReturn(List.<Object[]>of(
                    new Object[]{"Chưa phân loại", Long.valueOf(1L)}
            ));

            DashboardStatisticsResponse stats = dashboardService.getStatistics();
            assertEquals(4L, stats.getPendingTickets());
            assertEquals(2L, stats.getTicketsByStatus().get("NEW"));
            assertEquals(1L, stats.getTicketsByPriority().get("Chưa phân loại"));
            assertEquals(1L, stats.getTicketsByCategory().get("Chưa phân loại"));
        }

        @Test
        void seedBcryptHash_matchesPassword123() {
            org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder encoder =
                    new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
            assertTrue(encoder.matches("password123", "$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC"));
        }

        @Test
        void createTicket_fallsBackGracefullyOnFrontendLocalCategoryAndDepartmentIds() {
            User customer = User.builder().id(5L).username("customer").role(UserRole.CUSTOMER).isActive(true).build();
            Department itDept = Department.builder().id(1L).code("IT_OPS").name("IT Operations").isActive(true).build();
            Category fallbackCategory = Category.builder().id(1L).code("HARDWARE").name("Phần cứng").department(itDept).isActive(true).build();
            Priority medium = Priority.builder().id(2L).code("MEDIUM").name("Trung bình").levelWeight(20).build();

            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(customer));
            when(categoryRepository.findById(999999999L)).thenReturn(Optional.empty());
            when(categoryRepository.findByIsActiveTrue()).thenReturn(List.of(fallbackCategory));
            when(priorityRepository.findById(2L)).thenReturn(Optional.of(medium));
            when(departmentRepository.findById(888888888L)).thenReturn(Optional.empty());
            when(ticketRepository.existsByTicketNumber(any())).thenReturn(false);
            when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> {
                Ticket t = inv.getArgument(0);
                t.setId(99L);
                return t;
            });

            TicketResponse created = ticketService.createTicket(
                    CreateTicketRequest.builder()
                            .title("Yêu cầu bàn giao thiết bị mới")
                            .description("Cần cấp chuột và bàn phím")
                            .categoryId(999999999L)
                            .priorityId(2L)
                            .departmentId(888888888L)
                            .build(),
                    "customer"
            );

            assertEquals(1L, created.getCategory().getId());
            assertEquals(1L, created.getDepartment().getId());
        }

        @Test
        void updateUser_persistsEmailWithConflictCheck_andIgnoresUnknownDepartmentId() {
            Department hr = Department.builder().id(3L).code("HR_ADMIN").name("Nhân sự").build();
            User target = User.builder()
                    .id(5L)
                    .username("customer")
                    .email("old@doanhnghiep.vn")
                    .fullName("Nguyễn Thu Trang")
                    .role(UserRole.CUSTOMER)
                    .department(hr)
                    .isActive(true)
                    .build();
            User other = User.builder().id(6L).username("other").email("taken@doanhnghiep.vn").build();

            when(userRepository.findById(5L)).thenReturn(Optional.of(target));
            when(userRepository.findByEmailIgnoreCase("taken@doanhnghiep.vn")).thenReturn(Optional.of(other));

            assertThrows(ConflictException.class, () ->
                    userService.updateUser(5L, UpdateUserRequest.builder().email("Taken@doanhnghiep.vn").build())
            );

            when(userRepository.findByEmailIgnoreCase("new.trang@doanhnghiep.vn")).thenReturn(Optional.empty());
            when(departmentRepository.findById(999999L)).thenReturn(Optional.empty());
            when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

            UserResponse updated = userService.updateUser(
                    5L,
                    UpdateUserRequest.builder()
                            .email("  New.Trang@doanhnghiep.vn ")
                            .fullName("Nguyễn Thu Trang Mới")
                            .departmentId(999999L)
                            .build()
            );

            assertEquals("new.trang@doanhnghiep.vn", updated.getEmail());
            assertEquals(3L, updated.getDepartmentId());
        }

        @Test
        void updateStatus_thirdCustomerReopen_autoEscalatesPriorityToUrgent() {
            User customer = User.builder().id(5L).username("customer").role(UserRole.CUSTOMER).isActive(true).build();
            Priority medium = Priority.builder().id(2L).code("MEDIUM").name("Trung bình").levelWeight(20).build();
            Priority urgent = Priority.builder().id(4L).code("URGENT").name("Khẩn cấp").levelWeight(40).build();

            Ticket ticket = Ticket.builder()
                    .id(20L)
                    .ticketNumber("TIK-20261209-2020")
                    .title("Sự cố lặp lại lần 3")
                    .description("Chưa khắc phục triệt để")
                    .status(TicketStatus.RESOLVED)
                    .creator(customer)
                    .priority(medium)
                    .resolvedAt(OffsetDateTime.now().minusMinutes(10))
                    .build();

            TicketHistory reopen1 = TicketHistory.builder()
                    .ticket(ticket).fieldName("status").oldValue("RESOLVED").newValue("IN_PROGRESS")
                    .action(TicketHistoryAction.STATUS_CHANGED).build();
            TicketHistory reopen2 = TicketHistory.builder()
                    .ticket(ticket).fieldName("status").oldValue("RESOLVED").newValue("IN_PROGRESS")
                    .action(TicketHistoryAction.STATUS_CHANGED).build();

            when(ticketRepository.findById(20L)).thenReturn(Optional.of(ticket));
            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(customer));
            when(ticketHistoryRepository.findByTicketIdOrderByCreatedAtDesc(20L)).thenReturn(List.of(reopen2, reopen1));
            when(priorityRepository.findByCodeIgnoreCase("URGENT")).thenReturn(Optional.of(urgent));
            when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

            TicketResponse res = ticketService.updateStatus(
                    20L,
                    UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).solutionNote("Vẫn bị lỗi").build(),
                    "customer"
            );

            assertEquals(TicketStatus.IN_PROGRESS, res.getStatus());
            assertEquals("URGENT", res.getPriority().getCode());
            assertNotNull(res.getSlaResolutionDeadline());

            ArgumentCaptor<TicketHistory> captor = ArgumentCaptor.forClass(TicketHistory.class);
            verify(ticketHistoryRepository, times(2)).save(captor.capture());
            List<TicketHistory> savedHistories = captor.getAllValues();
            assertEquals(TicketHistoryAction.STATUS_CHANGED, savedHistories.get(0).getAction());
            assertEquals(TicketHistoryAction.ESCALATED, savedHistories.get(1).getAction());
            assertEquals("URGENT", savedHistories.get(1).getNewValue());
        }

        @Test
        void roleHierarchy_onlyManagerAssignsToActiveAgent_andOnlyAssignedAgentProcessesStatus() {
            User customer = User.builder().id(5L).username("customer").role(UserRole.CUSTOMER).isActive(true).build();
            User agent1 = User.builder().id(3L).username("agent").fullName("Trần Văn Bình").role(UserRole.AGENT).isActive(true).build();
            User agent2 = User.builder().id(4L).username("agent2").fullName("Lê Văn Cường").role(UserRole.AGENT).isActive(true).build();
            User manager = User.builder().id(2L).username("manager").fullName("Lê Thị Cúc").role(UserRole.MANAGER).isActive(true).build();
            User admin = User.builder().id(1L).username("admin").fullName("Quản trị viên Hệ thống").role(UserRole.ADMIN).isActive(true).build();

            Ticket ticket = Ticket.builder()
                    .id(55L)
                    .ticketNumber("TIK-20261211-5555")
                    .title("Không kết nối được máy in tầng 2")
                    .status(TicketStatus.NEW)
                    .creator(customer)
                    .build();

            when(ticketRepository.findById(55L)).thenReturn(Optional.of(ticket));
            when(userRepository.findByUsername("agent")).thenReturn(Optional.of(agent1));
            when(userRepository.findByUsername("agent2")).thenReturn(Optional.of(agent2));
            when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
            when(userRepository.findByUsername("admin")).thenReturn(Optional.of(admin));
            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(customer));

            // ONLY MANAGER can assign: ADMIN, AGENT, and CUSTOMER are strictly forbidden
            assertThrows(ForbiddenException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(3L).build(), "admin")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(3L).build(), "agent")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(4L).build(), "agent")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(3L).build(), "customer")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.getTicketById(55L, "agent")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(55L, UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(), "agent")
            );

            // MANAGER CANNOT assign ticket to ADMIN, MANAGER, or CUSTOMER — only to active AGENT
            when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
            when(userRepository.findById(2L)).thenReturn(Optional.of(manager));
            when(userRepository.findById(5L)).thenReturn(Optional.of(customer));
            assertThrows(BadRequestException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(1L).build(), "manager")
            );
            assertThrows(BadRequestException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(2L).build(), "manager")
            );
            assertThrows(BadRequestException.class, () ->
                    ticketService.assignTicket(55L, AssignTicketRequest.builder().assigneeId(5L).build(), "manager")
            );

            // Manager assigns ticket to active agent1 -> status moves to ASSIGNED
            when(userRepository.findById(3L)).thenReturn(Optional.of(agent1));
            when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
            TicketResponse assignedToAgent1 = ticketService.assignTicket(
                    55L,
                    AssignTicketRequest.builder().assigneeId(3L).build(),
                    "manager"
            );
            assertEquals(TicketStatus.ASSIGNED, assignedToAgent1.getStatus());
            assertEquals(3L, assignedToAgent1.getAssignee().getId());

            // Now agent1 CAN view and accept (IN_PROGRESS), while agent2, manager, and admin are blocked from accepting
            assertNotNull(ticketService.getTicketById(55L, "agent"));
            assertThrows(ForbiddenException.class, () -> ticketService.getTicketById(55L, "agent2"));
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(55L, UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(), "agent2")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(55L, UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(), "manager")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(55L, UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(), "admin")
            );

            TicketResponse accepted = ticketService.updateStatus(
                    55L,
                    UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                    "agent"
            );
            assertEquals(TicketStatus.IN_PROGRESS, accepted.getStatus());

            // Agent1 still CANNOT change ticket priority or close/cancel directly
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updatePriority(55L, UpdateTicketPriorityRequest.builder().priorityCode("URGENT").build(), "agent")
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(55L, UpdateTicketStatusRequest.builder().status(TicketStatus.CLOSED).build(), "agent")
            );

            // Manager CAN reassign to agent2 and unassign
            when(userRepository.findById(4L)).thenReturn(Optional.of(agent2));
            TicketResponse reassigned = ticketService.assignTicket(
                    55L,
                    AssignTicketRequest.builder().assigneeId(4L).build(),
                    "manager"
            );
            assertEquals(4L, reassigned.getAssignee().getId());
            assertThrows(ForbiddenException.class, () -> ticketService.getTicketById(55L, "agent"));
            assertNotNull(ticketService.getTicketById(55L, "agent2"));

            TicketResponse unassigned = ticketService.assignTicket(
                    55L,
                    AssignTicketRequest.builder().assigneeId(null).build(),
                    "manager"
            );
            assertNull(unassigned.getAssignee());
        }

        @Test
        void roleHierarchy_managerCanCreateAndApproveCustomerOrAgent_butBlockedFromAdminEscalation() {
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(
                            "manager",
                            "N/A",
                            List.of(new SimpleGrantedAuthority("ROLE_MANAGER"))
                    )
            );
            try {
                // Manager blocked from creating ADMIN or MANAGER
                assertThrows(ForbiddenException.class, () ->
                        userService.createUser(CreateUserRequest.builder()
                                .username("rogue_admin")
                                .email("rogue@doanhnghiep.vn")
                                .password("password123")
                                .fullName("Rogue Admin")
                                .role(UserRole.ADMIN)
                                .build())
                );

                // Manager allowed to create AGENT
                when(userRepository.findByUsernameIgnoreCase("new_agent")).thenReturn(Optional.empty());
                when(userRepository.findByEmailIgnoreCase("new.agent@doanhnghiep.vn")).thenReturn(Optional.empty());
                when(passwordEncoder.encode("password123")).thenReturn("hashed");
                when(userRepository.save(any(User.class))).thenAnswer(inv -> {
                    User u = inv.getArgument(0);
                    u.setId(77L);
                    return u;
                });

                UserResponse createdAgent = userService.createUser(CreateUserRequest.builder()
                        .username("new_agent")
                        .email("new.agent@doanhnghiep.vn")
                        .password("password123")
                        .fullName("Kỹ Thuật Mới")
                        .role(UserRole.AGENT)
                        .build());
                assertEquals(UserRole.AGENT, createdAgent.getRole());

                // Manager blocked from editing an ADMIN account
                User adminTarget = User.builder().id(1L).username("admin").role(UserRole.ADMIN).isActive(true).build();
                when(userRepository.findById(1L)).thenReturn(Optional.of(adminTarget));
                assertThrows(ForbiddenException.class, () ->
                        userService.updateUser(1L, UpdateUserRequest.builder().isActive(false).build())
                );

                // Manager allowed to approve pending CUSTOMER, but blocked from promoting to ADMIN
                User pendingCust = User.builder().id(88L).username("pending_emp").role(UserRole.CUSTOMER).isActive(false).build();
                when(userRepository.findById(88L)).thenReturn(Optional.of(pendingCust));
                assertThrows(ForbiddenException.class, () ->
                        userService.updateUser(88L, UpdateUserRequest.builder().role(UserRole.ADMIN).build())
                );

                UserResponse approved = userService.updateUser(88L, UpdateUserRequest.builder().isActive(true).build());
                assertTrue(approved.getIsActive());
            } finally {
                SecurityContextHolder.clearContext();
            }
        }

        @Test
        void chatbotLiveContext_enforcesStrictCustomerRbacAndRanksKnowledgeBase() {
            User customer = User.builder().id(5L).username("customer").fullName("Nguyễn Thu Trang").role(UserRole.CUSTOMER).isActive(true).build();
            User agent = User.builder().id(3L).username("agent").fullName("Trần Văn Bình").role(UserRole.AGENT).isActive(true).build();
            Category netCat = Category.builder().id(3L).code("NETWORK_VPN").name("Mạng & VPN").build();
            Priority high = Priority.builder().id(3L).code("HIGH").name("Cao").build();

            Ticket myTicket = Ticket.builder()
                    .id(101L)
                    .ticketNumber("TIK-20261211-0101")
                    .title("Không kết nối được VPN FortiClient")
                    .status(TicketStatus.IN_PROGRESS)
                    .creator(customer)
                    .assignee(agent)
                    .category(netCat)
                    .priority(high)
                    .build();

            KnowledgeBase vpnKb = KnowledgeBase.builder()
                    .id(1L)
                    .title("Hướng dẫn cài đặt VPN FortiClient từ xa")
                    .slug("huong-dan-vpn-forticlient")
                    .category(netCat)
                    .author(agent)
                    .content("Cấu hình Remote Gateway vpn.dshinee.site port 443")
                    .status(KnowledgeBaseStatus.PUBLISHED)
                    .viewCount(50)
                    .usefulCount(12)
                    .build();

            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(customer));
            when(userRepository.findByUsername("agent")).thenReturn(Optional.of(agent));
            when(ticketRepository.findByCreatorId(eq(5L), any(Pageable.class)))
                    .thenReturn(new PageImpl<>(List.of(myTicket)));
            when(ticketCommentRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(101L))
                    .thenReturn(List.of(TicketComment.builder()
                            .id(1L)
                            .ticket(myTicket)
                            .user(agent)
                            .content("Đã kiểm tra chứng chỉ SSL VPN")
                            .isInternal(false)
                            .build()));
            when(knowledgeBaseRepository.findByStatusOrderByUsefulCountDescViewCountDesc(KnowledgeBaseStatus.PUBLISHED))
                    .thenReturn(List.of(vpnKb));

            ChatbotContextResponse custCtx = chatbotContextService.getLiveContext("customer", "VPN FortiClient");
            assertEquals("CUSTOMER", custCtx.getCurrentRole());
            assertEquals(1L, custCtx.getTotalScopedTickets());
            assertEquals(0L, custCtx.getUnassignedNewTickets());
            assertEquals(1, custCtx.getRecentTickets().size());
            assertTrue(custCtx.getRecentTickets().get(0).getLatestPublicReply().contains("Đã kiểm tra chứng chỉ SSL VPN"));
            assertEquals(1, custCtx.getKnowledgeArticles().size());
            assertEquals("huong-dan-vpn-forticlient", custCtx.getKnowledgeArticles().get(0).getSlug());

            // Customer cannot create KB articles; Agent can
            assertThrows(ForbiddenException.class, () ->
                    chatbotContextService.createArticle(
                            KnowledgeArticleUpsertRequest.builder().title("Test").content("Nội dung").build(),
                            "customer"
                    )
            );

            when(categoryRepository.findByCode("NETWORK_VPN")).thenReturn(Optional.of(netCat));
            when(knowledgeBaseRepository.findBySlug(any())).thenReturn(Optional.empty());
            when(knowledgeBaseRepository.save(any(KnowledgeBase.class))).thenAnswer(inv -> {
                KnowledgeBase kb = inv.getArgument(0);
                kb.setId(9L);
                return kb;
            });

            KnowledgeArticleDto savedKb = chatbotContextService.createArticle(
                    KnowledgeArticleUpsertRequest.builder()
                            .title("Khắc phục lỗi VPN Gateway")
                            .categoryCode("VPN_NET")
                            .content("Bước 1: Kiểm tra port 443")
                            .build(),
                    "agent"
            );
            assertEquals(9L, savedKb.getId());
            assertEquals("NETWORK_VPN", savedKb.getCategoryCode());
        }

        @Test
        void updateStatus_forbidsAdminAndManagerEvenAfterAssignment_andRevertsToNewOnUnassign() {
            User customer = User.builder().id(5L).username("customer").role(UserRole.CUSTOMER).isActive(true).build();
            User agent = User.builder().id(3L).username("agent").fullName("Trần Văn Bình").role(UserRole.AGENT).isActive(true).build();
            User manager = User.builder().id(2L).username("manager").fullName("Lê Thị Cúc").role(UserRole.MANAGER).isActive(true).build();
            User admin = User.builder().id(1L).username("admin").fullName("Quản trị viên").role(UserRole.ADMIN).isActive(true).build();

            Ticket unassignedTicket = Ticket.builder()
                    .id(202L)
                    .ticketNumber("TIK-20261212-0202")
                    .title("Sự cố mất mạng phòng họp lớn")
                    .status(TicketStatus.NEW)
                    .creator(customer)
                    .assignee(null)
                    .build();

            when(ticketRepository.findById(202L)).thenReturn(Optional.of(unassignedTicket));
            when(userRepository.findByUsername("admin")).thenReturn(Optional.of(admin));
            when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
            when(userRepository.findByUsername("agent")).thenReturn(Optional.of(agent));

            // Admin, Manager, and unassigned Agent CANNOT accept (IN_PROGRESS / RESOLVED)
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(
                            202L,
                            UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                            "admin"
                    )
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(
                            202L,
                            UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                            "manager"
                    )
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(
                            202L,
                            UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                            "agent"
                    )
            );

            // Manager assigns Agent -> ticket moves to ASSIGNED
            when(userRepository.findById(3L)).thenReturn(Optional.of(agent));
            when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

            TicketResponse assigned = ticketService.assignTicket(
                    202L,
                    AssignTicketRequest.builder().assigneeId(3L).build(),
                    "manager"
            );
            assertEquals(TicketStatus.ASSIGNED, assigned.getStatus());
            assertNotNull(assigned.getAssignee());

            // Even AFTER assignment, BOTH Admin and Manager remain strictly forbidden from IN_PROGRESS / PENDING / RESOLVED
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(
                            202L,
                            UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                            "admin"
                    )
            );
            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(
                            202L,
                            UpdateTicketStatusRequest.builder().status(TicketStatus.RESOLVED).build(),
                            "manager"
                    )
            );

            // ONLY the assigned AGENT can transition to IN_PROGRESS / PENDING / RESOLVED
            TicketResponse accepted = ticketService.updateStatus(
                    202L,
                    UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                    "agent"
            );
            assertEquals(TicketStatus.IN_PROGRESS, accepted.getStatus());

            TicketResponse paused = ticketService.updateStatus(
                    202L,
                    UpdateTicketStatusRequest.builder().status(TicketStatus.PENDING).build(),
                    "agent"
            );
            assertEquals(TicketStatus.PENDING, paused.getStatus());

            // Unassigning a PENDING/IN_PROGRESS ticket reverts status back to NEW and re-blocks Agent
            TicketResponse unassignedAgain = ticketService.assignTicket(
                    202L,
                    AssignTicketRequest.builder().assigneeId(null).build(),
                    "manager"
            );
            assertEquals(TicketStatus.NEW, unassignedAgain.getStatus());
            assertNull(unassignedAgain.getAssignee());

            assertThrows(ForbiddenException.class, () ->
                    ticketService.updateStatus(
                            202L,
                            UpdateTicketStatusRequest.builder().status(TicketStatus.IN_PROGRESS).build(),
                            "agent"
                    )
            );
        }

        @Test
        void realtimeBroadcast_pushesPublicRepliesToBothSides_andBlocksInternalNotesAndForeignTicketsFromCustomer() throws Exception {
            ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());
            TicketRealtimeService liveRealtime = new TicketRealtimeService(ticketRepository, userRepository, mapper);

            User ownerCust = User.builder().id(5L).username("customer").fullName("Nguyễn Thu Trang").role(UserRole.CUSTOMER).isActive(true).build();
            User otherCust = User.builder().id(6L).username("other_cust").fullName("Người Dùng Khác").role(UserRole.CUSTOMER).isActive(true).build();
            User adminUser = User.builder().id(1L).username("admin").fullName("Quản trị viên Hệ thống").role(UserRole.ADMIN).isActive(true).build();

            Ticket ticket = Ticket.builder()
                    .id(303L)
                    .ticketNumber("TIK-20261212-0303")
                    .title("Kiểm tra chat realtime 2 chiều")
                    .status(TicketStatus.IN_PROGRESS)
                    .creator(ownerCust)
                    .assignee(adminUser)
                    .build();

            when(ticketRepository.findById(303L)).thenReturn(Optional.of(ticket));
            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(ownerCust));
            when(userRepository.findByUsername("other_cust")).thenReturn(Optional.of(otherCust));
            when(userRepository.findByUsername("admin")).thenReturn(Optional.of(adminUser));

            // Other customer is strictly blocked from subscribing to ticket 303
            assertThrows(ForbiddenException.class, () -> liveRealtime.validateTicketSubscription(303L, "other_cust"));

            // Owner customer and Admin register WebSocket sessions on ticket 303
            WebSocketSession custWs = mock(WebSocketSession.class);
            Map<String, Object> custAttrs = new HashMap<>();
            when(custWs.getId()).thenReturn("ws-cust-1");
            when(custWs.isOpen()).thenReturn(true);
            when(custWs.getAttributes()).thenReturn(custAttrs);

            WebSocketSession adminWs = mock(WebSocketSession.class);
            Map<String, Object> adminAttrs = new HashMap<>();
            when(adminWs.getId()).thenReturn("ws-admin-1");
            when(adminWs.isOpen()).thenReturn(true);
            when(adminWs.getAttributes()).thenReturn(adminAttrs);

            liveRealtime.registerWebSocket(303L, custWs, liveRealtime.validateTicketSubscription(303L, "customer"));
            liveRealtime.registerWebSocket(303L, adminWs, liveRealtime.validateTicketSubscription(303L, "admin"));

            // 1. Public message is pushed immediately to BOTH Customer and Admin sessions
            TicketCommentResponse publicReply = TicketCommentResponse.builder()
                    .id(901L)
                    .ticketId(303L)
                    .content("Chào bạn, kỹ thuật đang xử lý trực tiếp")
                    .isInternal(false)
                    .createdAt(OffsetDateTime.now())
                    .build();
            liveRealtime.broadcastCommentAdded(303L, "TIK-20261212-0303", publicReply);

            verify(custWs, times(1)).sendMessage(any(TextMessage.class));
            verify(adminWs, times(1)).sendMessage(any(TextMessage.class));

            // 2. Internal technical note is pushed ONLY to Admin session and NEVER to Customer session
            TicketCommentResponse internalNote = TicketCommentResponse.builder()
                    .id(902L)
                    .ticketId(303L)
                    .content("Ghi chú mật: Kiểm tra firewall nội bộ")
                    .isInternal(true)
                    .createdAt(OffsetDateTime.now())
                    .build();
            liveRealtime.broadcastCommentAdded(303L, "TIK-20261212-0303", internalNote);

            verify(custWs, times(1)).sendMessage(any(TextMessage.class)); // Still 1!
            verify(adminWs, times(2)).sendMessage(any(TextMessage.class)); // Incremented to 2!

            // 3. Unregistering WebSocket sessions removes them cleanly so no further frames are sent
            liveRealtime.unregisterWebSocket(custWs);
            liveRealtime.unregisterWebSocket(adminWs);
            liveRealtime.broadcastCommentAdded(303L, "TIK-20261212-0303", publicReply);
            verify(custWs, times(1)).sendMessage(any(TextMessage.class));
            verify(adminWs, times(2)).sendMessage(any(TextMessage.class));
        }

        @Test
        void updateStatus_formatsResolvedAndClosedCommentsMultilineWithoutRawStatusPrefix() {
            User customer = User.builder().id(10L).username("nvd").fullName("Hi NV").role(UserRole.CUSTOMER).isActive(true).build();
            User assignedAgent = User.builder().id(3L).username("agent").fullName("Trần Văn Bình").role(UserRole.AGENT).isActive(true).build();

            Ticket ticket = Ticket.builder()
                    .id(4L)
                    .ticketNumber("TIK-20261212-8722")
                    .title("ok")
                    .description("test")
                    .status(TicketStatus.IN_PROGRESS)
                    .creator(customer)
                    .assignee(assignedAgent)
                    .createdAt(OffsetDateTime.now().minusMinutes(10))
                    .build();

            when(ticketRepository.findById(4L)).thenReturn(Optional.of(ticket));
            when(userRepository.findByUsername("agent")).thenReturn(Optional.of(assignedAgent));
            when(userRepository.findByUsername("nvd")).thenReturn(Optional.of(customer));
            when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
            when(ticketCommentRepository.save(any(TicketComment.class))).thenAnswer(inv -> inv.getArgument(0));

            ticketService.updateStatus(
                    4L,
                    UpdateTicketStatusRequest.builder()
                            .status(TicketStatus.RESOLVED)
                            .solutionNote("Nguyên nhân: hi. Giải pháp: done")
                            .build(),
                    "agent"
            );

            ticketService.updateStatus(
                    4L,
                    UpdateTicketStatusRequest.builder()
                            .status(TicketStatus.CLOSED)
                            .solutionNote("Đánh giá 5/5 sao: Hài lòng")
                            .build(),
                    "nvd"
            );

            ArgumentCaptor<TicketComment> cmtCaptor = ArgumentCaptor.forClass(TicketComment.class);
            verify(ticketCommentRepository, times(2)).save(cmtCaptor.capture());
            List<TicketComment> savedComments = cmtCaptor.getAllValues();

            assertEquals(
                    "Đã hỗ trợ xử lý thành công\nNguyên nhân: hi\nGiải pháp: done",
                    savedComments.get(0).getContent()
            );
            assertFalse(savedComments.get(0).getContent().contains("[Cập nhật trạng thái"));

            assertEquals(
                    "Người dùng đã đóng ticket\nĐánh giá: 5/5 sao — Hài lòng",
                    savedComments.get(1).getContent()
            );
            assertFalse(savedComments.get(1).getContent().contains("[Cập nhật trạng thái"));
        }

        @Test
        void chatbotConfig_enforcesAdminOnlyMutation_andLiveTogglesForDbKbRoleAndHistory() {
            User admin = User.builder().id(1L).username("admin").fullName("Quản trị viên Hệ thống").role(UserRole.ADMIN).isActive(true).build();
            User manager = User.builder().id(2L).username("manager").fullName("Lê Thị Cúc").role(UserRole.MANAGER).isActive(true).build();
            User customer = User.builder().id(5L).username("customer").fullName("Nguyễn Thu Trang").role(UserRole.CUSTOMER).isActive(true).build();

            when(userRepository.findByUsername("admin")).thenReturn(Optional.of(admin));
            when(userRepository.findByUsername("manager")).thenReturn(Optional.of(manager));
            when(userRepository.findByUsername("customer")).thenReturn(Optional.of(customer));

            // Non-admin roles cannot update or reset ChatbotConfig
            assertThrows(ForbiddenException.class, () ->
                    chatbotContextService.updateChatbotConfig(ChatbotConfigDto.builder().enabled(false).build(), "manager")
            );
            assertThrows(ForbiddenException.class, () ->
                    chatbotContextService.resetChatbotConfig("customer")
            );

            ChatbotConfig activeConfig = ChatbotConfig.createDefault("admin");
            when(chatbotConfigRepository.findById(ChatbotConfig.SINGLETON_ID)).thenReturn(Optional.of(activeConfig));
            when(chatbotConfigRepository.save(any(ChatbotConfig.class))).thenAnswer(inv -> inv.getArgument(0));

            // Admin disables DB read and Knowledge Base read
            ChatbotConfigDto updatedDto = chatbotContextService.updateChatbotConfig(
                    ChatbotConfigDto.builder()
                            .allowReadDatabase(false)
                            .allowReadKnowledgeBase(false)
                            .allowExternalSearch(false)
                            .saveChatHistory(false)
                            .temperature(2.5)
                            .maxOutputTokens(99999)
                            .build(),
                    "admin"
            );

            assertFalse(updatedDto.getAllowReadDatabase());
            assertFalse(updatedDto.getAllowReadKnowledgeBase());
            assertFalse(updatedDto.getAllowExternalSearch());
            assertFalse(updatedDto.getSaveChatHistory());
            assertEquals(0.8, updatedDto.getTemperature());
            assertEquals(4096, updatedDto.getMaxOutputTokens());

            // Live context must NOT query tickets or knowledge base when toggled OFF
            ChatbotContextResponse restrictedCtx = chatbotContextService.getLiveContext("admin", "TIK-20261212-8722 VPN");
            assertEquals(0L, restrictedCtx.getTotalScopedTickets());
            assertTrue(restrictedCtx.getRecentTickets().isEmpty());
            assertTrue(restrictedCtx.getKnowledgeArticles().isEmpty());
            assertFalse(restrictedCtx.getConfig().getAllowReadDatabase());
            verify(ticketRepository, never()).count();
            verify(knowledgeBaseRepository, never()).findByStatusOrderByUsefulCountDescViewCountDesc(any());

            // Chat history logging skipped when saveChatHistory == false
            ChatbotTurnLogResponse skippedLog = chatbotContextService.logChatTurn(
                    ChatbotTurnLogRequest.builder().userMessage("Hi").botReply("Xin chào").build(),
                    "customer"
            );
            assertFalse(skippedLog.isLogged());
            verify(chatbotSessionRepository, never()).save(any(ChatbotSession.class));

            // Re-enable saveChatHistory -> logs USER and BOT messages
            chatbotContextService.updateChatbotConfig(ChatbotConfigDto.builder().saveChatHistory(true).build(), "admin");
            when(chatbotSessionRepository.save(any(ChatbotSession.class))).thenAnswer(inv -> {
                ChatbotSession s = inv.getArgument(0);
                s.setId(42L);
                return s;
            });
            when(chatbotMessageRepository.save(any(ChatbotMessage.class))).thenAnswer(inv -> inv.getArgument(0));

            ChatbotTurnLogResponse savedLog = chatbotContextService.logChatTurn(
                    ChatbotTurnLogRequest.builder().userMessage("Hỏi SLA").botReply("Trả lời SLA").build(),
                    "customer"
            );
            assertTrue(savedLog.isLogged());
            assertEquals(42L, savedLog.getSessionId());
            verify(chatbotMessageRepository, times(2)).save(any(ChatbotMessage.class));
        }
    }

    @Nested
    @WebMvcTest(controllers = com.helpdesk.controller.UserController.class)
    @Import({SecurityConfig.class, JwtAuthenticationFilter.class})
    class SecurityEntryPointTest {

        @Autowired
        private MockMvc mockMvc;

        @MockBean
        private com.helpdesk.service.UserService userService;

        @MockBean
        private com.helpdesk.security.JwtTokenProvider jwtTokenProvider;

        @MockBean
        private UserDetailsService userDetailsService;

        @Test
        void unauthenticatedProtectedEndpoint_returnsJson401WithUtf8Body() throws Exception {
            mockMvc.perform(get("/users/agents"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentType("application/json;charset=UTF-8"))
                    .andExpect(content().json("{\"success\":false,\"status\":401,\"message\":\"Vui lòng đăng nhập để tiếp tục\"}"));
        }
    }

    @Nested
    @WebMvcTest(controllers = com.helpdesk.controller.TicketController.class)
    @Import({SecurityConfig.class, JwtAuthenticationFilter.class, com.helpdesk.exception.GlobalExceptionHandler.class})
    class TicketPostMutationCompatibilityTest {

        @Autowired
        private MockMvc mockMvc;

        @MockBean
        private com.helpdesk.service.TicketService ticketService;

        @MockBean
        private com.helpdesk.service.DashboardService dashboardService;

        @MockBean
        private TicketRealtimeService ticketRealtimeService;

        @MockBean
        private com.helpdesk.security.JwtTokenProvider jwtTokenProvider;

        @MockBean
        private UserDetailsService userDetailsService;

        @Test
        void postAssignAndPostStatus_enforceManagerOnlyAssignAndAgentCustomerOnlyStatus() throws Exception {
            TicketResponse assignedResp = TicketResponse.builder()
                    .id(4L)
                    .ticketNumber("TIK-20261212-8722")
                    .status(TicketStatus.ASSIGNED)
                    .assignee(UserResponse.builder().id(3L).fullName("Nguyễn Văn Nam").role(UserRole.AGENT).build())
                    .build();
            TicketResponse inProgressResp = TicketResponse.builder()
                    .id(4L)
                    .ticketNumber("TIK-20261212-8722")
                    .status(TicketStatus.IN_PROGRESS)
                    .assignee(UserResponse.builder().id(3L).fullName("Nguyễn Văn Nam").role(UserRole.AGENT).build())
                    .build();

            when(ticketService.assignTicket(eq(4L), any(AssignTicketRequest.class), eq("manager")))
                    .thenReturn(assignedResp);
            when(ticketService.updateStatus(eq(4L), any(UpdateTicketStatusRequest.class), eq("agent")))
                    .thenReturn(inProgressResp);

            org.springframework.security.core.userdetails.User adminPrincipal =
                    new org.springframework.security.core.userdetails.User(
                            "admin", "hashed", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                    );
            UsernamePasswordAuthenticationToken adminAuth =
                    new UsernamePasswordAuthenticationToken(adminPrincipal, null, adminPrincipal.getAuthorities());

            org.springframework.security.core.userdetails.User managerPrincipal =
                    new org.springframework.security.core.userdetails.User(
                            "manager", "hashed", List.of(new SimpleGrantedAuthority("ROLE_MANAGER"))
                    );
            UsernamePasswordAuthenticationToken managerAuth =
                    new UsernamePasswordAuthenticationToken(managerPrincipal, null, managerPrincipal.getAuthorities());

            org.springframework.security.core.userdetails.User agentPrincipal =
                    new org.springframework.security.core.userdetails.User(
                            "agent", "hashed", List.of(new SimpleGrantedAuthority("ROLE_AGENT"))
                    );
            UsernamePasswordAuthenticationToken agentAuth =
                    new UsernamePasswordAuthenticationToken(agentPrincipal, null, agentPrincipal.getAuthorities());

            // 1. ADMIN and AGENT are rejected with 403 on /assign; ONLY MANAGER succeeds with 200
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/tickets/4/assign")
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication(adminAuth))
                            .contentType("application/json")
                            .content("{\"assigneeId\":3}"))
                    .andExpect(status().isForbidden());

            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/tickets/4/assign")
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication(agentAuth))
                            .contentType("application/json")
                            .content("{\"assigneeId\":3}"))
                    .andExpect(status().isForbidden());

            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/tickets/4/assign")
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication(managerAuth))
                            .contentType("application/json")
                            .content("{\"assigneeId\":3}"))
                    .andExpect(status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.success").value(true))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.data.status").value("ASSIGNED"));

            // 2. ADMIN and MANAGER are rejected with 403 on /status; assigned AGENT succeeds with 200
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/tickets/4/status")
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication(adminAuth))
                            .contentType("application/json")
                            .content("{\"status\":\"IN_PROGRESS\"}"))
                    .andExpect(status().isForbidden());

            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/tickets/4/status")
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication(managerAuth))
                            .contentType("application/json")
                            .content("{\"status\":\"IN_PROGRESS\"}"))
                    .andExpect(status().isForbidden());

            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/tickets/4/status")
                            .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication(agentAuth))
                            .contentType("application/json")
                            .content("{\"status\":\"IN_PROGRESS\"}"))
                    .andExpect(status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.success").value(true))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.data.status").value("IN_PROGRESS"));
        }
    }
}
