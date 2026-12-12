package com.helpdesk.config;

import com.helpdesk.entity.AgentProfile;
import com.helpdesk.entity.Category;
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
import com.helpdesk.repository.AgentProfileRepository;
import com.helpdesk.repository.CategoryRepository;
import com.helpdesk.repository.DepartmentRepository;
import com.helpdesk.repository.KnowledgeBaseRepository;
import com.helpdesk.repository.PriorityRepository;
import com.helpdesk.repository.SlaPolicyRepository;
import com.helpdesk.repository.TicketCommentRepository;
import com.helpdesk.repository.TicketHistoryRepository;
import com.helpdesk.repository.TicketRepository;
import com.helpdesk.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final CategoryRepository categoryRepository;
    private final PriorityRepository priorityRepository;
    private final SlaPolicyRepository slaPolicyRepository;
    private final TicketRepository ticketRepository;
    private final TicketCommentRepository ticketCommentRepository;
    private final TicketHistoryRepository ticketHistoryRepository;
    private final AgentProfileRepository agentProfileRepository;
    private final KnowledgeBaseRepository knowledgeBaseRepository;
    private final PasswordEncoder passwordEncoder;

    private static final String LEGACY_INVALID_BCRYPT_HASH = "$2a$10$e8Z4wZ8hL4yDq1XoN.b68OUf91nJ7YF24Uf8d75eLzZ5K9U5hV6kO";

    @Override
    @Transactional
    public void run(String... args) {
        // Tự động sửa các tài khoản seed cũ bị gắn BCrypt hash lỗi và đảm bảo admin không bao giờ bị khóa bởi seed cũ
        userRepository.findAll().forEach(existing -> {
            if (LEGACY_INVALID_BCRYPT_HASH.equals(existing.getPasswordHash())) {
                existing.setPasswordHash(passwordEncoder.encode("password123"));
                userRepository.save(existing);
            }
        });
        userRepository.findByUsername("admin").ifPresent(existingAdmin -> {
            if (existingAdmin.getLastLoginAt() == null && !passwordEncoder.matches("password123", existingAdmin.getPasswordHash())) {
                existingAdmin.setPasswordHash(passwordEncoder.encode("password123"));
                existingAdmin.setIsActive(true);
                userRepository.save(existingAdmin);
            }
        });

        // Đảm bảo phòng ban thứ 5 (MARKETING) và danh mục thứ 5 (ASSET_ADMIN) luôn tồn tại đồng bộ với Frontend
        Department hrDeptEnsure = createDepartmentIfNotFound("HR_ADMIN", "Hành chính - Nhân sự", "Quản lý nhân sự, hồ sơ, phúc lợi nhân viên");
        createDepartmentIfNotFound("MARKETING", "Marketing & Phát triển Thị trường", "Truyền thông, tiếp thị và phát triển thị trường");
        createCategoryIfNotFound("ASSET_ADMIN", "Bàn giao & Thiết bị", "Bàn giao, mượn thiết bị văn phòng, hành chính", hrDeptEnsure);
        seedCoreKnowledgeBaseIfMissing();

        // Đảm bảo luôn có 4 tài khoản chuẩn (admin/manager/agent/customer - password123) ngay cả khi Flyway V2 đã seed
        if (userRepository.existsByUsername("manager") && userRepository.existsByUsername("agent") && userRepository.existsByUsername("customer")) {
            log.info("Dữ liệu tài khoản chuẩn HelpDesk đã tồn tại. Bỏ qua bước khởi tạo mẫu.");
            return;
        }

        log.info("Bắt đầu khởi tạo dữ liệu mẫu cho hệ thống HelpDesk...");

        // 1. Departments
        Department itDept = createDepartmentIfNotFound("IT_OPS", "IT Operations", "Hạ tầng kỹ thuật, IT HelpDesk, phần cứng và mạng");
        Department prodDept = createDepartmentIfNotFound("PROD_DEV", "Phát triển Sản phẩm", "Bộ phận nghiên cứu và phát triển phần mềm công nghệ");
        Department finDept = createDepartmentIfNotFound("FINANCE", "Kế toán - Tài chính", "Quản lý tài chính, hóa đơn, thanh toán");
        Department hrDept = createDepartmentIfNotFound("HR_ADMIN", "Hành chính - Nhân sự", "Quản lý nhân sự, hồ sơ, phúc lợi nhân viên");
        Department mktDept = createDepartmentIfNotFound("MARKETING", "Marketing & Phát triển Thị trường", "Truyền thông, tiếp thị và phát triển thị trường");

        // 2. Priorities
        Priority priLow = createPriorityIfNotFound("LOW", "Thấp", 10, "#28A745", "Vấn đề nhỏ, ít ảnh hưởng công việc");
        Priority priMedium = createPriorityIfNotFound("MEDIUM", "Trung bình", 20, "#17A2B8", "Vấn đề thông thường, ảnh hưởng một số tính năng");
        Priority priHigh = createPriorityIfNotFound("HIGH", "Cao", 30, "#FFC107", "Vấn đề nghiêm trọng, gián đoạn công việc");
        Priority priUrgent = createPriorityIfNotFound("URGENT", "Khẩn cấp", 40, "#DC3545", "Hệ thống dừng hoạt động, tê liệt quy trình kinh doanh");

        // 3. Categories
        Category catHardware = createCategoryIfNotFound("HARDWARE", "Phần cứng", "Hỏng hóc máy tính, máy in, phụ kiện ngoại vi", itDept);
        Category catNetwork = createCategoryIfNotFound("NETWORK_VPN", "Mạng & VPN", "Sự cố Wifi, mạng LAN, kết nối VPN từ xa", itDept);
        Category catSoftware = createCategoryIfNotFound("SOFTWARE", "Phần mềm", "Lỗi phần mềm nghiệp vụ, bản quyền, hệ điều hành", prodDept);
        Category catAccount = createCategoryIfNotFound("ACCOUNT", "Tài khoản", "Cấp mới, reset mật khẩu, phân quyền tài khoản", itDept);
        Category catAsset = createCategoryIfNotFound("ASSET_ADMIN", "Bàn giao & Thiết bị", "Bàn giao, mượn thiết bị văn phòng, hành chính", hrDept);

        // 4. SLA Policies
        SlaPolicy slaUrgent = createSlaPolicyIfNotFound("SLA Khẩn cấp", "Phản hồi trong 15 phút, giải quyết trong 2 giờ", null, priUrgent, 15, 120);
        SlaPolicy slaHigh = createSlaPolicyIfNotFound("SLA Mức độ Cao", "Phản hồi trong 30 phút, giải quyết trong 4 giờ", null, priHigh, 30, 240);
        SlaPolicy slaMedium = createSlaPolicyIfNotFound("SLA Trung bình", "Phản hồi trong 60 phút, giải quyết trong 8 giờ", null, priMedium, 60, 480);
        SlaPolicy slaLow = createSlaPolicyIfNotFound("SLA Thấp", "Phản hồi trong 2 giờ, giải quyết trong 24 giờ", null, priLow, 120, 1440);

        // 5. Users (admin/password123, agent/password123, manager/password123, customer/password123)
        String encodedPass = passwordEncoder.encode("password123");

        User adminUser = createUserIfNotFound("admin", "admin@doanhnghiep.vn", encodedPass, "Nguyễn Quang Dũng", "0901.234.567", UserRole.ADMIN, itDept);
        if (!passwordEncoder.matches("password123", adminUser.getPasswordHash()) || !Boolean.TRUE.equals(adminUser.getIsActive())) {
            adminUser.setPasswordHash(passwordEncoder.encode("password123"));
            adminUser.setIsActive(true);
            userRepository.save(adminUser);
        }
        User managerUser = createUserIfNotFound("manager", "cuc.lt@doanhnghiep.vn", encodedPass, "Lê Thị Cúc", "0902.345.678", UserRole.MANAGER, itDept);
        User agentUser = createUserIfNotFound("agent", "binh.tv@doanhnghiep.vn", encodedPass, "Trần Văn Bình", "0904.567.890", UserRole.AGENT, itDept);
        User customerUser = createUserIfNotFound("customer", "trang.nt@doanhnghiep.vn", encodedPass, "Nguyễn Thu Trang", "0912.345.678", UserRole.CUSTOMER, mktDept);

        // Set manager for itDept
        itDept.setManager(managerUser);
        departmentRepository.save(itDept);

        // Agent Profile
        if (agentProfileRepository.findByUserId(agentUser.getId()).isEmpty()) {
            AgentProfile profile = AgentProfile.builder()
                    .user(agentUser)
                    .skills("Mạng LAN, VPN, Windows Server, Cài đặt phần mềm, Khắc phục phần cứng")
                    .maxActiveTickets(10)
                    .currentTicketCount(2)
                    .isAvailable(true)
                    .ratingAvg(BigDecimal.valueOf(4.90))
                    .build();
            agentProfileRepository.save(profile);
        }

        // 6. Tickets mẫu
        if (ticketRepository.count() == 0) {
            OffsetDateTime now = OffsetDateTime.now();

            // Ticket 1: VPN issue (IN_PROGRESS)
            Ticket ticket1 = Ticket.builder()
                    .ticketNumber("TIK-20260927-1001")
                    .title("Không thể kết nối vào mạng VPN nội bộ công ty")
                    .description("Khi kết nối VPN từ nhà qua client báo lỗi TLS certificate expired. Cần kết nối để xử lý công việc gấp.")
                    .status(TicketStatus.IN_PROGRESS)
                    .creator(customerUser)
                    .assignee(agentUser)
                    .department(itDept)
                    .category(catNetwork)
                    .priority(priHigh)
                    .slaPolicy(slaHigh)
                    .slaResponseDeadline(now.plusMinutes(30))
                    .slaResolutionDeadline(now.plusMinutes(240))
                    .firstRespondedAt(now.minusMinutes(10))
                    .slaResponseBreached(false)
                    .slaResolutionBreached(false)
                    .build();
            ticketRepository.save(ticket1);

            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket1)
                    .changedBy(customerUser)
                    .fieldName("status")
                    .newValue("NEW")
                    .action(TicketHistoryAction.CREATED)
                    .build());
            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket1)
                    .changedBy(managerUser)
                    .fieldName("assignee_id")
                    .newValue(agentUser.getFullName())
                    .action(TicketHistoryAction.ASSIGNED)
                    .build());
            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket1)
                    .changedBy(agentUser)
                    .fieldName("status")
                    .oldValue("ASSIGNED")
                    .newValue("IN_PROGRESS")
                    .action(TicketHistoryAction.STATUS_CHANGED)
                    .build());

            ticketCommentRepository.save(TicketComment.builder()
                    .ticket(ticket1)
                    .user(customerUser)
                    .content("Nhờ bộ phận IT hỗ trợ sớm giúp tôi, tôi cần truy cập server để cập nhật báo cáo.")
                    .isInternal(false)
                    .build());
            ticketCommentRepository.save(TicketComment.builder()
                    .ticket(ticket1)
                    .user(agentUser)
                    .content("Chào bạn, IT đã tiếp nhận và đang cập nhật chứng chỉ SSL trên Gateway VPN.")
                    .isInternal(false)
                    .build());
            ticketCommentRepository.save(TicketComment.builder()
                    .ticket(ticket1)
                    .user(agentUser)
                    .content("Ghi chú nội bộ: Cần reload nginx và gia hạn cert bot trên vpn-gw-01.")
                    .isInternal(true)
                    .build());

            // Ticket 2: Account creation (NEW)
            Ticket ticket2 = Ticket.builder()
                    .ticketNumber("TIK-20260927-1002")
                    .title("Cấp tài khoản mới cho nhân sự phòng Kế toán")
                    .description("Nhân viên mới Nguyễn Thị Mai nhận việc vào thứ Hai tuần tới. Cần cấp email @helpdesk.vn và phần mềm kế toán.")
                    .status(TicketStatus.NEW)
                    .creator(customerUser)
                    .assignee(null)
                    .department(itDept)
                    .category(catAccount)
                    .priority(priMedium)
                    .slaPolicy(slaMedium)
                    .slaResponseDeadline(now.plusMinutes(60))
                    .slaResolutionDeadline(now.plusMinutes(480))
                    .slaResponseBreached(false)
                    .slaResolutionBreached(false)
                    .build();
            ticketRepository.save(ticket2);

            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket2)
                    .changedBy(customerUser)
                    .fieldName("status")
                    .newValue("NEW")
                    .action(TicketHistoryAction.CREATED)
                    .build());

            // Ticket 3: Database failure (URGENT)
            Ticket ticket3 = Ticket.builder()
                    .ticketNumber("TIK-20260927-1003")
                    .title("Sự cố khẩn cấp: Gián đoạn kết nối hệ thống dữ liệu trung tâm")
                    .description("Hệ thống database chính gặp tình trạng connection pool timeout, các dịch vụ web nội bộ không ghi nhận được yêu cầu.")
                    .status(TicketStatus.IN_PROGRESS)
                    .creator(managerUser)
                    .assignee(agentUser)
                    .department(itDept)
                    .category(catSoftware)
                    .priority(priUrgent)
                    .slaPolicy(slaUrgent)
                    .slaResponseDeadline(now.plusMinutes(15))
                    .slaResolutionDeadline(now.plusMinutes(120))
                    .firstRespondedAt(now.minusMinutes(5))
                    .slaResponseBreached(false)
                    .slaResolutionBreached(false)
                    .build();
            ticketRepository.save(ticket3);

            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket3)
                    .changedBy(managerUser)
                    .fieldName("status")
                    .newValue("NEW")
                    .action(TicketHistoryAction.CREATED)
                    .build());
            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket3)
                    .changedBy(managerUser)
                    .fieldName("assignee_id")
                    .newValue(agentUser.getFullName())
                    .action(TicketHistoryAction.ASSIGNED)
                    .build());

            ticketCommentRepository.save(TicketComment.builder()
                    .ticket(ticket3)
                    .user(agentUser)
                    .content("Đang phân tích heap dump và kích hoạt node database dự phòng failover.")
                    .isInternal(true)
                    .build());

            // Ticket 4: Broken hardware (RESOLVED)
            Ticket ticket4 = Ticket.builder()
                    .ticketNumber("TIK-20260927-1004")
                    .title("Bàn phím máy tính bàn phòng Nhân sự bị kẹt phím Enter")
                    .description("Bàn phím Dell tại máy làm việc số 12 bị kẹt phím, cần thay thế hoặc vệ sinh.")
                    .status(TicketStatus.RESOLVED)
                    .creator(customerUser)
                    .assignee(agentUser)
                    .department(itDept)
                    .category(catHardware)
                    .priority(priLow)
                    .slaPolicy(slaLow)
                    .firstRespondedAt(now.minusHours(3))
                    .resolvedAt(now.minusHours(1))
                    .slaResponseBreached(false)
                    .slaResolutionBreached(false)
                    .build();
            ticketRepository.save(ticket4);

            ticketCommentRepository.save(TicketComment.builder()
                    .ticket(ticket4)
                    .user(agentUser)
                    .content("Đã cấp phát bàn phím mới và thu hồi bàn phím cũ về kho kỹ thuật.")
                    .isInternal(false)
                    .build());

            ticketHistoryRepository.save(TicketHistory.builder()
                    .ticket(ticket4)
                    .changedBy(agentUser)
                    .fieldName("status")
                    .oldValue("IN_PROGRESS")
                    .newValue("RESOLVED")
                    .action(TicketHistoryAction.STATUS_CHANGED)
                    .build());
        }

        log.info("Khởi tạo dữ liệu mẫu hoàn tất thành công! Sẵn sàng sử dụng.");
        seedCoreKnowledgeBaseIfMissing();
    }

    private void seedCoreKnowledgeBaseIfMissing() {
        User author = userRepository.findByUsername("admin")
                .or(() -> userRepository.findAll().stream().findFirst())
                .orElse(null);
        if (author == null) {
            return;
        }
        Category netCat = categoryRepository.findByCode("NETWORK_VPN")
                .or(() -> categoryRepository.findByCode("NETWORK"))
                .orElse(null);
        Category hwCat = categoryRepository.findByCode("HARDWARE").orElse(netCat);
        Category swCat = categoryRepository.findByCode("SOFTWARE").orElse(netCat);
        Category accCat = categoryRepository.findByCode("ACCOUNT").orElse(netCat);

        createKbIfNotFound(
                "huong-dan-forticlient-vpn-tu-xa",
                "Hướng dẫn cài đặt và cấu hình VPN FortiClient truy cập mạng cơ quan từ xa",
                netCat,
                author,
                "### Các bước cấu hình FortiClient SSL-VPN\n1. Mở FortiClient VPN, chọn Configure VPN (SSL-VPN).\n2. Remote Gateway: vpn.dshinee.site (hoặc 103.159.51.10), Port 443 (dự phòng 10443).\n3. Bỏ chọn Single Sign On, đăng nhập bằng tài khoản Domain nội bộ và mã OTP 6 số."
        );
        createKbIfNotFound(
                "xu-ly-outlook-disconnected-need-password",
                "Cách xử lý khi Microsoft Outlook báo Disconnected hoặc Need Password",
                swCat,
                author,
                "### Khắc phục lỗi xác thực Outlook\n1. Mở Windows Credential Manager -> Windows Credentials.\n2. Xóa các chứng chỉ cũ MicrosoftOffice16_Data:SSPI hoặc OneDriveCachedCredential.\n3. Khởi động lại Outlook và đăng nhập bằng mật khẩu Domain mới nhất."
        );
        createKbIfNotFound(
                "xu-ly-may-in-offline-ket-lenh-print-spooler",
                "Xử lý sự cố máy in mạng văn phòng báo Offline hoặc kẹt lệnh in (Print Spooler)",
                hwCat,
                author,
                "### Khởi động lại Print Spooler\n1. Mở Command Prompt (Run as administrator).\n2. Chạy lần lượt: net stop spooler -> xóa file trong %systemroot%\\System32\\Spool\\Printers -> net start spooler.\n3. Kiểm tra IP máy in các tầng: Tầng 2 (192.168.1.201), Tầng 3 (192.168.1.202), Tầng 4 (192.168.1.203)."
        );
        createKbIfNotFound(
                "chinh-sach-mat-khau-mo-khoa-tai-khoan-5-lan",
                "Quy tắc mật khẩu bảo mật và mở khóa tài khoản bị khóa sau 5 lần nhập sai",
                accCat,
                author,
                "### Chính sách mở khóa tài khoản\n1. Mật khẩu tối thiểu 8 ký tự, hiệu lực 90 ngày.\n2. Nhập sai 5 lần liên tiếp hệ thống tự khóa tạm thời 15 phút để chống dò mật khẩu.\n3. Trường hợp cần mở khóa khẩn cấp ngay lập tức, gọi Hotline nội bộ 8888 hoặc tạo phiếu P1."
        );
    }

    private void createKbIfNotFound(String slug, String title, Category category, User author, String content) {
        if (knowledgeBaseRepository.existsBySlug(slug)) {
            return;
        }
        knowledgeBaseRepository.save(KnowledgeBase.builder()
                .title(title)
                .slug(slug)
                .category(category)
                .author(author)
                .content(content)
                .status(KnowledgeBaseStatus.PUBLISHED)
                .viewCount(25)
                .usefulCount(10)
                .build());
    }

    private Department createDepartmentIfNotFound(String code, String name, String description) {
        return departmentRepository.findByCode(code)
                .orElseGet(() -> departmentRepository.save(Department.builder()
                        .code(code)
                        .name(name)
                        .description(description)
                        .isActive(true)
                        .build()));
    }

    private Priority createPriorityIfNotFound(String code, String name, int levelWeight, String colorHex, String description) {
        return priorityRepository.findByCode(code)
                .orElseGet(() -> priorityRepository.save(Priority.builder()
                        .code(code)
                        .name(name)
                        .levelWeight(levelWeight)
                        .colorHex(colorHex)
                        .description(description)
                        .isActive(true)
                        .build()));
    }

    private Category createCategoryIfNotFound(String code, String name, String description, Department department) {
        return categoryRepository.findByCode(code)
                .orElseGet(() -> categoryRepository.save(Category.builder()
                        .code(code)
                        .name(name)
                        .description(description)
                        .department(department)
                        .isActive(true)
                        .build()));
    }

    private SlaPolicy createSlaPolicyIfNotFound(String name, String description, Category category, Priority priority,
                                                int responseMin, int resolutionMin) {
        return slaPolicyRepository.findByPriorityAndCategoryIsNull(priority)
                .orElseGet(() -> slaPolicyRepository.save(SlaPolicy.builder()
                        .name(name)
                        .description(description)
                        .category(category)
                        .priority(priority)
                        .firstResponseTimeMinutes(responseMin)
                        .resolutionTimeMinutes(resolutionMin)
                        .isActive(true)
                        .build()));
    }

    private User createUserIfNotFound(String username, String email, String passwordHash, String fullName,
                                      String phone, UserRole role, Department department) {
        return userRepository.findByUsername(username)
                .orElseGet(() -> userRepository.save(User.builder()
                        .username(username)
                        .email(email)
                        .passwordHash(passwordHash)
                        .fullName(fullName)
                        .phoneNumber(phone)
                        .role(role)
                        .department(department)
                        .isActive(true)
                        .build()));
    }
}
