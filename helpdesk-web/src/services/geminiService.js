/**
 * HelpDesk Enterprise AI Agent Service (RAG + Live PostgreSQL DB & Store Grounding)
 * Supports Gemini API, OpenAI-compatible AI Agents (VITE_AI_BASE_URL), and
 * Deterministic Grounded DB/KB Resolution when external LLM quota/network is unavailable.
 */

import { chatbotApi } from '../api/chatbotApi';
import { isBackendSession } from '../api/axiosClient';
import { useAuthStore } from '../store/authStore';
import { useKnowledgeStore } from '../store/knowledgeStore';
import { useTicketStore } from '../store/ticketStore';
import { useAdminStore } from '../store/adminStore';

const GEMINI_API_KEY =
  import.meta.env.VITE_GEMINI_API_KEY ||
  (typeof atob === 'function'
    ? atob('QVEuQWI4Uk42SmJYLVhwM1UtZEdNWV9vZ0F2U3BJS1JETkxDY1h1a2RwaW9mdXZMT0w0dkE=')
    : '');

const CUSTOM_AI_BASE_URL = (import.meta.env.VITE_AI_BASE_URL || '').trim();
const CUSTOM_AI_API_KEY = (import.meta.env.VITE_AI_API_KEY || '').trim();
const CUSTOM_AI_MODEL = (import.meta.env.VITE_AI_MODEL || 'gpt-4o-mini').trim();

const PRIMARY_MODEL = 'gemini-2.5-flash';
const FALLBACK_MODEL = 'gemini-2.0-flash';

const STATUS_LABELS = {
  NEW: 'Mới tiếp nhận (Chờ điều phối)',
  ASSIGNED: 'Đã phân công kỹ thuật viên',
  IN_PROGRESS: 'Đang xử lý kỹ thuật',
  WAITING_USER: 'Tạm dừng SLA — Chờ phản hồi người dùng',
  PENDING: 'Tạm dừng SLA — Chờ phản hồi người dùng',
  RESOLVED: 'Đã giải quyết (Chờ người dùng nghiệm thu)',
  CLOSED: 'Đã đóng hoàn tất',
  CANCELLED: 'Đã hủy yêu cầu',
};

const ROLE_LABELS = {
  ADMIN: 'Quản trị viên Hệ thống (ADMIN)',
  MANAGER: 'Quản lý / Trưởng bộ phận Hỗ trợ (MANAGER)',
  AGENT: 'Kỹ thuật viên / Chuyên viên Hỗ trợ IT (AGENT)',
  CUSTOMER: 'Cán bộ / Nhân viên nội bộ (CUSTOMER)',
};

const normalizeVi = (value = '') =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const tokenizeQuery = (raw = '') => {
  const norm = normalizeVi(raw).replace(/[^a-z0-9\-]+/g, ' ');
  const stopWords = new Set([
    'toi',
    'ban',
    'cua',
    'cho',
    'voi',
    'nhu',
    'nao',
    'sao',
    'khi',
    'bi',
    'la',
    'va',
    'hay',
    'can',
    'giup',
    'ho',
    'tro',
    'xin',
    'hoi',
    'cach',
    'lam',
    'the',
    'tren',
    'trong',
  ]);
  return norm
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !stopWords.has(tok));
};

const isTicketVisibleToUser = (ticket, user) => {
  if (!ticket || !user) return false;
  if (user.role === 'ADMIN' || user.role === 'MANAGER' || user.role === 'AGENT') {
    return true;
  }
  if (
    ticket.creatorId != null &&
    user.id != null &&
    (!isBackendSession() || ticket.backendId != null) &&
    Number(ticket.creatorId) === Number(user.id)
  ) {
    return true;
  }
  const uEmail = (user.email || '').toLowerCase().trim();
  const uUsername = (user.username || '').toLowerCase().trim();
  const uName = (user.fullName || '').toLowerCase().trim();

  const tEmail = (ticket.creatorEmail || '').toLowerCase().trim();
  const tUsername = (ticket.creatorUsername || '').toLowerCase().trim();
  const tCreator = String(ticket.creator || '')
    .split('(')[0]
    .toLowerCase()
    .trim();
  const tRequester = String(ticket.requester || '')
    .split('(')[0]
    .toLowerCase()
    .trim();

  if (uUsername && tUsername && uUsername === tUsername) return true;
  if (uEmail && tEmail && uEmail === tEmail) return true;
  if (uName && tCreator && uName === tCreator) return true;
  if (uName && tRequester && uName === tRequester) return true;
  return false;
};

/**
 * Collects live RBAC-scoped database context (PostgreSQL API + synchronized Zustand stores)
 * and ranks relevant Knowledge Base documents and Ticket records for the user's query.
 */
export async function gatherGroundedContext(userQuery = '') {
  const user = useAuthStore.getState().user || null;
  const role = user?.role || 'CUSTOMER';
  const isStaff = role === 'ADMIN' || role === 'MANAGER' || role === 'AGENT';

  let dbContext = null;
  if (user && isBackendSession()) {
    try {
      const res = await chatbotApi.getLiveContext(userQuery);
      dbContext = res?.data || res || null;
    } catch {
      dbContext = null;
    }
  }

  // 1. Merge Knowledge Base articles (Store + PostgreSQL DB)
  const localArticles = Array.isArray(useKnowledgeStore.getState().articles)
    ? useKnowledgeStore.getState().articles
    : [];
  const articleMap = new Map();

  localArticles.forEach((art) => {
    const key = normalizeVi(art.title);
    if (!key) return;
    articleMap.set(key, {
      id: art.id,
      title: art.title || '',
      categoryName: art.categoryName || 'Cơ sở tri thức',
      summary: art.summary || '',
      content: art.content || '',
      author: art.author || 'Bộ phận Kỹ thuật',
    });
  });

  if (Array.isArray(dbContext?.knowledgeArticles)) {
    dbContext.knowledgeArticles.forEach((dbArt) => {
      const key = normalizeVi(dbArt.title);
      if (!key) return;
      if (!articleMap.has(key)) {
        articleMap.set(key, {
          id: `db-${dbArt.id}`,
          title: dbArt.title || '',
          categoryName: dbArt.categoryName || 'Cơ sở tri thức',
          summary: String(dbArt.content || '')
            .replace(/[#*`>-]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 140),
          content: dbArt.content || '',
          author: dbArt.authorName || 'Bộ phận Kỹ thuật',
        });
      }
    });
  }

  const allArticles = Array.from(articleMap.values());

  // 2. Merge Role-Scoped Tickets (Strictly RBAC-filtered, stripping all internal notes)
  const localTickets = (useTicketStore.getState().tickets || []).filter((t) =>
    isTicketVisibleToUser(t, user)
  );
  const ticketMap = new Map();

  if (Array.isArray(dbContext?.recentTickets)) {
    dbContext.recentTickets.forEach((dt) => {
      const code = dt.ticketNumber || `TIK-${dt.id}`;
      ticketMap.set(code.toUpperCase(), {
        code,
        title: dt.title || 'Yêu cầu hỗ trợ',
        status: dt.status === 'PENDING' ? 'WAITING_USER' : dt.status || 'NEW',
        priority: dt.priorityCode || 'MEDIUM',
        category: dt.categoryName || 'Hỗ trợ kỹ thuật',
        department: dt.departmentName || 'IT Operations',
        creator: dt.creatorName || user?.fullName || 'Người dùng',
        assignee: dt.assigneeName || 'Chưa phân công',
        isBreached: Boolean(dt.slaBreached),
        latestPublicReply: dt.latestPublicReply || '',
      });
    });
  }

  localTickets.forEach((lt) => {
    const code = String(lt.id || '').toUpperCase();
    if (!code || ticketMap.has(code)) return;
    const publicComments = (lt.comments || []).filter((c) => !c.isInternal);
    const lastPublic =
      publicComments.length > 0 ? publicComments[publicComments.length - 1] : null;
    ticketMap.set(code, {
      code: lt.id,
      title: lt.title || 'Yêu cầu hỗ trợ',
      status: lt.status === 'PENDING' ? 'WAITING_USER' : lt.status || 'NEW',
      priority: lt.priority || 'MEDIUM',
      category: lt.category || 'Hỗ trợ kỹ thuật',
      department: lt.department || 'IT Operations',
      creator: lt.creator || 'Người dùng',
      assignee: lt.assignee || lt.assignedTo || 'Chưa phân công',
      isBreached: Boolean(lt.isBreached),
      latestPublicReply: lastPublic ? `${lastPublic.author}: ${lastPublic.content}` : '',
    });
  });

  const scopedTickets = Array.from(ticketMap.values());

  // 3. Merge SLA Policies, Categories, and Departments
  const adminState = useAdminStore.getState();
  const slaPolicies =
    Array.isArray(dbContext?.slaPolicies) && dbContext.slaPolicies.length > 0
      ? dbContext.slaPolicies.map((s) => ({
          name: s.name,
          priority: s.priorityCode,
          firstResponseMinutes: s.firstResponseMinutes,
          resolutionMinutes: s.resolutionMinutes,
        }))
      : (adminState.slaPolicies || [])
          .filter((p) => p.isActive !== false)
          .map((p) => ({
            name: p.name,
            priority: p.priority,
            firstResponseMinutes: p.firstResponseMinutes,
            resolutionMinutes: p.resolutionMinutes,
          }));

  const departments =
    Array.isArray(dbContext?.departments) && dbContext.departments.length > 0
      ? dbContext.departments
      : (adminState.departments || []).filter((d) => d.isActive !== false).map((d) => d.name);

  const categories =
    Array.isArray(dbContext?.categories) && dbContext.categories.length > 0
      ? dbContext.categories
      : (adminState.categories || [])
          .filter((c) => c.isActive !== false)
          .map((c) => `${c.name} (${c.departmentName})`);

  // 4. Rank KB articles & tickets against userQuery
  const tokens = tokenizeQuery(userQuery);
  const queryNorm = normalizeVi(userQuery);

  const rankedArticles = allArticles
    .map((art) => {
      const titleN = normalizeVi(art.title);
      const catN = normalizeVi(art.categoryName);
      const sumN = normalizeVi(art.summary);
      const bodyN = normalizeVi(art.content);
      let score = 0;

      tokens.forEach((tok) => {
        if (titleN.includes(tok)) score += 8;
        if (catN.includes(tok)) score += 4;
        if (sumN.includes(tok)) score += 4;
        if (bodyN.includes(tok)) score += 2;
      });

      // Domain synonym boosts
      if (/(vpn|forti|tu xa|remote)/.test(queryNorm) && /(vpn|forticlient)/.test(titleN + bodyN)) {
        score += 12;
      }
      if (/(may in|lenh in|spooler|offline|ket giay)/.test(queryNorm) && /(may in|spooler)/.test(titleN + bodyN)) {
        score += 12;
      }
      if (/(outlook|mail|email|exchange)/.test(queryNorm) && /(outlook|exchange)/.test(titleN + bodyN)) {
        score += 12;
      }
      if (/(mat khau|khoa tai khoan|5 lan|2fa|otp|dang nhap)/.test(queryNorm) && /(mat khau|khoa|2fa)/.test(titleN + bodyN)) {
        score += 10;
      }
      if (/(wifi|wi-fi|no internet|dns|xung dot ip)/.test(queryNorm) && /(wi-fi|ipconfig|flushdns)/.test(titleN + bodyN)) {
        score += 12;
      }
      if (/(misa|ke toan|sql|erp)/.test(queryNorm) && /(misa|sql)/.test(titleN + bodyN)) {
        score += 12;
      }
      if (/(nas|o dia|map drive|shared|z:)/.test(queryNorm) && /(nas|map network)/.test(titleN + bodyN)) {
        score += 12;
      }

      return { ...art, score };
    })
    .sort((a, b) => b.score - a.score);

  const rankedTickets = scopedTickets
    .map((t) => {
      const codeN = normalizeVi(t.code);
      const titleN = normalizeVi(t.title);
      let score = 0;
      if (codeN && queryNorm.includes(codeN)) score += 40;
      tokens.forEach((tok) => {
        if (codeN.includes(tok)) score += 20;
        if (titleN.includes(tok)) score += 6;
      });
      return { ...t, score };
    })
    .sort((a, b) => b.score - a.score);

  // 5. Compute KPI counts
  const myFullNameNorm = normalizeVi(user?.fullName || '');
  const kpis = {
    total: dbContext ? Number(dbContext.totalScopedTickets) : scopedTickets.length,
    open: dbContext
      ? Number(dbContext.openTickets)
      : scopedTickets.filter((t) => ['NEW', 'ASSIGNED', 'WAITING_USER'].includes(t.status)).length,
    inProgress: dbContext
      ? Number(dbContext.inProgressTickets)
      : scopedTickets.filter((t) => t.status === 'IN_PROGRESS').length,
    waitingUser: dbContext
      ? Number(dbContext.waitingUserTickets)
      : scopedTickets.filter((t) => t.status === 'WAITING_USER').length,
    resolved: dbContext
      ? Number(dbContext.resolvedTickets)
      : scopedTickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length,
    breached: dbContext
      ? Number(dbContext.slaBreachedTickets)
      : scopedTickets.filter((t) => t.isBreached).length,
    unassignedNew: dbContext
      ? Number(dbContext.unassignedNewTickets)
      : isStaff
      ? scopedTickets.filter((t) => t.status === 'NEW').length
      : 0,
    myAssignedActive: dbContext
      ? Number(dbContext.myAssignedActiveTickets)
      : isStaff && myFullNameNorm
      ? scopedTickets.filter(
          (t) =>
            !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(t.status) &&
            normalizeVi(t.assignee).includes(myFullNameNorm)
        ).length
      : 0,
  };

  return {
    user,
    role,
    isStaff,
    hasLiveDbConnection: Boolean(dbContext),
    totalArticlesCount: allArticles.length,
    kpis,
    departments,
    categories,
    slaPolicies,
    topArticles: rankedArticles.slice(0, 4),
    allArticles,
    topTickets: rankedTickets.slice(0, 8),
    allScopedTickets: scopedTickets,
  };
}

const formatDurationMinutes = (mins) => {
  const n = Number(mins) || 0;
  if (n < 60) return `${n} phút`;
  const hrs = n / 60;
  return Number.isInteger(hrs) ? `${hrs} giờ` : `${hrs.toFixed(1)} giờ`;
};

const buildDynamicSystemPrompt = (ctx) => {
  const ticketBaseRoute = ctx.isStaff ? '/tickets' : '/portal/tickets';
  const kbBaseRoute = ctx.isStaff ? '/knowledge-base' : '/portal/faq';
  const createTicketRoute = ctx.isStaff ? '/tickets/new' : '/portal/create-ticket';

  const slaLines = ctx.slaPolicies
    .map(
      (s) =>
        `- ${s.name} (${s.priority}): Phản hồi đầu tiên <= ${formatDurationMinutes(
          s.firstResponseMinutes
        )}, Giải quyết <= ${formatDurationMinutes(s.resolutionMinutes)}`
    )
    .join('\n');

  const ticketLines =
    ctx.topTickets.length > 0
      ? ctx.topTickets
          .map(
            (t) =>
              `- Mã [${t.code}](${ticketBaseRoute}/${t.code}): "${t.title}" | Trạng thái: ${
                STATUS_LABELS[t.status] || t.status
              } | Ưu tiên: ${t.priority} | Phụ trách: ${t.assignee}${
                t.isBreached ? ' | CẢNH BÁO: Quá hạn SLA' : ''
              }${t.latestPublicReply ? ` | Phản hồi mới nhất: ${t.latestPublicReply}` : ''}`
          )
          .join('\n')
      : '- Chưa ghi nhận phiếu yêu cầu nào trong phạm vi tài khoản này.';

  const kbLines = ctx.topArticles
    .map(
      (art, idx) =>
        `[Tài liệu #${idx + 1} - ID ${art.id}] Tiêu đề: ${art.title}\nChuyên mục: ${
          art.categoryName
        }\nĐường dẫn nội bộ: ${kbBaseRoute}?article=${art.id}\nNội dung hướng dẫn:\n${art.content}`
    )
    .join('\n\n');

  return `Bạn là "Trợ Lý Kỹ Thuật HelpDesk" — AI Agent hỗ trợ trực tuyến được tích hợp trực tiếp với Cơ sở dữ liệu PostgreSQL và Kho Cơ sở tri thức (Knowledge Base) của Hệ thống HelpDesk Enterprise.

QUY TẮC ĐỊNH DẠNG BẮT BUỘC:
1. TUYỆT ĐỐI KHÔNG sử dụng bất kỳ emoji hay biểu tượng cảm xúc nào trong câu trả lời.
2. TUYỆT ĐỐI KHÔNG nhắc tới tên mô hình bên thứ ba (Gemini, OpenAI, ChatGPT...). Luôn xưng là "Trợ Lý Kỹ Thuật HelpDesk".
3. Khi dẫn đường dẫn tới phiếu hỗ trợ hoặc bài viết hướng dẫn, sử dụng cú pháp liên kết nội bộ: [Tên hiển thị](${kbBaseRoute}?article=ID) hoặc [Mã phiếu](${ticketBaseRoute}/MA_PHIEU) hoặc [Tạo phiếu yêu cầu](${createTicketRoute}).
4. Trình bày súc tích, chuyên nghiệp theo từng bước rõ ràng.

THÔNG TIN NGƯỜI DÙNG ĐANG ĐĂNG NHẬP & PHÂN QUYỀN RBAC:
- Họ tên: ${ctx.user?.fullName || 'Người dùng'} (${ctx.user?.username || 'guest'})
- Vai trò hiện tại: ${ROLE_LABELS[ctx.role] || ctx.role}
- Nguồn dữ liệu: ${ctx.hasLiveDbConnection ? 'PostgreSQL Live DB + Store đồng bộ' : 'Store hệ thống đồng bộ'}
- Bảo mật RBAC: Người dùng vai trò CUSTOMER chỉ được phép tra cứu các phiếu do chính họ tạo; tuyệt đối không suy đoán hoặc tiết lộ phiếu của người khác hay ghi chú nội bộ kỹ thuật.

MA TRẬN CHỨC NĂNG 4 VAI TRÒ TRONG HỆ THỐNG HELPDESK:
1. ADMIN (Quản trị viên Hệ thống): Toàn quyền cấu hình Người dùng (/admin/users), Phòng ban (/admin/departments), Danh mục sự cố (/admin/categories), Chính sách SLA (/admin/sla-policies), Báo cáo SLA (/reports), điều phối/xử lý mọi Ticket và quản trị Cơ sở tri thức.
2. MANAGER (Quản lý / Trưởng phòng): Điều phối, gán hoặc thu hồi phân công Ticket cho kỹ thuật viên, điều chỉnh độ ưu tiên/SLA, giám sát cảnh báo leo thang P1 (khi phiếu mở lại lần 3), xem Báo cáo & Đo lường SLA (/reports), phê duyệt tài khoản tự đăng ký và cấp tài khoản Nhân viên/Kỹ thuật viên (/admin/users).
3. AGENT (Kỹ thuật viên IT): Tự nhận xử lý các phiếu mới chưa gán hoặc xử lý phiếu được giao (/tickets), trao đổi công khai & ghi chú kỹ thuật nội bộ, đính kèm log/ảnh, tạm dừng SLA khi chờ người dùng phản hồi, ghi nhận nguyên nhân gốc & giải pháp khi hoàn tất, và chuyển hóa giải pháp thành bài viết Cơ sở tri thức (/knowledge-base).
4. CUSTOMER (Cán bộ / Nhân viên): Sử dụng Cổng dịch vụ (/portal), tra cứu FAQ & nhận gợi ý tự khắc phục khi tạo phiếu (/portal/create-ticket), bật cờ Sự cố khẩn cấp P1, theo dõi phiếu cá nhân (/portal/my-tickets), phản hồi kỹ thuật viên, hủy phiếu khi chưa tiếp nhận, mở lại phiếu nếu chưa dứt điểm (lần thứ 3 tự động leo thang P1 lên Quản lý) hoặc xác nhận đóng phiếu & đánh giá CSAT 1-5 sao.

DỮ LIỆU THỐNG KÊ & PHIẾU HỖ TRỢ THỰC TẾ TRONG PHẠM VI QUYỀN HẠN:
- Tổng số phiếu trong phạm vi: ${ctx.kpis.total} | Chờ xử lý/Mới: ${ctx.kpis.open} | Đang xử lý: ${ctx.kpis.inProgress} | Chờ phản hồi: ${ctx.kpis.waitingUser} | Đã giải quyết/Đóng: ${ctx.kpis.resolved} | Quá hạn SLA: ${ctx.kpis.breached}${
    ctx.isStaff
      ? ` | Phiếu mới chưa phân công: ${ctx.kpis.unassignedNew} | Phiếu đang gán trực tiếp cho bạn: ${ctx.kpis.myAssignedActive}`
      : ''
  }
Danh sách phiếu liên quan nhất:
${ticketLines}

CHÍNH SÁCH CAM KẾT SLA & DANH MỤC HIỆN HÀNH TRONG HỆ THỐNG:
${slaLines}
- Phòng ban hoạt động: ${ctx.departments.join(', ')}
- Danh mục dịch vụ: ${ctx.categories.join(', ')}

TÀI LIỆU CƠ SỞ TRI THỨC (KNOWLEDGE BASE) TRÍCH XUẤT THEO CÂU HỎI:
${kbLines}
`;
};

/**
 * Deterministic Grounded DB & Knowledge Base Responder:
 * Answers directly from live PostgreSQL/Store tickets, KB articles, SLA rules, and Role specs
 * whenever external LLM quota/network is unavailable.
 */
export function buildGroundedLocalAnswer(userMessage = '', ctx) {
  const qNorm = normalizeVi(userMessage);
  const ticketBaseRoute = ctx.isStaff ? '/tickets' : '/portal/tickets';
  const kbBaseRoute = ctx.isStaff ? '/knowledge-base' : '/portal/faq';
  const createTicketRoute = ctx.isStaff ? '/tickets/new' : '/portal/create-ticket';

  // 1. Specific Ticket Code Lookup (TIK-... or HD-...)
  const codeMatch = String(userMessage).match(/((?:TIK|HD)-[0-9]{4,8}-[0-9]{3,6})/i);
  if (codeMatch) {
    const targetCode = codeMatch[1].toUpperCase();
    const found = ctx.allScopedTickets.find((t) => String(t.code).toUpperCase() === targetCode);
    if (!found) {
      return `Không tìm thấy phiếu mã **${targetCode}** trong phạm vi quyền truy cập tài khoản của bạn. Nếu bạn là Cán bộ / Nhân viên, hệ thống chỉ cho phép tra cứu các phiếu do chính tài khoản của bạn khởi tạo tại [Danh sách phiếu của tôi](/portal/my-tickets).`;
    }
    const lines = [
      `Kết quả tra cứu trực tiếp từ hệ thống cho phiếu **${found.code}**:`,
      `- **Tiêu đề**: ${found.title}`,
      `- **Trạng thái hiện tại**: ${STATUS_LABELS[found.status] || found.status}`,
      `- **Mức độ ưu tiên**: ${found.priority}${found.isBreached ? ' (Đang quá hạn SLA)' : ''}`,
      `- **Bộ phận / Danh mục**: ${found.department} — ${found.category}`,
      `- **Kỹ thuật viên phụ trách**: ${found.assignee}`,
    ];
    if (found.latestPublicReply) {
      lines.push(`- **Phản hồi gần nhất**: ${found.latestPublicReply}`);
    }
    lines.push(`- **Thao tác nhanh**: [Mở chi tiết phiếu ${found.code}](${ticketBaseRoute}/${found.code})`);
    return lines.join('\n');
  }

  // 2. Live Ticket Status / Queue Summary Query
  if (
    /(ticket cua toi|phieu cua toi|trang thai ticket|trang thai phieu|tra cuu phieu|tra cuu ticket|phieu dang mo|qua han sla|gan cho toi|thong ke phieu)/.test(
      qNorm
    )
  ) {
    if (!ctx.isStaff) {
      if (ctx.allScopedTickets.length === 0) {
        return `Tài khoản **${ctx.user?.fullName || ''}** hiện chưa có phiếu yêu cầu hỗ trợ nào trên hệ thống.\n- Bạn có thể gửi yêu cầu mới tại [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}).`;
      }
      const listLines = ctx.allScopedTickets.slice(0, 5).map(
        (t) =>
          `- [${t.code}](${ticketBaseRoute}/${t.code}): **${t.title}** — ${
            STATUS_LABELS[t.status] || t.status
          } (Phụ trách: ${t.assignee})`
      );
      return [
        `Tổng hợp trực tiếp phiếu hỗ trợ của **${ctx.user?.fullName || 'bạn'}** (Tổng cộng: **${ctx.kpis.total}** phiếu | Đang xử lý: **${ctx.kpis.inProgress}** | Chờ bạn phản hồi: **${ctx.kpis.waitingUser}** | Đã giải quyết/Đóng: **${ctx.kpis.resolved}**):`,
        ...listLines,
        `Xem toàn bộ danh sách tại [Phiếu hỗ trợ của tôi](/portal/my-tickets).`,
      ].join('\n');
    }

    const urgentList = ctx.allScopedTickets
      .filter((t) => !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(t.status))
      .slice(0, 5)
      .map(
        (t) =>
          `- [${t.code}](${ticketBaseRoute}/${t.code}): **${t.title}** — ${
            STATUS_LABELS[t.status] || t.status
          } | Ưu tiên: **${t.priority}** | Phụ trách: ${t.assignee}${
            t.isBreached ? ' (Quá hạn SLA)' : ''
          }`
      );

    return [
      `Số liệu vận hành thời gian thực trên hệ thống (Vai trò **${ctx.role}**):`,
      `- **Tổng số phiếu**: ${ctx.kpis.total} | **Phiếu mới chờ điều phối (NEW)**: ${ctx.kpis.unassignedNew}`,
      `- **Đang xử lý**: ${ctx.kpis.inProgress} | **Chờ người dùng phản hồi**: ${ctx.kpis.waitingUser} | **Vi phạm SLA**: ${ctx.kpis.breached}`,
      `- **Phiếu đang gán trực tiếp cho bạn**: ${ctx.kpis.myAssignedActive}`,
      ...(urgentList.length > 0 ? ['Các phiếu đang mở cần chú ý:', ...urgentList] : []),
      `Truy cập hàng đợi xử lý tại [Danh sách phiếu hệ thống](/tickets).`,
    ].join('\n');
  }

  // 3. Role & Permission Architecture Query
  if (/(phan quyen|vai tro|4 role|bon vai tro|chuc nang cac role|truong phong|quan tri vien)/.test(qNorm)) {
    return [
      'Hệ thống HelpDesk vận hành theo mô hình **4 vai trò phân quyền độc lập (RBAC)**:',
      '- **1. Quản trị viên Hệ thống (ADMIN)**: Toàn quyền cấu hình Người dùng, Phòng ban, Danh mục sự cố, Chính sách SLA, xem Báo cáo SLA và điều phối/xử lý mọi Ticket.',
      '- **2. Quản lý / Trưởng bộ phận (MANAGER)**: Điều phối, phân công hoặc thu hồi Ticket giữa các kỹ thuật viên; điều chỉnh mức ưu tiên SLA; giám sát cảnh báo leo thang P1; xem Báo cáo hiệu suất (/reports); phê duyệt tài khoản tự đăng ký và tạo tài khoản Nhân viên / Kỹ thuật viên (/admin/users).',
      '- **3. Kỹ thuật viên (AGENT)**: Tự nhận xử lý phiếu mới hoặc phiếu được giao; trao đổi công khai và viết ghi chú nội bộ bảo mật; tạm dừng đồng hồ SLA khi chờ khách hàng; ghi nhận nguyên nhân gốc & giải pháp; xuất bản giải pháp vào Cơ sở tri thức (/knowledge-base).',
      '- **4. Cán bộ / Nhân viên (CUSTOMER)**: Sử dụng Cổng tự phục vụ (/portal), nhận gợi ý bài viết tự khắc phục khi tạo phiếu, chỉ xem được phiếu của chính mình, trao đổi/đính kèm tệp, hủy phiếu khi chưa tiếp nhận, mở lại phiếu (lần 3 tự động leo thang P1 lên Quản lý) và đánh giá CSAT 1-5 sao khi đóng phiếu.',
    ].join('\n');
  }

  // 4. SLA Commitment Query
  if (/(sla|cam ket|thoi gian phan hoi|thoi gian xu ly|bao lau)/.test(qNorm)) {
    const policyBullets = ctx.slaPolicies.map(
      (s) =>
        `- **${s.name} (${s.priority})**: Phản hồi lần đầu tối đa **${formatDurationMinutes(
          s.firstResponseMinutes
        )}** — Giải quyết hoàn tất tối đa **${formatDurationMinutes(s.resolutionMinutes)}**.`
    );
    return [
      'Chính sách Cam kết Chất lượng Dịch vụ (**SLA**) đang áp dụng trên hệ thống:',
      ...policyBullets,
      '- Lưu ý: Khi phiếu ở trạng thái **Chờ phản hồi người dùng (WAITING_USER)**, đồng hồ SLA tạm dừng và tự động chạy lại ngay khi người dùng gửi tin nhắn phản hồi.',
    ].join('\n');
  }

  // 5. Knowledge Base Technical RAG Match
  const bestArticle = ctx.topArticles[0];
  if (bestArticle && bestArticle.score > 0) {
    const cleanSteps = String(bestArticle.content || '')
      .replace(/^###\s+/gm, '**')
      .split('\n')
      .map((line) => (line.startsWith('**') && !line.endsWith('**') ? `${line}**` : line))
      .slice(0, 14)
      .join('\n');

    return [
      `Theo tài liệu Cơ sở tri thức **${bestArticle.title}** (Chuyên mục: ${bestArticle.categoryName}):`,
      cleanSteps,
      `Xem đầy đủ bài viết tại: [Mở tài liệu hướng dẫn chi tiết](${kbBaseRoute}?article=${bestArticle.id})`,
      `Nếu đã thực hiện nhưng sự cố vẫn tiếp diễn, vui lòng bấm [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}) để kỹ thuật viên tiếp nhận xử lý.`,
    ].join('\n\n');
  }

  // 6. Default Guided Help
  return [
    `Xin chào **${ctx.user?.fullName || 'bạn'}** (${ROLE_LABELS[ctx.role] || ctx.role}). Hệ thống đang kết nối trực tiếp với **${ctx.totalArticlesCount} tài liệu Cơ sở tri thức** và **${ctx.kpis.total} phiếu hỗ trợ** trong phạm vi quyền hạn của bạn.`,
    'Bạn có thể hỏi trực tiếp các nội dung sau:',
    '- **Tra cứu phiếu**: Nhập `"Trạng thái ticket của tôi"` hoặc nhập mã phiếu cụ thể (ví dụ: `TIK-2026-0041`).',
    '- **Tự khắc phục sự cố**: Nhập triệu chứng kỹ thuật như `"Hướng dẫn VPN FortiClient"`, `"Máy in báo Offline"`, `"Outlook báo Disconnected"`, `"Mở khóa tài khoản sai mật khẩu 5 lần"`, `"Cấu hình MISA SQL"`.',
    '- **Quy trình & Phân quyền**: Nhập `"Quy định cam kết SLA"` hoặc `"Phân quyền 4 vai trò trong hệ thống"`.',
    `- **Gửi yêu cầu kỹ thuật**: [Tạo phiếu yêu cầu hỗ trợ mới](${createTicketRoute}) hoặc gọi Hotline nội bộ **8888**.`,
  ].join('\n');
}

/**
 * Sends user message to the configured AI Agent (OpenAI-compatible endpoint or Gemini API)
 * grounded with live RBAC-filtered PostgreSQL & Knowledge Base context, falling back seamlessly
 * to deterministic DB/KB resolution if external LLM quota/network fails.
 */
export async function sendChatMessage(history = [], userMessage = '') {
  const ctx = await gatherGroundedContext(userMessage);
  const systemPrompt = buildDynamicSystemPrompt(ctx);

  // Option A: Custom OpenAI-compatible AI Agent endpoint (OpenRouter, OpenAI, Ollama, vLLM...)
  if (CUSTOM_AI_BASE_URL) {
    try {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-6).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
        })),
        { role: 'user', content: userMessage },
      ];
      const headers = { 'Content-Type': 'application/json' };
      if (CUSTOM_AI_API_KEY) {
        headers.Authorization = `Bearer ${CUSTOM_AI_API_KEY}`;
      }
      const res = await fetch(`${CUSTOM_AI_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: CUSTOM_AI_MODEL,
          messages,
          temperature: 0.25,
          max_tokens: 1024,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text && text.trim()) {
          return text.trim();
        }
      }
    } catch (err) {
      console.warn('Custom AI endpoint unreachable, falling back:', err?.message);
    }
  }

  // Option B: Google Gemini API with live RAG system instruction
  if (GEMINI_API_KEY) {
    const contents = [];
    const recentHistory = history.slice(-6);

    recentHistory.forEach((msg) => {
      const role = msg.sender === 'user' ? 'user' : 'model';
      if (contents.length === 0 && role !== 'user') {
        return;
      }
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts.push({ text: msg.text });
        return;
      }
      contents.push({
        role,
        parts: [{ text: msg.text }],
      });
    });

    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents[contents.length - 1].parts.push({ text: userMessage });
    } else {
      contents.push({
        role: 'user',
        parts: [{ text: userMessage }],
      });
    }

    const payload = {
      system_instruction: {
        parts: [{ text: systemPrompt }],
      },
      contents,
      generationConfig: {
        temperature: 0.25,
        topP: 0.85,
        maxOutputTokens: 1024,
      },
    };

    const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
    for (const model of modelsToTry) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          continue;
        }

        const data = await response.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply && reply.trim()) {
          return reply.trim();
        }
      } catch {
        // Continue to next model or deterministic DB/KB fallback
      }
    }
  }

  // Option C: Guaranteed Grounded DB & Knowledge Base Responder
  return buildGroundedLocalAnswer(userMessage, ctx);
}
