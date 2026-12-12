-- ==============================================================================
-- Flyway Migration: V5__format_legacy_status_comments.sql
-- Mô tả: Ẩn tiền tố "[Cập nhật trạng thái sang ...]:" trong lịch sử trao đổi công khai
--        và chuẩn hóa sang định dạng nhiều dòng rõ ràng (Đã hỗ trợ xử lý thành công / Người dùng đã đóng ticket).
-- ==============================================================================

UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang RESOLVED\]:\s*Nguyên nhân:\s*(.*?)(?:\.\s+|\r?\n+)Giải pháp:\s*(.*)$',
    E'Đã hỗ trợ xử lý thành công\nNguyên nhân: \\1\nGiải pháp: \\2'
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang RESOLVED\]:\s*Nguyên nhân:';

UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang RESOLVED\]:\s*',
    E'Đã hỗ trợ xử lý thành công\n'
),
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
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang CLOSED\]:\s*',
    E'Người dùng đã đóng ticket\n'
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang CLOSED\]:';

UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang CANCELLED\]:\s*(?:Lý do:\s*)?',
    E'Người dùng đã hủy ticket\nLý do: '
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang CANCELLED\]:';

UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang IN_PROGRESS\]:\s*(?:Mở lại phiếu:\s*)?',
    E'Người dùng đã mở lại ticket\nLý do: '
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang IN_PROGRESS\]:';

UPDATE ticket_comments
SET content = regexp_replace(
    content,
    '^\[Cập nhật trạng thái sang [A-Z_]+\]:\s*',
    ''
),
updated_at = CURRENT_TIMESTAMP
WHERE content ~ '^\[Cập nhật trạng thái sang [A-Z_]+\]:';
