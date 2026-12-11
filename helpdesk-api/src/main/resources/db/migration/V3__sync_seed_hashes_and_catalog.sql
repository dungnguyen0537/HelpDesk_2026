-- ==============================================================================
-- Flyway Migration: V3__sync_seed_hashes_and_catalog.sql
-- Mô tả: Chuẩn hóa BCrypt hash cho dữ liệu seed cũ và đồng bộ danh mục/phòng ban với Frontend
-- ==============================================================================

-- 1. Sửa BCrypt hash lỗi trong V2 sang hash chuẩn xác của 'password123' (không ảnh hưởng user đã đổi mật khẩu)
UPDATE users
SET password_hash = '$2a$10$SH1/HJqX7./yIqM4wCwqae.e2iyExxQIgsEvnpMuzv/BFDJVw3LKC'
WHERE password_hash = '$2a$10$e8Z4wZ8hL4yDq1XoN.b68OUf91nJ7YF24Uf8d75eLzZ5K9U5hV6kO';

-- 2. Đồng bộ sequences trước khi thêm bản ghi mới bằng BIGSERIAL
SELECT setval('departments_id_seq', COALESCE((SELECT MAX(id) FROM departments), 1), true);
SELECT setval('categories_id_seq', COALESCE((SELECT MAX(id) FROM categories), 1), true);
SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 1), true);

-- 3. Bổ sung phòng ban Marketing và danh mục Bàn giao & Thiết bị (idempotent theo UNIQUE code)
INSERT INTO departments (code, name, description, is_active)
VALUES ('MARKETING', 'Marketing & Phát triển Thị trường', 'Truyền thông, tiếp thị và phát triển thị trường', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO categories (code, name, description, department_id, parent_id, is_active)
SELECT 'ASSET_ADMIN', 'Bàn giao & Thiết bị', 'Bàn giao, mượn thiết bị văn phòng, hành chính', d.id, NULL, true
FROM departments d
WHERE d.code = 'HR_ADMIN'
LIMIT 1
ON CONFLICT (code) DO NOTHING;

-- 4. Đồng bộ lại sequences sau khi insert
SELECT setval('departments_id_seq', COALESCE((SELECT MAX(id) FROM departments), 1), true);
SELECT setval('categories_id_seq', COALESCE((SELECT MAX(id) FROM categories), 1), true);
