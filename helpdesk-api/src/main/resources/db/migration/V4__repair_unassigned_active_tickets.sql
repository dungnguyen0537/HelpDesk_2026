-- ==============================================================================
-- Flyway Migration: V4__repair_unassigned_active_tickets.sql
-- Mô tả: Đồng bộ người phụ trách cho các phiếu cũ đã chuyển sang trạng thái đang xử lý
--        trước khi áp dụng ràng buộc bắt buộc phân công, đồng thời cân bằng lại workload.
-- ==============================================================================

SELECT setval('ticket_history_id_seq', COALESCE((SELECT MAX(id) FROM ticket_history), 1), true);

WITH resolved_handlers AS (
    SELECT
        t.id AS ticket_id,
        COALESCE(
            (
                SELECT th.changed_by
                FROM ticket_history th
                JOIN users u ON u.id = th.changed_by
                WHERE th.ticket_id = t.id
                  AND u.is_active = TRUE
                  AND u.role IN ('ADMIN', 'MANAGER', 'AGENT')
                ORDER BY th.created_at DESC, th.id DESC
                LIMIT 1
            ),
            (
                SELECT tc.user_id
                FROM ticket_comments tc
                JOIN users u ON u.id = tc.user_id
                WHERE tc.ticket_id = t.id
                  AND u.is_active = TRUE
                  AND u.role IN ('ADMIN', 'MANAGER', 'AGENT')
                ORDER BY tc.created_at DESC, tc.id DESC
                LIMIT 1
            ),
            (
                SELECT u.id
                FROM users u
                WHERE u.is_active = TRUE
                  AND u.role IN ('ADMIN', 'MANAGER', 'AGENT')
                ORDER BY CASE u.role
                    WHEN 'ADMIN' THEN 1
                    WHEN 'MANAGER' THEN 2
                    ELSE 3
                END, u.id ASC
                LIMIT 1
            )
        ) AS handler_id
    FROM tickets t
    WHERE t.assignee_id IS NULL
      AND t.status IN ('ASSIGNED', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED')
),
updated_tickets AS (
    UPDATE tickets t
    SET assignee_id = rh.handler_id,
        updated_at = CURRENT_TIMESTAMP
    FROM resolved_handlers rh
    WHERE t.id = rh.ticket_id
      AND rh.handler_id IS NOT NULL
    RETURNING t.id AS ticket_id, rh.handler_id
)
INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, action, created_at)
SELECT
    ut.ticket_id,
    ut.handler_id,
    'assignee_id',
    'Chưa phân công',
    u.full_name,
    'ASSIGNED',
    CURRENT_TIMESTAMP
FROM updated_tickets ut
JOIN users u ON u.id = ut.handler_id;

UPDATE agent_profiles ap
SET current_ticket_count = COALESCE((
    SELECT COUNT(*)
    FROM tickets t
    WHERE t.assignee_id = ap.user_id
      AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')
), 0),
updated_at = CURRENT_TIMESTAMP;

SELECT setval('ticket_history_id_seq', COALESCE((SELECT MAX(id) FROM ticket_history), 1), true);
