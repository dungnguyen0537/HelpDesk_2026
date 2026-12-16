-- ==============================================================================
-- HelpDesk Enterprise — Consolidated Single-File Database Schema & Seed Migration
-- Tệp duy nhất: V1__init_schema.sql (Idempotent 100% — gộp toàn bộ lược đồ 20 bảng,
-- nâng cấp cột tương thích ngược, chỉ mục, dữ liệu khởi tạo và chuẩn hóa dữ liệu)
-- ==============================================================================

-- 1. BẢNG DEPARTMENTS (Phòng ban / Bộ phận xử lý)
CREATE TABLE IF NOT EXISTS departments (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    manager_id BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_departments_code UNIQUE (code)
);

-- 2. BẢNG ROLES (Danh mục vai trò hệ thống)
CREATE TABLE IF NOT EXISTS roles (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_roles_code UNIQUE (code)
);

-- 3. BẢNG PERMISSIONS (Danh mục quyền hạn chức năng)
CREATE TABLE IF NOT EXISTS permissions (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    name VARCHAR(150) NOT NULL,
    module VARCHAR(80),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_permissions_code UNIQUE (code)
);

-- 4. BẢNG ROLE_PERMISSIONS (Bảng trung gian phân quyền theo vai trò)
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT fk_role_permissions_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

-- 5. BẢNG USERS (Tài khoản người dùng hệ thống)
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    email VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    phone_number VARCHAR(20),
    address TEXT,
    position VARCHAR(100),
    role VARCHAR(30) NOT NULL,
    department_id BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_url VARCHAR(500),
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'MANAGER', 'AGENT', 'CUSTOMER')),
    CONSTRAINT fk_users_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS position VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;

-- Bổ sung FK manager_id cho departments tham chiếu đến users (Idempotent)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_departments_manager'
    ) THEN
        ALTER TABLE departments
            ADD CONSTRAINT fk_departments_manager FOREIGN KEY (manager_id) REFERENCES users(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 6. BẢNG AGENT_PROFILES (Hồ sơ năng lực & tải công việc nhân viên phụ trách)
CREATE TABLE IF NOT EXISTS agent_profiles (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    skills TEXT,
    max_active_tickets INTEGER NOT NULL DEFAULT 5,
    current_ticket_count INTEGER NOT NULL DEFAULT 0,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    rating_avg NUMERIC(3,2) DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_agent_profiles_user UNIQUE (user_id),
    CONSTRAINT fk_agent_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_agent_profiles_counts CHECK (max_active_tickets >= 0 AND current_ticket_count >= 0)
);

-- 7. BẢNG CATEGORIES (Danh mục sự cố / yêu cầu hỗ trợ)
CREATE TABLE IF NOT EXISTS categories (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    department_id BIGINT,
    parent_id BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_categories_code UNIQUE (code),
    CONSTRAINT fk_categories_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
    CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE
);

-- 8. BẢNG PRIORITIES (Mức độ ưu tiên & ngưỡng cảnh báo)
CREATE TABLE IF NOT EXISTS priorities (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(50) NOT NULL,
    level_weight INTEGER NOT NULL,
    color_hex VARCHAR(10) DEFAULT '#707070',
    warning_threshold_percent INTEGER NOT NULL DEFAULT 20,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_priorities_code UNIQUE (code),
    CONSTRAINT uq_priorities_weight UNIQUE (level_weight)
);

ALTER TABLE priorities ADD COLUMN IF NOT EXISTS warning_threshold_percent INTEGER NOT NULL DEFAULT 20;
ALTER TABLE priorities ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

-- 9. BẢNG SLA_POLICIES (Chính sách cam kết mức độ dịch vụ SLA)
CREATE TABLE IF NOT EXISTS sla_policies (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    category_id BIGINT,
    priority_id BIGINT,
    first_response_time_minutes INTEGER NOT NULL,
    resolution_time_minutes INTEGER NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sla_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
    CONSTRAINT fk_sla_priority FOREIGN KEY (priority_id) REFERENCES priorities(id) ON DELETE SET NULL,
    CONSTRAINT chk_sla_times CHECK (first_response_time_minutes > 0 AND resolution_time_minutes > 0)
);

-- 10. BẢNG ESCALATION_RULES (Quy tắc cảnh báo & tự động leo thang SLA)
CREATE TABLE IF NOT EXISTS escalation_rules (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    category_id BIGINT,
    priority_id BIGINT,
    trigger_type VARCHAR(50) NOT NULL,
    trigger_after_minutes INTEGER NOT NULL DEFAULT 0,
    target_role VARCHAR(30) NOT NULL,
    escalate_to_user_id BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_escalation_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    CONSTRAINT fk_escalation_priority FOREIGN KEY (priority_id) REFERENCES priorities(id) ON DELETE CASCADE,
    CONSTRAINT fk_escalation_user FOREIGN KEY (escalate_to_user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 11. BẢNG TICKETS (Phiếu yêu cầu hỗ trợ & sự cố)
CREATE TABLE IF NOT EXISTS tickets (
    id BIGSERIAL PRIMARY KEY,
    ticket_number VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'NEW',
    solution TEXT,
    creator_id BIGINT NOT NULL,
    assignee_id BIGINT,
    department_id BIGINT,
    category_id BIGINT,
    priority_id BIGINT,
    sla_policy_id BIGINT,
    first_responded_at TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    sla_response_deadline TIMESTAMP WITH TIME ZONE,
    sla_resolution_deadline TIMESTAMP WITH TIME ZONE,
    sla_response_breached BOOLEAN NOT NULL DEFAULT FALSE,
    sla_resolution_breached BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tickets_number UNIQUE (ticket_number),
    CONSTRAINT chk_tickets_status CHECK (status IN ('NEW', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED', 'CANCELLED')),
    CONSTRAINT fk_tickets_creator FOREIGN KEY (creator_id) REFERENCES users(id),
    CONSTRAINT fk_tickets_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_tickets_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
    CONSTRAINT fk_tickets_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
    CONSTRAINT fk_tickets_priority FOREIGN KEY (priority_id) REFERENCES priorities(id) ON DELETE SET NULL,
    CONSTRAINT fk_tickets_sla_policy FOREIGN KEY (sla_policy_id) REFERENCES sla_policies(id) ON DELETE SET NULL
);

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS solution TEXT;

-- 12. BẢNG TICKET_HISTORY (Lịch sử kiểm toán & nhật ký xử lý phiếu)
CREATE TABLE IF NOT EXISTS ticket_history (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    changed_by BIGINT,
    field_name VARCHAR(100) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    action VARCHAR(50) NOT NULL,
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_history_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    CONSTRAINT fk_history_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
);

ALTER TABLE ticket_history ADD COLUMN IF NOT EXISTS note TEXT;

-- 13. BẢNG TICKET_COMMENTS (Trao đổi công khai & ghi chú kỹ thuật nội bộ)
CREATE TABLE IF NOT EXISTS ticket_comments (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_comments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 14. BẢNG TICKET_ATTACHMENTS (Tệp tin đính kèm của phiếu và bình luận)
CREATE TABLE IF NOT EXISTS ticket_attachments (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    comment_id BIGINT,
    uploader_id BIGINT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_attachments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    CONSTRAINT fk_attachments_comment FOREIGN KEY (comment_id) REFERENCES ticket_comments(id) ON DELETE CASCADE,
    CONSTRAINT fk_attachments_uploader FOREIGN KEY (uploader_id) REFERENCES users(id)
);

-- 15. BẢNG FEEDBACK (Đánh giá chất lượng dịch vụ CSAT)
CREATE TABLE IF NOT EXISTS feedback (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT,
    is_satisfied BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_feedback_ticket UNIQUE (ticket_id),
    CONSTRAINT chk_feedback_rating CHECK (rating >= 1 AND rating <= 5),
    CONSTRAINT fk_feedback_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    CONSTRAINT fk_feedback_customer FOREIGN KEY (customer_id) REFERENCES users(id)
);

-- 16. BẢNG NOTIFICATIONS (Thông báo hệ thống theo sự kiện phiếu & SLA)
CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,
    recipient_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    reference_id BIGINT,
    reference_type VARCHAR(50),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notifications_recipient FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 17. BẢNG KNOWLEDGE_BASE (Bài viết Cơ sở tri thức & cẩm nang hướng dẫn)
CREATE TABLE IF NOT EXISTS knowledge_base (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    category_id BIGINT,
    author_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    is_visible BOOLEAN NOT NULL DEFAULT TRUE,
    view_count INTEGER NOT NULL DEFAULT 0,
    useful_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_kb_slug UNIQUE (slug),
    CONSTRAINT chk_kb_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT fk_kb_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
    CONSTRAINT fk_kb_author FOREIGN KEY (author_id) REFERENCES users(id)
);

ALTER TABLE knowledge_base ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT TRUE;

-- 18. BẢNG ARTICLE_RATINGS (Đánh giá mức độ hữu ích của bài viết theo người dùng)
CREATE TABLE IF NOT EXISTS article_ratings (
    id BIGSERIAL PRIMARY KEY,
    article_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    is_helpful BOOLEAN NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_article_ratings_article_user UNIQUE (article_id, user_id),
    CONSTRAINT fk_article_ratings_article FOREIGN KEY (article_id) REFERENCES knowledge_base(id) ON DELETE CASCADE,
    CONSTRAINT fk_article_ratings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 19. BẢNG CHATBOT_SESSIONS (Phiên hỏi đáp với Trợ lý ảo AI Chatbot)
CREATE TABLE IF NOT EXISTS chatbot_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_chatbot_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 20. BẢNG CHATBOT_MESSAGES (Chi tiết tin nhắn trong phiên hỏi đáp Chatbot)
CREATE TABLE IF NOT EXISTS chatbot_messages (
    id BIGSERIAL PRIMARY KEY,
    chatbot_session_id BIGINT NOT NULL,
    sender_type VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_chatbot_sender_type CHECK (sender_type IN ('USER', 'BOT')),
    CONSTRAINT fk_chatbot_messages_session FOREIGN KEY (chatbot_session_id) REFERENCES chatbot_sessions(id) ON DELETE CASCADE
);

-- 21. BẢNG CHATBOT_CONFIGS (Cấu hình quản trị Trợ lý ảo AI Chatbot toàn hệ thống)
CREATE TABLE IF NOT EXISTS chatbot_configs (
    id BIGSERIAL PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    hidden_when_disabled BOOLEAN NOT NULL DEFAULT FALSE,
    allow_read_database BOOLEAN NOT NULL DEFAULT TRUE,
    allow_read_sla_catalog BOOLEAN NOT NULL DEFAULT TRUE,
    allow_read_knowledge_base BOOLEAN NOT NULL DEFAULT TRUE,
    allow_external_search BOOLEAN NOT NULL DEFAULT TRUE,
    allow_deep_reasoning BOOLEAN NOT NULL DEFAULT TRUE,
    require_problem_verification BOOLEAN NOT NULL DEFAULT TRUE,
    save_chat_history BOOLEAN NOT NULL DEFAULT TRUE,
    allow_customer_role BOOLEAN NOT NULL DEFAULT TRUE,
    allow_agent_role BOOLEAN NOT NULL DEFAULT TRUE,
    allow_manager_role BOOLEAN NOT NULL DEFAULT TRUE,
    allow_admin_role BOOLEAN NOT NULL DEFAULT TRUE,
    show_quick_suggestions BOOLEAN NOT NULL DEFAULT TRUE,
    default_suggestions_mode VARCHAR(20) NOT NULL DEFAULT 'collapsed',
    show_create_ticket_shortcut BOOLEAN NOT NULL DEFAULT TRUE,
    allow_markdown_links BOOLEAN NOT NULL DEFAULT TRUE,
    preferred_model VARCHAR(60) NOT NULL DEFAULT 'gemini-3.5-flash-lite',
    response_style VARCHAR(30) NOT NULL DEFAULT 'CONCISE',
    temperature DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    max_output_tokens INTEGER NOT NULL DEFAULT 1200,
    bot_name VARCHAR(120) NOT NULL DEFAULT 'Trợ Lý Kỹ Thuật AI HelpDesk',
    bot_subtitle VARCHAR(200) NOT NULL DEFAULT 'Tra cứu tri thức, xác minh & suy luận kỹ thuật theo phân quyền',
    welcome_message TEXT NOT NULL DEFAULT 'Xin chào **{fullName}**. Tôi là **{botName}**.\nBạn hãy nhập câu hỏi cần hỗ trợ (tra cứu mã phiếu, hướng dẫn xử lý sự cố kỹ thuật hoặc quy định hệ thống).',
    maintenance_message TEXT NOT NULL DEFAULT 'Trợ lý ảo AI hiện đang tạm ngưng hoạt động theo cấu hình của Quản trị viên. Vui lòng tạo phiếu yêu cầu hỗ trợ hoặc liên hệ Hotline nội bộ 8888 để được kỹ thuật viên phục vụ trực tiếp.',
    custom_system_instructions TEXT NOT NULL DEFAULT '',
    updated_by VARCHAR(100),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ==============================================================================
-- INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_departments_code ON departments(code);
CREATE INDEX IF NOT EXISTS idx_departments_is_active ON departments(is_active);
CREATE INDEX IF NOT EXISTS idx_roles_code ON roles(code);
CREATE INDEX IF NOT EXISTS idx_permissions_code ON permissions(code);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department_id);
CREATE INDEX IF NOT EXISTS idx_agent_profiles_user_id ON agent_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_profiles_available ON agent_profiles(is_available, current_ticket_count);
CREATE INDEX IF NOT EXISTS idx_categories_code ON categories(code);
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_department_id ON categories(department_id);
CREATE INDEX IF NOT EXISTS idx_priorities_code ON priorities(code);
CREATE INDEX IF NOT EXISTS idx_priorities_weight ON priorities(level_weight);
CREATE INDEX IF NOT EXISTS idx_sla_policies_category_priority ON sla_policies(category_id, priority_id);
CREATE INDEX IF NOT EXISTS idx_sla_policies_is_active ON sla_policies(is_active);
CREATE INDEX IF NOT EXISTS idx_escalation_rules_trigger ON escalation_rules(trigger_type, is_active);
CREATE INDEX IF NOT EXISTS idx_tickets_number ON tickets(ticket_number);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_creator ON tickets(creator_id);
CREATE INDEX IF NOT EXISTS idx_tickets_assignee ON tickets(assignee_id);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_deadline ON tickets(sla_resolution_deadline) WHERE status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED');
CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket ON ticket_comments(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_comments_user ON ticket_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket ON ticket_attachments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_comment ON ticket_attachments(comment_id);
CREATE INDEX IF NOT EXISTS idx_ticket_history_ticket ON ticket_history(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_history_action ON ticket_history(action);
CREATE INDEX IF NOT EXISTS idx_feedback_ticket_id ON feedback(ticket_id);
CREATE INDEX IF NOT EXISTS idx_feedback_rating ON feedback(rating);
CREATE INDEX IF NOT EXISTS idx_kb_slug ON knowledge_base(slug);
CREATE INDEX IF NOT EXISTS idx_kb_category_status ON knowledge_base(category_id, status);
CREATE INDEX IF NOT EXISTS idx_article_ratings_article ON article_ratings(article_id);
CREATE INDEX IF NOT EXISTS idx_chatbot_sessions_user ON chatbot_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chatbot_messages_session ON chatbot_messages(chatbot_session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read ON notifications(recipient_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);

-- ==============================================================================
-- DỮ LIỆU KHỞI TẠO CHUẨN HÓA (IDEMPOTENT SEED DATA)
-- ==============================================================================

-- 1. ROLES & PERMISSIONS
INSERT INTO roles (code, name, description) VALUES
('ADMIN', 'Quản trị viên Hệ thống', 'Quản trị cấu hình hệ thống, tài khoản, phòng ban, danh mục, SLA, Chatbot AI, xem báo cáo và giám sát ticket (không trực tiếp phân công hoặc xử lý trạng thái ticket)'),
('MANAGER', 'Quản lý / Trưởng bộ phận', 'Chỉ duy nhất Quản lý được phân công ticket cho Kỹ thuật viên (AGENT); điều chỉnh ưu tiên SLA, xem báo cáo thống kê, quản lý tri thức và phê duyệt nhân sự'),
('AGENT', 'Nhân viên phụ trách / Kỹ thuật viên', 'Chỉ xem, trao đổi, tiếp nhận (IN_PROGRESS), tạm dừng (PENDING) và giải quyết (RESOLVED) các phiếu đang được Quản lý phân công trực tiếp cho mình; quản lý cơ sở tri thức'),
('CUSTOMER', 'Người dùng / Cán bộ nhân viên', 'Tạo phiếu yêu cầu, theo dõi phiếu của chính mình, trao đổi, xác nhận kết quả, đánh giá dịch vụ và tra cứu tri thức')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description;

INSERT INTO permissions (code, name, module) VALUES
('TICKET_CREATE_OWN', 'Tạo và theo dõi phiếu yêu cầu cá nhân', 'TICKET'),
('TICKET_HANDLE_ASSIGNED', 'Tiếp nhận, tạm dừng và giải quyết phiếu được phân công (Chỉ AGENT)', 'TICKET'),
('TICKET_DISPATCH_ALL', 'Phân công Kỹ thuật viên phụ trách phiếu hỗ trợ (Chỉ MANAGER)', 'TICKET'),
('KB_READ', 'Tra cứu và đánh giá bài viết Cơ sở tri thức', 'KNOWLEDGE_BASE'),
('KB_MANAGE', 'Thêm, sửa, ẩn/hiện và xóa bài viết Cơ sở tri thức', 'KNOWLEDGE_BASE'),
('REPORT_VIEW', 'Xem và xuất báo cáo thống kê hiệu suất & SLA', 'REPORT'),
('USER_APPROVE_STAFF', 'Tạo tài khoản Nhân viên/Kỹ thuật viên và phê duyệt tự đăng ký', 'USER'),
('SYSTEM_ADMIN', 'Quản trị toàn diện tài khoản, phòng ban, danh mục, SLA và Chatbot AI', 'ADMIN'),
('CHATBOT_QUERY', 'Hỏi đáp Trợ lý ảo AI theo phạm vi phân quyền RBAC', 'CHATBOT')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    module = EXCLUDED.module;

DELETE FROM role_permissions
WHERE (role_id = (SELECT id FROM roles WHERE code = 'ADMIN')
       AND permission_id IN (SELECT id FROM permissions WHERE code IN ('TICKET_DISPATCH_ALL', 'TICKET_HANDLE_ASSIGNED')))
   OR (role_id = (SELECT id FROM roles WHERE code = 'MANAGER')
       AND permission_id IN (SELECT id FROM permissions WHERE code IN ('TICKET_HANDLE_ASSIGNED')));

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'TICKET_CREATE_OWN', 'KB_READ', 'KB_MANAGE', 'REPORT_VIEW',
    'USER_APPROVE_STAFF', 'SYSTEM_ADMIN', 'CHATBOT_QUERY'
) WHERE r.code = 'ADMIN'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'TICKET_CREATE_OWN', 'TICKET_DISPATCH_ALL',
    'KB_READ', 'KB_MANAGE', 'REPORT_VIEW', 'USER_APPROVE_STAFF', 'CHATBOT_QUERY'
) WHERE r.code = 'MANAGER'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'TICKET_HANDLE_ASSIGNED', 'KB_READ', 'KB_MANAGE', 'CHATBOT_QUERY'
) WHERE r.code = 'AGENT'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'TICKET_CREATE_OWN', 'KB_READ', 'CHATBOT_QUERY'
) WHERE r.code = 'CUSTOMER'
ON CONFLICT DO NOTHING;

-- 2. DEPARTMENTS
INSERT INTO departments (id, code, name, description, is_active) VALUES
(1, 'IT_SUPPORT', 'Phòng Hỗ trợ Kỹ thuật & Hạ tầng', 'Chịu trách nhiệm phần cứng, phần mềm, mạng và tài khoản', true),
(2, 'CUSTOMER_CARE', 'Phòng Chăm sóc Khách hàng', 'Tiếp nhận các yêu cầu dịch vụ và phản hồi trải nghiệm', true),
(3, 'HR_ADMIN', 'Phòng Nhân sự & Hành chính', 'Giải quyết thắc mắc quyền lợi nhân viên, hồ sơ, chế độ', true),
(4, 'FINANCE_ACC', 'Phòng Kế toán & Tài chính', 'Hóa đơn, thanh toán, hoàn tiền và đối soát', true)
ON CONFLICT (code) DO NOTHING;

SELECT setval('departments_id_seq', COALESCE((SELECT MAX(id) FROM departments), 1), (SELECT COUNT(*) > 0 FROM departments));

INSERT INTO departments (code, name, description, is_active)
VALUES ('MARKETING', 'Marketing & Phát triển Thị trường', 'Truyền thông, tiếp thị và phát triển thị trường', true)
ON CONFLICT (code) DO NOTHING;

-- 3. USERS (BCrypt chuẩn xác của 'password123': '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC')
INSERT INTO users (id, username, email, password_hash, full_name, phone_number, position, role, department_id, is_active) VALUES
(1, 'admin', 'admin@helpdesk.com', '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC', 'Quản trị viên Hệ thống', '0901234567', 'Quản trị viên Hệ thống', 'ADMIN', 1, true),
(2, 'manager_it', 'it.manager@helpdesk.com', '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC', 'Trưởng phòng Kỹ thuật', '0902345678', 'Trưởng phòng CNTT', 'MANAGER', 1, true),
(3, 'agent_nam', 'nam.agent@helpdesk.com', '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC', 'Nguyễn Văn Nam (Kỹ thuật viên)', '0903456789', 'Chuyên viên Hỗ trợ Kỹ thuật', 'AGENT', 1, true),
(4, 'agent_hoa', 'hoa.agent@helpdesk.com', '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC', 'Lê Thị Hoa (Chăm sóc KH)', '0904567890', 'Chuyên viên Hỗ trợ Dịch vụ', 'AGENT', 2, true),
(5, 'cust_minh', 'minh.customer@gmail.com', '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC', 'Trần Quang Minh (Khách hàng)', '0915678901', 'Nhân viên Kinh doanh', 'CUSTOMER', NULL, true),
(6, 'cust_lan', 'lan.customer@gmail.com', '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC', 'Hoàng Hương Lan (Khách hàng)', '0916789012', 'Chuyên viên Kế toán', 'CUSTOMER', NULL, true)
ON CONFLICT (username) DO NOTHING;

-- Sửa BCrypt hash lỗi từ bản seed cũ nếu còn tồn tại (không ảnh hưởng người dùng đã đổi mật khẩu)
UPDATE users
SET password_hash = '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC'
WHERE password_hash = '$2a$10$e8Z4wZ8hL4yDq1XoN.b68OUf91nJ7YF24Uf8d75eLzZ5K9U5hV6kO';

UPDATE departments SET manager_id = 2 WHERE id = 1 AND manager_id IS NULL AND EXISTS (SELECT 1 FROM users WHERE id = 2);

-- 4. AGENT PROFILES
INSERT INTO agent_profiles (user_id, skills, max_active_tickets, current_ticket_count, is_available, rating_avg)
SELECT 3, 'Network, Hardware, VPN, Windows Server, Database', 10, 1, true, 4.85
WHERE EXISTS (SELECT 1 FROM users WHERE id = 3)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO agent_profiles (user_id, skills, max_active_tickets, current_ticket_count, is_available, rating_avg)
SELECT 4, 'Customer Support, Billing, Account Access, Service Consultation', 12, 0, true, 4.90
WHERE EXISTS (SELECT 1 FROM users WHERE id = 4)
ON CONFLICT (user_id) DO NOTHING;

-- 5. PRIORITIES
INSERT INTO priorities (id, code, name, level_weight, color_hex, warning_threshold_percent, is_default, description, is_active) VALUES
(1, 'LOW', 'Thấp', 10, '#28A745', 30, false, 'Vấn đề nhỏ, không ảnh hưởng đến hoạt động chung', true),
(2, 'MEDIUM', 'Trung bình', 20, '#17A2B8', 25, true, 'Vấn đề thông thường, ảnh hưởng một vài chức năng phụ', true),
(3, 'HIGH', 'Cao', 30, '#FFC107', 20, false, 'Vấn đề ảnh hưởng nghiêm trọng tới công việc cá nhân/bộ phận', true),
(4, 'URGENT', 'Khẩn cấp', 40, '#DC3545', 15, false, 'Hệ thống ngừng trệ, ảnh hưởng toàn bộ tổ chức hoặc khách hàng lớn', true)
ON CONFLICT (code) DO NOTHING;

UPDATE priorities SET is_default = TRUE WHERE code = 'MEDIUM' AND NOT EXISTS (SELECT 1 FROM priorities WHERE is_default = TRUE);

-- 6. CATEGORIES
INSERT INTO categories (id, code, name, description, department_id, parent_id, is_active) VALUES
(1, 'HARDWARE', 'Sự cố Phần cứng', 'Hỏng hóc máy tính, máy in, thiết bị ngoại vi', 1, NULL, true),
(2, 'SOFTWARE', 'Sự cố Phần mềm & Ứng dụng', 'Lỗi ứng dụng nội bộ, office, bản quyền', 1, NULL, true),
(3, 'NETWORK', 'Mạng & Truy cập', 'Mạng LAN, Wifi, VPN, truy cập từ xa', 1, NULL, true),
(4, 'ACCOUNT', 'Tài khoản & Phân quyền', 'Quên mật khẩu, cấp mới tài khoản, phân quyền', 1, NULL, true),
(5, 'BILLING', 'Hóa đơn & Thanh toán', 'Thắc mắc cước phí, hóa đơn, thanh toán', 4, NULL, true)
ON CONFLICT (code) DO NOTHING;

SELECT setval('categories_id_seq', COALESCE((SELECT MAX(id) FROM categories), 1), (SELECT COUNT(*) > 0 FROM categories));

INSERT INTO categories (code, name, description, department_id, parent_id, is_active)
SELECT 'ASSET_ADMIN', 'Bàn giao & Thiết bị', 'Bàn giao, mượn thiết bị văn phòng, hành chính', d.id, NULL, true
FROM departments d WHERE d.code = 'HR_ADMIN' LIMIT 1
ON CONFLICT (code) DO NOTHING;

-- 7. SLA POLICIES (chỉ khởi tạo khi bảng chưa có dữ liệu)
INSERT INTO sla_policies (id, name, description, category_id, priority_id, first_response_time_minutes, resolution_time_minutes, is_active)
SELECT * FROM (VALUES
    (1::BIGINT, 'SLA Khẩn cấp - Mạng / Hạ tầng', 'Áp dụng cho sự cố mạng mức độ khẩn cấp', 3::BIGINT, 4::BIGINT, 15, 120, true),
    (2::BIGINT, 'SLA Cao - Phần cứng & Ứng dụng', 'Áp dụng cho sự cố phần cứng hoặc phần mềm ưu tiên cao', 1::BIGINT, 3::BIGINT, 30, 240, true),
    (3::BIGINT, 'SLA Chuẩn - Tài khoản', 'Áp dụng cho yêu cầu hỗ trợ tài khoản thông thường', 4::BIGINT, 2::BIGINT, 60, 480, true),
    (4::BIGINT, 'SLA Mặc định - Thấp', 'Áp dụng cho các yêu cầu chung không khẩn cấp', NULL::BIGINT, 1::BIGINT, 120, 1440, true)
) AS v(id, name, description, category_id, priority_id, first_response_time_minutes, resolution_time_minutes, is_active)
WHERE NOT EXISTS (SELECT 1 FROM sla_policies)
ON CONFLICT DO NOTHING;

-- 8. ESCALATION RULES (chỉ khởi tạo khi bảng chưa có dữ liệu)
INSERT INTO escalation_rules (id, name, description, category_id, priority_id, trigger_type, trigger_after_minutes, target_role, escalate_to_user_id, is_active)
SELECT * FROM (VALUES
    (1::BIGINT, 'Leo thang vi phạm phản hồi khẩn cấp', 'Tự động báo cáo Trưởng phòng IT khi ticket khẩn cấp chưa có phản hồi sau 15 phút', 3::BIGINT, 4::BIGINT, 'SLA_RESPONSE_BREACHED', 15, 'MANAGER', 2::BIGINT, true),
    (2::BIGINT, 'Cảnh báo sắp hết hạn xử lý mức Cao', 'Thông báo quản lý khi ticket mức cao còn 30 phút là hết hạn', 1::BIGINT, 3::BIGINT, 'SLA_RESOLUTION_NEAR_BREACH', 30, 'MANAGER', 2::BIGINT, true)
) AS v(id, name, description, category_id, priority_id, trigger_type, trigger_after_minutes, target_role, escalate_to_user_id, is_active)
WHERE NOT EXISTS (SELECT 1 FROM escalation_rules)
  AND EXISTS (SELECT 1 FROM users WHERE id = 2)
ON CONFLICT DO NOTHING;

-- 9. KNOWLEDGE BASE CƠ BẢN
INSERT INTO knowledge_base (title, slug, category_id, author_id, content, status, is_visible, view_count, useful_count)
SELECT 'Hướng dẫn kết nối VPN nội bộ an toàn', 'huong-dan-ket-noi-vpn-noi-bo-an-toan', 3, 2,
       E'### Các bước cấu hình VPN:\n1. Tải phần mềm VPN Client từ cổng nội bộ.\n2. Nhập Host Gateway: `vpn.company.com`.\n3. Đăng nhập bằng tài khoản và mã OTP Google Authenticator.',
       'PUBLISHED', true, 45, 12
WHERE EXISTS (SELECT 1 FROM users WHERE id = 2) AND EXISTS (SELECT 1 FROM categories WHERE id = 3)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO knowledge_base (title, slug, category_id, author_id, content, status, is_visible, view_count, useful_count)
SELECT 'Quy trình yêu cầu cấp tài khoản phần mềm', 'quy-trinh-yeu-cau-cap-tai-khoan-phan-mem', 4, 2,
       E'### Quy trình:\n1. Điền biểu mẫu yêu cầu có xác nhận của trưởng bộ phận.\n2. Tạo ticket trong danh mục Tài khoản & Phân quyền.',
       'PUBLISHED', true, 30, 8
WHERE EXISTS (SELECT 1 FROM users WHERE id = 2) AND EXISTS (SELECT 1 FROM categories WHERE id = 4)
ON CONFLICT (slug) DO NOTHING;

-- 10. CẤU HÌNH CHATBOT AI MẶC ĐỊNH (SINGLETON ID = 1)
INSERT INTO chatbot_configs (
    id, enabled, hidden_when_disabled, allow_read_database, allow_read_sla_catalog,
    allow_read_knowledge_base, allow_external_search, allow_deep_reasoning,
    require_problem_verification, save_chat_history, allow_customer_role,
    allow_agent_role, allow_manager_role, allow_admin_role, show_quick_suggestions,
    default_suggestions_mode, show_create_ticket_shortcut, allow_markdown_links,
    preferred_model, response_style, temperature, max_output_tokens,
    bot_name, bot_subtitle, welcome_message, maintenance_message, custom_system_instructions, updated_by
) VALUES (
    1, TRUE, FALSE, TRUE, TRUE,
    TRUE, TRUE, TRUE,
    TRUE, TRUE, TRUE,
    TRUE, TRUE, TRUE, TRUE,
    'collapsed', TRUE, TRUE,
    'gemini-3.5-flash-lite', 'CONCISE', 0.2, 1200,
    'Trợ Lý Kỹ Thuật AI HelpDesk',
    'Tra cứu tri thức, xác minh & suy luận kỹ thuật theo phân quyền',
    E'Xin chào **{fullName}**. Tôi là **{botName}**.\nBạn hãy nhập câu hỏi cần hỗ trợ (tra cứu mã phiếu, hướng dẫn xử lý sự cố kỹ thuật hoặc quy định hệ thống).',
    'Trợ lý ảo AI hiện đang tạm ngưng hoạt động theo cấu hình của Quản trị viên. Vui lòng tạo phiếu yêu cầu hỗ trợ hoặc liên hệ Hotline nội bộ 8888 để được kỹ thuật viên phục vụ trực tiếp.',
    '',
    'system'
)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- CHUẨN HÓA & BẢO TOÀN DỮ LIỆU (GỘP TỪ CÁC BẢN SỬA LỖI TRƯỚC)
-- ==============================================================================

-- 1. Tự động chuẩn hóa người phụ trách hợp lệ (bắt buộc role = 'AGENT' đang hoạt động) cho các phiếu chưa đóng
WITH resolved_handlers AS (
    SELECT
        t.id AS ticket_id,
        COALESCE(old_u.full_name, 'Chưa phân công') AS prev_assignee_name,
        COALESCE(
            (
                SELECT th.changed_by
                FROM ticket_history th
                JOIN users u ON u.id = th.changed_by
                WHERE th.ticket_id = t.id
                  AND u.is_active = TRUE
                  AND u.role = 'AGENT'
                ORDER BY th.created_at DESC, th.id DESC
                LIMIT 1
            ),
            (
                SELECT tc.user_id
                FROM ticket_comments tc
                JOIN users u ON u.id = tc.user_id
                WHERE tc.ticket_id = t.id
                  AND u.is_active = TRUE
                  AND u.role = 'AGENT'
                ORDER BY tc.created_at DESC, tc.id DESC
                LIMIT 1
            ),
            (
                SELECT u.id
                FROM users u
                WHERE u.is_active = TRUE
                  AND u.role = 'AGENT'
                ORDER BY CASE
                    WHEN t.department_id IS NOT NULL AND u.department_id = t.department_id THEN 0
                    ELSE 1
                END, u.id ASC
                LIMIT 1
            )
        ) AS handler_id
    FROM tickets t
    LEFT JOIN users old_u ON old_u.id = t.assignee_id
    WHERE t.status IN ('ASSIGNED', 'IN_PROGRESS', 'PENDING', 'RESOLVED')
      AND (
          t.assignee_id IS NULL
          OR old_u.id IS NULL
          OR old_u.role <> 'AGENT'
          OR old_u.is_active = FALSE
      )
),
updated_tickets AS (
    UPDATE tickets t
    SET assignee_id = rh.handler_id,
        updated_at = CURRENT_TIMESTAMP
    FROM resolved_handlers rh
    WHERE t.id = rh.ticket_id
      AND rh.handler_id IS NOT NULL
      AND t.assignee_id IS DISTINCT FROM rh.handler_id
    RETURNING t.id AS ticket_id, rh.handler_id, rh.prev_assignee_name
)
INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, action, created_at)
SELECT
    ut.ticket_id,
    COALESCE(
        (SELECT m.id FROM users m WHERE m.role = 'MANAGER' AND m.is_active = TRUE ORDER BY m.id ASC LIMIT 1),
        ut.handler_id
    ),
    'assignee_id',
    ut.prev_assignee_name,
    u.full_name,
    'ASSIGNED',
    CURRENT_TIMESTAMP
FROM updated_tickets ut
JOIN users u ON u.id = ut.handler_id;

-- 2. Đồng bộ tải công việc thực tế cho agent_profiles
UPDATE agent_profiles ap
SET current_ticket_count = COALESCE((
    SELECT COUNT(*)
    FROM tickets t
    WHERE t.assignee_id = ap.user_id
      AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')
), 0),
updated_at = CURRENT_TIMESTAMP;

-- 3. Chuẩn hóa định dạng bình luận chuyển trạng thái cũ (ẩn tiền tố [Cập nhật trạng thái sang ...]:)
UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang RESOLVED\]:\s*Nguyên nhân:\s*(.*?)(?:\.\s+|\r?\n+)Giải pháp:\s*(.*)$',
    E'Đã hỗ trợ xử lý thành công\nNguyên nhân: \\1\nGiải pháp: \\2'
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang RESOLVED\]:\s*Nguyên nhân:';

UPDATE ticket_comments
SET content = regexp_replace(content, '^\[Cập nhật trạng thái sang RESOLVED\]:\s*', E'Đã hỗ trợ xử lý thành công\n'),
    updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang RESOLVED\]:';

UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang CLOSED\]:\s*Đánh giá\s*:?\s*([0-9]+/5\s*sao)\s*[:\-—]\s*(.*)$',
    E'Người dùng đã đóng ticket\nĐánh giá: \\1 — \\2'
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang CLOSED\]:\s*Đánh giá';

UPDATE ticket_comments
SET content = regexp_replace(content, '^\[Cập nhật trạng thái sang CLOSED\]:\s*', E'Người dùng đã đóng ticket\n'),
    updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang CLOSED\]:';

UPDATE ticket_comments
SET content = regexp_replace(content, '^\[Cập nhật trạng thái sang CANCELLED\]:\s*(?:Lý do:\s*)?', E'Người dùng đã hủy ticket\nLý do: '),
    updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang CANCELLED\]:';

UPDATE ticket_comments
SET content = regexp_replace(content, '^\[Cập nhật trạng thái sang IN_PROGRESS\]:\s*(?:Mở lại phiếu:\s*)?', E'Người dùng đã mở lại ticket\nLý do: '),
    updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang IN_PROGRESS\]:';

UPDATE ticket_comments
SET content = regexp_replace(content, '^\[Cập nhật trạng thái sang [A-Z_]+\]:\s*', ''),
    updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang [A-Z_]+\]:';

-- ==============================================================================
-- ĐỒNG BỘ SEQUENCES AN TOÀN CHO TOÀN BỘ BẢNG BIGSERIAL
-- ==============================================================================
SELECT setval('departments_id_seq', COALESCE((SELECT MAX(id) FROM departments), 1), (SELECT COUNT(*) > 0 FROM departments));
SELECT setval('roles_id_seq', COALESCE((SELECT MAX(id) FROM roles), 1), (SELECT COUNT(*) > 0 FROM roles));
SELECT setval('permissions_id_seq', COALESCE((SELECT MAX(id) FROM permissions), 1), (SELECT COUNT(*) > 0 FROM permissions));
SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 1), (SELECT COUNT(*) > 0 FROM users));
SELECT setval('agent_profiles_id_seq', COALESCE((SELECT MAX(id) FROM agent_profiles), 1), (SELECT COUNT(*) > 0 FROM agent_profiles));
SELECT setval('categories_id_seq', COALESCE((SELECT MAX(id) FROM categories), 1), (SELECT COUNT(*) > 0 FROM categories));
SELECT setval('priorities_id_seq', COALESCE((SELECT MAX(id) FROM priorities), 1), (SELECT COUNT(*) > 0 FROM priorities));
SELECT setval('sla_policies_id_seq', COALESCE((SELECT MAX(id) FROM sla_policies), 1), (SELECT COUNT(*) > 0 FROM sla_policies));
SELECT setval('escalation_rules_id_seq', COALESCE((SELECT MAX(id) FROM escalation_rules), 1), (SELECT COUNT(*) > 0 FROM escalation_rules));
SELECT setval('tickets_id_seq', COALESCE((SELECT MAX(id) FROM tickets), 1), (SELECT COUNT(*) > 0 FROM tickets));
SELECT setval('ticket_comments_id_seq', COALESCE((SELECT MAX(id) FROM ticket_comments), 1), (SELECT COUNT(*) > 0 FROM ticket_comments));
SELECT setval('ticket_attachments_id_seq', COALESCE((SELECT MAX(id) FROM ticket_attachments), 1), (SELECT COUNT(*) > 0 FROM ticket_attachments));
SELECT setval('ticket_history_id_seq', COALESCE((SELECT MAX(id) FROM ticket_history), 1), (SELECT COUNT(*) > 0 FROM ticket_history));
SELECT setval('feedback_id_seq', COALESCE((SELECT MAX(id) FROM feedback), 1), (SELECT COUNT(*) > 0 FROM feedback));
SELECT setval('notifications_id_seq', COALESCE((SELECT MAX(id) FROM notifications), 1), (SELECT COUNT(*) > 0 FROM notifications));
SELECT setval('knowledge_base_id_seq', COALESCE((SELECT MAX(id) FROM knowledge_base), 1), (SELECT COUNT(*) > 0 FROM knowledge_base));
SELECT setval('article_ratings_id_seq', COALESCE((SELECT MAX(id) FROM article_ratings), 1), (SELECT COUNT(*) > 0 FROM article_ratings));
SELECT setval('chatbot_sessions_id_seq', COALESCE((SELECT MAX(id) FROM chatbot_sessions), 1), (SELECT COUNT(*) > 0 FROM chatbot_sessions));
SELECT setval('chatbot_messages_id_seq', COALESCE((SELECT MAX(id) FROM chatbot_messages), 1), (SELECT COUNT(*) > 0 FROM chatbot_messages));
SELECT setval('chatbot_configs_id_seq', COALESCE((SELECT MAX(id) FROM chatbot_configs), 1), (SELECT COUNT(*) > 0 FROM chatbot_configs));
