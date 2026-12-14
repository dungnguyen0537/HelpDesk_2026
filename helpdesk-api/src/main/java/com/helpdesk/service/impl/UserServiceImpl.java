package com.helpdesk.service.impl;

import com.helpdesk.dto.user.CreateUserRequest;
import com.helpdesk.dto.user.UpdateUserRequest;
import com.helpdesk.dto.user.UserResponse;
import com.helpdesk.entity.AgentProfile;
import com.helpdesk.entity.Department;
import com.helpdesk.entity.User;
import com.helpdesk.enums.TicketStatus;
import com.helpdesk.enums.UserRole;
import com.helpdesk.exception.BadRequestException;
import com.helpdesk.exception.ConflictException;
import com.helpdesk.exception.ForbiddenException;
import com.helpdesk.exception.ResourceNotFoundException;
import com.helpdesk.repository.AgentProfileRepository;
import com.helpdesk.repository.DepartmentRepository;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import com.helpdesk.service.UserService;
import com.helpdesk.util.DtoMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final AgentProfileRepository agentProfileRepository;
    private final TicketRepository ticketRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional(readOnly = true)
    public Page<UserResponse> getAllUsers(Pageable pageable) {
        return userRepository.findAll(pageable).map(DtoMapper::toUserResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsersList() {
        return userRepository.findAll().stream()
                .map(DtoMapper::toUserResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserResponse> getActiveAgents() {
        List<UserRole> staffRoles = List.of(UserRole.ADMIN, UserRole.MANAGER, UserRole.AGENT);
        Map<Long, int[]> workloadMap = new HashMap<>();

        if (ticketRepository != null) {
            List<Object[]> grouped = ticketRepository.countActiveTicketsByAssigneeAndStatus(
                    List.of(TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS, TicketStatus.PENDING)
            );
            if (grouped != null) {
                for (Object[] row : grouped) {
                    if (row == null || row.length < 3 || row[0] == null || row[1] == null || row[2] == null) {
                        continue;
                    }
                    Long assigneeId = ((Number) row[0]).longValue();
                    TicketStatus st = (TicketStatus) row[1];
                    int cnt = ((Number) row[2]).intValue();
                    int[] counts = workloadMap.computeIfAbsent(assigneeId, k -> new int[4]);
                    counts[0] += cnt; // total active
                    if (st == TicketStatus.IN_PROGRESS) {
                        counts[1] += cnt;
                    } else if (st == TicketStatus.ASSIGNED) {
                        counts[2] += cnt;
                    } else if (st == TicketStatus.PENDING) {
                        counts[3] += cnt;
                    }
                }
            }
        }

        return userRepository.findByRoleInAndIsActiveTrueOrderByFullNameAsc(staffRoles).stream()
                .map(u -> {
                    UserResponse dto = DtoMapper.toUserResponse(u);
                    int[] counts = workloadMap.getOrDefault(u.getId(), new int[4]);
                    dto.setActiveTicketCount(counts[0]);
                    dto.setInProgressTicketCount(counts[1]);
                    dto.setAssignedWaitingIntakeCount(counts[2]);
                    dto.setWaitingUserTicketCount(counts[3]);
                    if (dto.getAgentProfile() != null) {
                        dto.getAgentProfile().setCurrentTicketCount(counts[0]);
                    }
                    return dto;
                })
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public UserResponse createUser(CreateUserRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean isAdmin = auth == null || auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        UserRole targetRole = request.getRole() != null ? request.getRole() : UserRole.CUSTOMER;
        if (!isAdmin && (targetRole == UserRole.ADMIN || targetRole == UserRole.MANAGER)) {
            throw new ForbiddenException("Trưởng bộ phận chỉ được phép tạo tài khoản Kỹ thuật viên hoặc Cán bộ / Nhân viên");
        }

        String cleanUsername = request.getUsername().trim();
        String cleanEmail = request.getEmail().trim().toLowerCase();

        if (userRepository.findByUsernameIgnoreCase(cleanUsername).isPresent()) {
            throw new ConflictException("Tên tài khoản '" + cleanUsername + "' đã tồn tại");
        }

        if (userRepository.findByEmailIgnoreCase(cleanEmail).isPresent()) {
            throw new ConflictException("Email '" + cleanEmail + "' đã được sử dụng");
        }

        Department department = null;
        if (request.getDepartmentId() != null) {
            department = departmentRepository.findById(request.getDepartmentId()).orElse(null);
        }

        User user = User.builder()
                .username(cleanUsername)
                .email(cleanEmail)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .phoneNumber(request.getPhoneNumber())
                .role(request.getRole() != null ? request.getRole() : UserRole.CUSTOMER)
                .department(department)
                .isActive(true)
                .build();

        User savedUser = userRepository.save(user);

        // If creating an agent, auto create agent profile
        if (savedUser.getRole() == UserRole.AGENT) {
            AgentProfile profile = AgentProfile.builder()
                    .user(savedUser)
                    .skills("Hỗ trợ kỹ thuật chung")
                    .maxActiveTickets(5)
                    .currentTicketCount(0)
                    .isAvailable(true)
                    .ratingAvg(BigDecimal.ZERO)
                    .build();
            agentProfileRepository.save(profile);
            savedUser.setAgentProfile(profile);
        }

        return DtoMapper.toUserResponse(savedUser);
    }

    @Override
    @Transactional
    public UserResponse updateUser(Long id, UpdateUserRequest request) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", id));

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean isSelf = auth != null && user.getUsername().equalsIgnoreCase(auth.getName());
        boolean isAdmin = auth == null || auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        boolean isAdminOrManager = isAdmin || auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_MANAGER".equals(a.getAuthority()));

        if (!isAdminOrManager && !isSelf) {
            throw new ForbiddenException("Bạn không có quyền cập nhật thông tin của người dùng khác");
        }
        if (!isAdmin && !isSelf && (user.getRole() == UserRole.ADMIN || user.getRole() == UserRole.MANAGER)) {
            throw new ForbiddenException("Trưởng bộ phận không có quyền chỉnh sửa tài khoản Quản trị viên hoặc Quản lý khác");
        }

        if (request.getEmail() != null && !request.getEmail().isBlank()) {
            String cleanEmail = request.getEmail().trim().toLowerCase();
            userRepository.findByEmailIgnoreCase(cleanEmail).ifPresent(existing -> {
                if (!existing.getId().equals(user.getId())) {
                    throw new ConflictException("Email '" + cleanEmail + "' đã được sử dụng");
                }
            });
            user.setEmail(cleanEmail);
        }

        if (request.getFullName() != null) {
            user.setFullName(request.getFullName().trim());
        }

        if (request.getPhoneNumber() != null) {
            user.setPhoneNumber(request.getPhoneNumber());
        }

        if (request.getAvatarUrl() != null) {
            user.setAvatarUrl(request.getAvatarUrl());
        }

        if (request.getIsActive() != null) {
            if (!isAdminOrManager) {
                throw new ForbiddenException("Bạn không có quyền thay đổi trạng thái kích hoạt tài khoản");
            }
            if (isSelf && Boolean.FALSE.equals(request.getIsActive())) {
                throw new BadRequestException("Không thể tự khóa tài khoản đang đăng nhập");
            }
            user.setIsActive(request.getIsActive());
        }

        if (request.getRole() != null) {
            if (!isAdminOrManager && request.getRole() != user.getRole()) {
                throw new ForbiddenException("Bạn không có quyền thay đổi vai trò tài khoản");
            }
            if (isSelf && request.getRole() != user.getRole()) {
                throw new BadRequestException("Không thể tự thay đổi vai trò của tài khoản đang đăng nhập");
            }
            if (!isAdmin && request.getRole() != user.getRole()
                    && (request.getRole() == UserRole.ADMIN || request.getRole() == UserRole.MANAGER)) {
                throw new ForbiddenException("Chỉ Quản trị viên hệ thống mới có quyền cấp vai trò Quản lý hoặc Quản trị viên");
            }
            user.setRole(request.getRole());
            if (request.getRole() == UserRole.AGENT && agentProfileRepository.findByUserId(user.getId()).isEmpty()) {
                AgentProfile profile = AgentProfile.builder()
                        .user(user)
                        .skills("Hỗ trợ kỹ thuật chung")
                        .maxActiveTickets(5)
                        .currentTicketCount(0)
                        .isAvailable(true)
                        .ratingAvg(BigDecimal.ZERO)
                        .build();
                agentProfileRepository.save(profile);
                user.setAgentProfile(profile);
            }
        }

        if (request.getDepartmentId() != null && isAdminOrManager) {
            departmentRepository.findById(request.getDepartmentId())
                    .ifPresent(user::setDepartment);
        }

        User updatedUser = userRepository.save(user);
        return DtoMapper.toUserResponse(updatedUser);
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getUserById(Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", id));
        return DtoMapper.toUserResponse(user);
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getUserByUsername(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "username", username));
        return DtoMapper.toUserResponse(user);
    }

    @Override
    @Transactional
    public void deleteUser(Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", id));
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && user.getUsername().equalsIgnoreCase(auth.getName())) {
            throw new BadRequestException("Không thể tự khóa hoặc xóa tài khoản đang đăng nhập");
        }
        user.setIsActive(false);
        userRepository.save(user);
    }
}
