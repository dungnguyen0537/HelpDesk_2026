package com.helpdesk;

import com.helpdesk.config.SecurityConfig;
import com.helpdesk.dto.dashboard.DashboardStatisticsResponse;
import com.helpdesk.dto.ticket.CreateTicketRequest;
import com.helpdesk.dto.ticket.TicketResponse;
import com.helpdesk.dto.ticket.UpdateTicketPriorityRequest;
import com.helpdesk.dto.ticket.UpdateTicketStatusRequest;
import com.helpdesk.dto.user.UpdateUserRequest;
import com.helpdesk.dto.user.UserResponse;
import com.helpdesk.entity.Category;
import com.helpdesk.entity.Department;
import com.helpdesk.entity.Priority;
import com.helpdesk.entity.SlaPolicy;
import com.helpdesk.entity.Ticket;
import com.helpdesk.entity.TicketHistory;
import com.helpdesk.entity.User;
import com.helpdesk.enums.TicketHistoryAction;
import com.helpdesk.enums.TicketStatus;
import com.helpdesk.enums.UserRole;
import com.helpdesk.exception.ConflictException;
import com.helpdesk.exception.ForbiddenException;
import com.helpdesk.repository.AgentProfileRepository;
import com.helpdesk.repository.CategoryRepository;
import com.helpdesk.repository.DepartmentRepository;
import com.helpdesk.repository.PriorityRepository;
import com.helpdesk.repository.SlaPolicyRepository;
import com.helpdesk.repository.TicketCommentRepository;
import com.helpdesk.repository.TicketHistoryRepository;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import com.helpdesk.security.JwtAuthenticationFilter;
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
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;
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
        private PasswordEncoder passwordEncoder;

        @InjectMocks
        private TicketServiceImpl ticketService;

        @InjectMocks
        private UserServiceImpl userService;

        @InjectMocks
        private DashboardServiceImpl dashboardService;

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
        void getActiveAgents_returnsActiveStaffRoles() {
            User agent = User.builder().id(3L).username("agent").fullName("Trần Văn Bình").role(UserRole.AGENT).isActive(true).build();
            User manager = User.builder().id(2L).username("manager").fullName("Lê Thị Cúc").role(UserRole.MANAGER).isActive(true).build();

            when(userRepository.findByRoleInAndIsActiveTrueOrderByFullNameAsc(
                    List.of(UserRole.ADMIN, UserRole.MANAGER, UserRole.AGENT)
            )).thenReturn(List.of(manager, agent));

            List<UserResponse> result = userService.getActiveAgents();
            assertEquals(2, result.size());
            assertEquals(UserRole.MANAGER, result.get(0).getRole());
            assertEquals(UserRole.AGENT, result.get(1).getRole());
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
}
