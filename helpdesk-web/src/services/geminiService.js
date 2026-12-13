/**
 * HelpDesk Enterprise AI Agent Service (Strict RBAC + Read-Only Grounding + Low-Latency Streaming)
 * - Enforces caller Role permissions (ADMIN, MANAGER, AGENT, CUSTOMER) on every turn
 * - Read-only advisory boundary: never mutates or claims to mutate tickets, users, or PostgreSQL DB
 * - Intent-selective context injection: answers strictly what the user asks (never dumps unrequested system stats)
 * - Optimized for sub-second streaming via gemini-3.1-flash-lite (thinkingBudget: 0) + 20s context prefetch cache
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
    ? atob('QVEuQWI4Uk42SXMzelNvZTM1UElVcUF4cWV3S3ZEcGhEbjJlcGUxTnM0WFNzNG5pdlBVWkE=')
    : '');

const CUSTOM_AI_BASE_URL = (import.meta.env.VITE_AI_BASE_URL || '').trim();
const CUSTOM_AI_API_KEY = (import.meta.env.VITE_AI_API_KEY || '').trim();
const CUSTOM_AI_MODEL = (import.meta.env.VITE_AI_MODEL || 'gpt-4o-mini').trim();

// Adaptive model pipeline:
// - Fast path (KB match / ticket lookup / greeting): thinkingBudget = 0 (~0.8-1.5s first token)
// - Deep reasoning path (non-KB technical problem): thinkingBudget = 1024 + external technical search + problem verification
const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', supportsThinking: true, fastTimeoutMs: 8500, deepTimeoutMs: 18000 },
  { id: 'gemini-3.1-flash-lite', supportsThinking: true, fastTimeoutMs: 8500, deepTimeoutMs: 18000 },
  { id: 'gemini-3.7-flash', supportsThinking: true, fastTimeoutMs: 12000, deepTimeoutMs: 20000 },
];

const EXTERNAL_CONTEXT_CACHE = new Map();
const EXTERNAL_CONTEXT_CACHE_TTL_MS = 5 * 60 * 1000;

const DB_CONTEXT_CACHE_TTL_MS = 20000;
let liveDbContextCache = {
  cacheKey: '',
  fetchedAt: 0,
  data: null,
  inFlight: null,
};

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
  MANAGER: 'Quản lý / Trưởng bộ phận (MANAGER)',
  AGENT: 'Kỹ thuật viên IT (AGENT)',
  CUSTOMER: 'Cán bộ / Nhân viên (CUSTOMER)',
};

const ROLE_PERMISSION_RULES = {
  ADMIN:
    'Được phép TRA CỨU (chỉ đọc) số liệu ticket toàn hệ thống, cảnh báo SLA, cấu hình phòng ban/danh mục/SLA, phân quyền 4 vai trò và Cơ sở tri thức KHI NGƯỜI DÙNG CHỦ ĐỘNG HỎI.',
  MANAGER:
    'Được phép TRA CỨU (chỉ đọc) hàng đợi ticket, tiến độ SLA, điều phối phân công kỹ thuật viên, báo cáo hiệu suất và quy trình duyệt tài khoản Nhân viên/Kỹ thuật viên KHI NGƯỜI DÙNG CHỦ ĐỘNG HỎI. Không có quyền chỉnh sửa cấu trúc Phòng ban / Danh mục / Chính sách SLA gốc của Admin.',
  AGENT:
    'CHỈ ĐƯỢC PHÉP tra cứu (chỉ đọc) các phiếu hỗ trợ đã được Quản lý / Admin phân công trực tiếp cho chính tài khoản Kỹ thuật viên này, quy định SLA và tài liệu Cơ sở tri thức KHI NGƯỜI DÙNG CHỦ ĐỘNG HỎI. TUYỆT ĐỐI KHÔNG tiết lộ danh sách phiếu chưa phân công toàn hệ thống, phiếu của kỹ thuật viên khác, quản trị tài khoản hoặc báo cáo quản lý.',
  CUSTOMER:
    'CHỈ ĐƯỢC PHÉP tra cứu các phiếu do chính tài khoản này khởi tạo, tài liệu hướng dẫn Cơ sở tri thức công khai, thời gian cam kết SLA chung và thao tác trên Cổng thông tin (/portal). TUYỆT ĐỐI CẤM tiết lộ tổng số phiếu hệ thống, danh sách phiếu của người khác, hàng đợi chưa phân công, ghi chú nội bộ kỹ thuật hoặc dữ liệu quản trị.',
};

const normalizeVi = (value = '') =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const GENERIC_PROBLEM_NOISE_WORDS = new Set([
  'may',
  'tinh',
  'laptop',
  'pc',
  'computer',
  'loi',
  'su',
  'co',
  'van',
  'de',
  'khong',
  'duoc',
  'vao',
  'mo',
  'bao',
  'phan',
  'mem',
  'ung',
  'dung',
  'he',
  'thong',
  'cong',
  'ty',
  'em',
  'anh',
  'chi',
  'minh',
  'nay',
  'kia',
  'roi',
  'qua',
  'bi',
  'dang',
  'tu',
  'nhien',
  'xu',
  'ly',
  'khac',
  'phuc',
  'sua',
  'kiem',
  'tra',
]);

const tokenizeQuery = (raw = '', { excludeGenericNoise = false } = {}) => {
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
    .filter(
      (tok) =>
        tok.length >= 2 &&
        !stopWords.has(tok) &&
        (!excludeGenericNoise || !GENERIC_PROBLEM_NOISE_WORDS.has(tok))
    );
};

/**
 * Evaluates whether a technical/problem query has concrete diagnostic anchors
 * (target software/device/OS + specific error code/symptom) or requires upfront problem verification.
 */
export function evaluateProblemClarity(rawQuery = '') {
  const raw = String(rawQuery || '').trim();
  const qNorm = normalizeVi(raw);
  const specificTokens = tokenizeQuery(raw, { excludeGenericNoise: true });

  const hasErrorCode =
    /(0x[0-9a-f]{4,10}|#[a-z]{3,10}!?|\berr_[a-z0-9_]+|\bhttp\s*[45][0-9]{2}\b|\b[45][0-9]{2}\s*(bad gateway|not found|forbidden|unauthorized|internal server|service unavailable)\b|\bbsod\b)/i.test(
      raw
    );

  const hasTargetComponent =
    /(excel|word|powerpoint|office|teams|zoom|google meet|chrome|edge|firefox|safari|zalo|unikey|evkey|vietkey|autocad|photoshop|illustrator|misa|sap|erp|crm|docker|nginx|apache|postgres|postgresql|mysql|sql server|mariadb|redis|java|spring|node|npm|python|git|ssh|rdp|remote desktop|anydesk|teamviewer|ultraviewer|smb|nas|share|lan|wifi|wi-fi|vpn|forti|dns|dhcp|ip|proxy|firewall|ssl|https|cors|outlook|gmail|exchange|onedrive|sharepoint|usb|hdmi|vga|displayport|man hinh|ban phim|chuot|tai nghe|loa|am thanh|mic|microphone|camera|webcam|may in|printer|scanner|pin|adapter|sac|ram|cpu|disk|ssd|hdd|o cung|o c|o d|bitlocker|windows 10|windows 11|win 10|win 11|macos|macbook|ubuntu|linux|bios|uefi|driver|bluetooth|pdf|chu ky so|token|hoa don|bhxh|htkk)/.test(
      qNorm
    );

  const hasConcreteSymptom =
    hasErrorCode ||
    /(man hinh xanh|man hinh den|no signal|not responding|treo|do may|giat lag|100%\s*(disk|cpu|ram)|day o|full o|khong nhan|mat tieng|mat am thanh|khong nghe|khong go duoc tieng viet|loi font|vo font|sai font|nhap nhay|tu khoi dong lai|restart|khong ket noi|connection refused|timed? out|access denied|permission denied|port|xung dot|conflict|chung chi|certificate|khong tai duoc|khong luu duoc|read-only|corrupt|hong file|mat du lieu|virus|ransomware|chiem quyen|khoa may)/.test(
      qNorm
    );

  const isWellSpecified =
    (hasTargetComponent && hasConcreteSymptom) ||
    (hasErrorCode && specificTokens.length >= 2) ||
    specificTokens.length >= 6;

  const missingAspects = [];
  if (!hasTargetComponent) {
    missingAspects.push('tên phần mềm, thiết bị hoặc hệ điều hành đang gặp sự cố');
  }
  if (!hasConcreteSymptom) {
    missingAspects.push('nguyên văn thông báo lỗi / mã lỗi hiển thị hoặc triệu chứng cụ thể trên màn hình');
  }
  missingAspects.push('thời điểm bắt đầu phát sinh và phạm vi ảnh hưởng (chỉ riêng máy của bạn hay nhiều máy cùng bộ phận)');

  return {
    hasErrorCode,
    hasTargetComponent,
    hasConcreteSymptom,
    specificTokenCount: specificTokens.length,
    needsVerificationFirst: !isWellSpecified,
    missingAspects,
  };
}

/**
 * Merges recent conversation context when the user is replying with clarifying details
 * to a previous diagnostic verification question from the AI.
 */
function buildEffectiveDiagnosticQuery(history = [], currentMessage = '', currentIntent = null) {
  if (!currentIntent || currentIntent.type !== 'TECHNICAL_OR_GENERAL') {
    return currentMessage;
  }
  const recent = (Array.isArray(history) ? history : []).filter(
    (m) => m && !m.isGreeting && typeof m.text === 'string' && m.text.trim()
  );
  if (recent.length < 2) {
    return currentMessage;
  }
  const lastBot = [...recent].reverse().find((m) => m.sender === 'bot');
  const lastUser = [...recent].reverse().find((m) => m.sender === 'user');
  if (!lastBot || !lastUser) {
    return currentMessage;
  }
  const botAskedVerification =
    /(xac minh|cho biet them|cung cap them|phan mem nao|ma loi|thong bao loi|he dieu hanh|trieu chung cu the)/.test(
      normalizeVi(lastBot.text)
    );
  const prevIntent = classifyQueryIntent(lastUser.text);
  if (botAskedVerification && prevIntent.type === 'TECHNICAL_OR_GENERAL') {
    return `${lastUser.text.trim()} — Thông tin xác minh bổ sung: ${currentMessage.trim()}`;
  }
  return currentMessage;
}

const isTicketVisibleToUser = (ticket, user) => {
  if (!ticket || !user) return false;
  if (user.role === 'ADMIN' || user.role === 'MANAGER') {
    return true;
  }
  if (user.role === 'AGENT') {
    if (
      ticket.assigneeId != null &&
      user.id != null &&
      (!isBackendSession() || ticket.backendId != null) &&
      Number(ticket.assigneeId) === Number(user.id)
    ) {
      return true;
    }
    const uName = (user.fullName || '').toLowerCase().trim();
    const tAssignee = String(ticket.assignee || ticket.assignedTo || '')
      .split('(')[0]
      .toLowerCase()
      .trim();
    return Boolean(uName && tAssignee && uName === tAssignee);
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
 * Classifies the user's message intent so we ONLY inject relevant data into the LLM prompt
 * (preventing unrequested system dumps and keeping token count tiny for maximum speed).
 */
export function classifyQueryIntent(rawMessage = '') {
  const trimmed = String(rawMessage || '').trim();
  const qNorm = normalizeVi(trimmed);
  const cleanWords = qNorm.replace(/[^a-z0-9\s\-]/g, ' ').trim().split(/\s+/).filter(Boolean);

  // 1. Specific ticket code mentioned (TIK-... or HD-...)
  const codeMatch = trimmed.match(/((?:TIK|HD)-[0-9]{4,8}-[0-9]{3,6})/i);
  const ticketCode = codeMatch ? codeMatch[1].toUpperCase() : null;

  // 2. Direct DB/Data mutation command (not a "how-to" question)
  const isHowToQuestion =
    /(cach|lam sao|huong dan|quy trinh|nhu the nao|o dau|ai duoc|quyen)/.test(qNorm);
  const isMutationCommand =
    !isHowToQuestion &&
    /(hay dong|dong giup|dong luon|xoa phieu|xoa ticket|xoa user|xoa tai khoan|phan cong giup|gan phieu nay cho|gan giup|chuyen trang thai giup|cap nhat db|sua db|sua du lieu|duyet tai khoan giup|tao phieu giup|tao luon ticket)/.test(
      qNorm
    );
  if (isMutationCommand) {
    return { type: 'MUTATION_REQUEST', ticketCode };
  }

  if (ticketCode) {
    return { type: 'SPECIFIC_TICKET', ticketCode };
  }

  // 3. Pure casual greeting / thanks / acknowledgment (no technical, ticket, role, or SLA keywords)
  const hasDomainTopic =
    /(ticket|phieu|sla|vai tro|phan quyen|role|admin|manager|agent|customer|truong phong|ky thuat|vpn|forti|may in|printer|spooler|offline|outlook|mail|email|mat khau|password|khoa|2fa|otp|wifi|wi-fi|internet|misa|erp|sql|nas|o dia|thong ke|bao cao|qua han|chua phan cong|tai lieu|tri thuc|danh muc|phong ban)/.test(
      qNorm
    );

  if (
    !hasDomainTopic &&
    cleanWords.length <= 7 &&
    /^(hi|hello|hey|alo|xin chao|chao|good morning|good afternoon|cam on|thank|thanks|ok|oke|okay|da|vang|tam biet|bye)\b/.test(
      qNorm
    )
  ) {
    return { type: 'CASUAL_GREETING', ticketCode: null };
  }

  // 4. Customer attempting to query system-wide / other users' ticket statistics
  const asksSystemWideStats =
    /(toan he thong|tat ca ticket he thong|tat ca phieu trong he thong|phieu cua nguoi khac|hang doi chua phan cong|thong ke toan bo)/.test(
      qNorm
    );

  // 5. Ticket status / queue / SLA breach summary
  if (
    asksSystemWideStats ||
    /(ticket cua toi|phieu cua toi|trang thai ticket|trang thai phieu|tra cuu phieu|tra cuu ticket|phieu dang mo|qua han sla|vi pham sla|gan cho toi|thong ke phieu|danh sach phieu|hang doi|chua phan cong)/.test(
      qNorm
    )
  ) {
    return { type: 'TICKET_SUMMARY', ticketCode: null, asksSystemWideStats };
  }

  // 6. Roles & RBAC permissions
  if (
    /(phan quyen|vai tro|4 role|bon vai tro|chuc nang cac role|quyen han|rbac|truong phong|quan tri vien)/.test(
      qNorm
    )
  ) {
    return { type: 'ROLE_RBAC', ticketCode: null };
  }

  // 7. SLA policy rules
  if (/(sla|cam ket|thoi gian phan hoi|thoi gian xu ly|mtta|mttr)/.test(qNorm)) {
    return { type: 'SLA_POLICY', ticketCode: null };
  }

  // 8. Technical KB troubleshooting or general HelpDesk question
  return { type: 'TECHNICAL_OR_GENERAL', ticketCode: null };
}

async function fetchCachedBackendContext(
  user,
  query = '',
  forceTicketCode = null,
  requireQuerySearch = false
) {
  if (!user || !isBackendSession()) return null;
  const baseCacheKey = `${user.username || user.id}:${user.role || 'CUSTOMER'}`;
  const normQuery = normalizeVi(query);
  const now = Date.now();

  if (requireQuerySearch && normQuery) {
    const extKey = `${baseCacheKey}::q=${normQuery}`;
    const cachedExt = EXTERNAL_CONTEXT_CACHE.get(extKey);
    if (cachedExt && now - cachedExt.fetchedAt < EXTERNAL_CONTEXT_CACHE_TTL_MS) {
      return cachedExt.data;
    }
    try {
      const res = await chatbotApi.getLiveContext(query);
      const data = res?.data || res || null;
      if (data) {
        if (EXTERNAL_CONTEXT_CACHE.size > 64) {
          EXTERNAL_CONTEXT_CACHE.clear();
        }
        EXTERNAL_CONTEXT_CACHE.set(extKey, { fetchedAt: Date.now(), data });
        liveDbContextCache = {
          cacheKey: baseCacheKey,
          fetchedAt: Date.now(),
          data,
          inFlight: null,
        };
      }
      return data || liveDbContextCache.data;
    } catch {
      return liveDbContextCache.cacheKey === baseCacheKey ? liveDbContextCache.data : null;
    }
  }

  const codeMissingFromCache =
    forceTicketCode &&
    Array.isArray(liveDbContextCache.data?.recentTickets) &&
    !liveDbContextCache.data.recentTickets.some(
      (t) => String(t.ticketNumber || '').toUpperCase() === forceTicketCode
    );

  if (
    liveDbContextCache.cacheKey === baseCacheKey &&
    liveDbContextCache.data &&
    now - liveDbContextCache.fetchedAt < DB_CONTEXT_CACHE_TTL_MS &&
    !codeMissingFromCache
  ) {
    return liveDbContextCache.data;
  }

  if (
    liveDbContextCache.inFlight &&
    liveDbContextCache.cacheKey === baseCacheKey &&
    !forceTicketCode
  ) {
    return liveDbContextCache.inFlight;
  }

  const reqPromise = chatbotApi
    .getLiveContext(query)
    .then((res) => {
      const data = res?.data || res || null;
      if (data) {
        liveDbContextCache = {
          cacheKey: baseCacheKey,
          fetchedAt: Date.now(),
          data,
          inFlight: null,
        };
      }
      return data;
    })
    .catch(() => {
      liveDbContextCache.inFlight = null;
      return liveDbContextCache.cacheKey === baseCacheKey ? liveDbContextCache.data : null;
    });

  liveDbContextCache.cacheKey = baseCacheKey;
  liveDbContextCache.inFlight = reqPromise;
  return reqPromise;
}

/**
 * Warms live DB context in the background when the user opens ChatbotWidget
 * so their first message does not pay an extra API round-trip wait.
 */
export function prefetchChatbotContext() {
  const user = useAuthStore.getState().user || null;
  if (user && isBackendSession()) {
    fetchCachedBackendContext(user, '', null).catch(() => {});
  }
}

export function invalidateChatbotContextCache() {
  liveDbContextCache = { cacheKey: '', fetchedAt: 0, data: null, inFlight: null };
  EXTERNAL_CONTEXT_CACHE.clear();
}

/**
 * Collects RBAC-scoped database context (cached PostgreSQL API + synchronized Zustand stores),
 * ranks internal Knowledge Base documents, evaluates whether external technical search & reasoning
 * is needed, and attaches verified external technical references when internal KB lacks coverage.
 */
export async function gatherGroundedContext(
  userQuery = '',
  preclassifiedIntent = null,
  conversationHistory = []
) {
  const user = useAuthStore.getState().user || null;
  const role = user?.role || 'CUSTOMER';
  const isStaff = role === 'ADMIN' || role === 'MANAGER' || role === 'AGENT';
  const intent = preclassifiedIntent || classifyQueryIntent(userQuery);
  const effectiveQuery = buildEffectiveDiagnosticQuery(conversationHistory, userQuery, intent);
  const problemClarity = evaluateProblemClarity(effectiveQuery);

  // Quick pre-check on local KB articles to see if we need Backend External Technical Search (?q=...)
  const localArticlesPre = Array.isArray(useKnowledgeStore.getState().articles)
    ? useKnowledgeStore.getState().articles
    : [];
  const specificTokens = tokenizeQuery(effectiveQuery, { excludeGenericNoise: true });
  const preQueryNorm = normalizeVi(effectiveQuery);
  const hasObviousInternalKbTopic =
    /(forti|forticlient|vpn\.dshinee|spooler|192\.168\.1\.250|nas\.company|credential manager|microsoftoffice16_data|misa)/.test(
      preQueryNorm
    ) ||
    localArticlesPre.some((art) => {
      const tNorm = normalizeVi(art.title);
      let hits = 0;
      specificTokens.forEach((tok) => {
        if (tNorm.includes(tok)) hits += 1;
      });
      return hits >= 2;
    });

  const skipNetworkFetch =
    intent.type === 'CASUAL_GREETING' || intent.type === 'MUTATION_REQUEST';
  const needsExternalBackendSearch =
    !skipNetworkFetch &&
    intent.type === 'TECHNICAL_OR_GENERAL' &&
    !hasObviousInternalKbTopic &&
    specificTokens.length >= 1;

  const dbContext = skipNetworkFetch
    ? liveDbContextCache.data
    : await fetchCachedBackendContext(
        user,
        effectiveQuery,
        intent.ticketCode,
        needsExternalBackendSearch
      );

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
      // Double-enforce RBAC on frontend even if cache existed
      if (!isStaff) {
        const currentFullName = normalizeVi(user?.fullName || '');
        const dtCreatorNorm = normalizeVi(dt.creatorName || '');
        if (currentFullName && dtCreatorNorm && currentFullName !== dtCreatorNorm) {
          return;
        }
      } else if (role === 'AGENT') {
        const currentFullName = normalizeVi(user?.fullName || '');
        const dtAssigneeNorm = normalizeVi(String(dt.assigneeName || '').split('(')[0]);
        if (!dtAssigneeNorm || dtAssigneeNorm === 'chua phan cong' || (currentFullName && dtAssigneeNorm !== currentFullName)) {
          return;
        }
      }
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

  // 4. Rank KB articles & tickets against effectiveQuery (filtering generic noise words so non-KB issues are detected accurately)
  const tokens = tokenizeQuery(effectiveQuery, { excludeGenericNoise: true });
  const ticketTokens = tokenizeQuery(userQuery, { excludeGenericNoise: false });
  const queryNorm = normalizeVi(effectiveQuery);

  const rankedArticles = allArticles
    .map((art) => {
      const titleN = normalizeVi(art.title);
      const catN = normalizeVi(art.categoryName);
      const sumN = normalizeVi(art.summary);
      const bodyN = normalizeVi(art.content);
      let score = 0;
      let titleHits = 0;

      tokens.forEach((tok) => {
        if (titleN.includes(tok)) {
          score += 8;
          titleHits += 1;
        }
        if (catN.includes(tok)) score += 3;
        if (sumN.includes(tok)) score += 4;
        if (bodyN.includes(tok)) score += 2;
      });

      if (/(vpn|forti|tu xa|remote gateway)/.test(queryNorm) && /(vpn|forticlient)/.test(titleN + bodyN)) {
        score += 14;
      }
      if (/(may in|lenh in|spooler|offline|ket giay)/.test(queryNorm) && /(may in|spooler)/.test(titleN + bodyN)) {
        score += 14;
      }
      if (/(outlook|exchange|disconnected|need password)/.test(queryNorm) && /(outlook|exchange)/.test(titleN + bodyN)) {
        score += 14;
      }
      if (/(mat khau|khoa tai khoan|5 lan|2fa|otp|authenticator)/.test(queryNorm) && /(mat khau|khoa|2fa)/.test(titleN + bodyN)) {
        score += 14;
      }
      if (/(wifi|wi-fi|no internet|flushdns|xung dot ip)/.test(queryNorm) && /(wi-fi|ipconfig|flushdns)/.test(titleN + bodyN)) {
        score += 14;
      }
      if (/(misa|ke toan|sql server)/.test(queryNorm) && /(misa|sql)/.test(titleN + bodyN)) {
        score += 14;
      }
      if (/(nas|map drive|map network|192\.168\.1\.250|o z)/.test(queryNorm) && /(nas|map network)/.test(titleN + bodyN)) {
        score += 14;
      }

      return { ...art, score, titleHits };
    })
    .sort((a, b) => b.score - a.score);

  const topKbScore = rankedArticles[0]?.score || 0;
  const topKbTitleHits = rankedArticles[0]?.titleHits || 0;
  const kbMatchLevel =
    topKbScore >= 14 || topKbTitleHits >= 2
      ? 'STRONG'
      : topKbScore >= 8
      ? 'PARTIAL'
      : 'NONE';

  const externalReferences = Array.isArray(dbContext?.externalReferences)
    ? dbContext.externalReferences
    : [];

  const rankedTickets = scopedTickets
    .map((t) => {
      const codeN = normalizeVi(t.code);
      const titleN = normalizeVi(t.title);
      let score = 0;
      if (codeN && queryNorm.includes(codeN)) score += 40;
      ticketTokens.forEach((tok) => {
        if (codeN.includes(tok)) score += 20;
        if (titleN.includes(tok)) score += 6;
      });
      return { ...t, score };
    })
    .sort((a, b) => b.score - a.score);

  // 5. Compute KPI counts strictly within caller's RBAC scope
  const myFullNameNorm = normalizeVi(user?.fullName || '');
  const useDbKpis = Boolean(dbContext) && (isStaff || dbContext.currentRole === 'CUSTOMER');
  const kpis = {
    total: useDbKpis ? Number(dbContext.totalScopedTickets) : scopedTickets.length,
    open: useDbKpis
      ? Number(dbContext.openTickets)
      : scopedTickets.filter((t) => ['NEW', 'ASSIGNED', 'WAITING_USER'].includes(t.status)).length,
    inProgress: useDbKpis
      ? Number(dbContext.inProgressTickets)
      : scopedTickets.filter((t) => t.status === 'IN_PROGRESS').length,
    waitingUser: useDbKpis
      ? Number(dbContext.waitingUserTickets)
      : scopedTickets.filter((t) => t.status === 'WAITING_USER').length,
    resolved: useDbKpis
      ? Number(dbContext.resolvedTickets)
      : scopedTickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length,
    breached: useDbKpis
      ? Number(dbContext.slaBreachedTickets)
      : scopedTickets.filter((t) => t.isBreached).length,
    unassignedNew: isStaff
      ? useDbKpis
        ? Number(dbContext.unassignedNewTickets)
        : scopedTickets.filter((t) => t.status === 'NEW').length
      : 0,
    myAssignedActive: isStaff
      ? useDbKpis
        ? Number(dbContext.myAssignedActiveTickets)
        : myFullNameNorm
        ? scopedTickets.filter(
            (t) =>
              !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(t.status) &&
              normalizeVi(t.assignee).includes(myFullNameNorm)
          ).length
        : 0
      : 0,
  };

  return {
    user,
    role,
    isStaff,
    intent,
    effectiveQuery,
    problemClarity,
    kbMatchLevel,
    externalReferences,
    hasLiveDbConnection: Boolean(dbContext),
    totalArticlesCount: allArticles.length,
    kpis,
    departments,
    categories,
    slaPolicies,
    topArticles: rankedArticles.slice(0, 2),
    allArticles,
    topTickets: rankedTickets.slice(0, 6),
    allScopedTickets: scopedTickets,
  };
}

const formatDurationMinutes = (mins) => {
  const n = Number(mins) || 0;
  if (n < 60) return `${n} phút`;
  const hrs = n / 60;
  return Number.isInteger(hrs) ? `${hrs} giờ` : `${hrs.toFixed(1)} giờ`;
};

/**
 * Builds an intent-focused, RBAC-locked, read-only system prompt.
 * Only injects database records relevant to the user's actual question so the model responds fast
 * and never dumps unrequested system status.
 */
const buildDynamicSystemPrompt = (ctx) => {
  const ticketBaseRoute = ctx.isStaff ? '/tickets' : '/portal/tickets';
  const kbBaseRoute = ctx.isStaff ? '/knowledge-base' : '/portal/faq';
  const createTicketRoute = ctx.isStaff ? '/tickets/new' : '/portal/create-ticket';
  const intent = ctx.intent || { type: 'TECHNICAL_OR_GENERAL' };

  const sections = [
    `Bạn là "Trợ Lý Kỹ Thuật HelpDesk" — trợ lý AI tư vấn trực tuyến của Hệ thống HelpDesk.`,
    `NGƯỜI DÙNG ĐANG CHAT HIỆN TẠI:
- Họ tên: ${ctx.user?.fullName || 'Người dùng'} (Tài khoản: ${ctx.user?.username || 'guest'})
- Vai trò đang đăng nhập (ROLE): ${ROLE_LABELS[ctx.role] || ctx.role}
- Quyền hạn dữ liệu của vai trò này: ${ROLE_PERMISSION_RULES[ctx.role] || ROLE_PERMISSION_RULES.CUSTOMER}`,
    `6 NGUYÊN TẮC BẮT BUỘC LUÔN PHẢI NHỚ (KHÔNG BAO GIỜ ĐƯỢC VI PHẠM):
1. KIỂM TRA VAI TRÒ (RBAC): Luôn đối chiếu vai trò (${ctx.role}) của người đang chat trước khi trả lời. Nếu người dùng hỏi thông tin nội bộ vượt quá quyền của vai trò ${ctx.role} (ví dụ CUSTOMER hỏi thống kê toàn hệ thống, hỏi phiếu của người khác, hoặc AGENT hỏi phiếu chưa phân công / quản trị user), phải từ chối lịch sự và nêu rõ giới hạn phân quyền của vai trò ${ctx.role}.
2. CHỈ ĐỌC — KHÔNG TỰ Ý XỬ LÝ DỮ LIỆU & DB: Bạn hoạt động ở chế độ CHỈ ĐỌC đối với Cơ sở dữ liệu hệ thống. TUYỆT ĐỐI KHÔNG tự thêm/sửa/xóa/phân công/đóng/duyệt bất kỳ phiếu hay bản ghi nào trong DB, và KHÔNG BAO GIỜ giả vờ rằng bạn đã cập nhật DB. Nếu người dùng yêu cầu thay đổi dữ liệu, hãy nói rõ bạn là trợ lý chỉ đọc và dẫn link màn hình để họ tự thao tác nếu đúng quyền.
3. HỎI GÌ TRẢ LỜI ĐÚNG TRỌNG TÂM CÁI ĐÓ: Chỉ trả lời trực tiếp, rõ ràng đúng vấn đề người dùng vừa nhắn. Nếu người dùng chỉ chào hỏi xã giao ("Hi", "Chào bạn", "Alo"...) hoặc cảm ơn, CHỈ chào lại ngắn gọn 1-2 câu và hỏi họ cần hỗ trợ gì — TUYỆT ĐỐI CẤM tự động liệt kê thống kê số lượng phiếu, cảnh báo quá hạn SLA hay danh sách menu 1-2-3 khi người dùng chưa hỏi.
4. KHÔNG BỊA ĐẶT DỮ LIỆU NỘI BỘ: Đối với dữ liệu nội bộ (mã phiếu TIK-..., trạng thái phiếu, số liệu thống kê, quy định SLA nội bộ), chỉ sử dụng đúng dữ liệu có trong ngữ cảnh hệ thống đính kèm; không tự bịa mã phiếu hay thông số nội bộ không tồn tại.
5. TÌM TÒI, SUY LUẬN CHUYÊN SÂU & XÁC MINH RÕ VẤN ĐỀ KHI CƠ SỞ TRI THỨC CHƯA CÓ SẴN: Khi người dùng hỏi sự cố kỹ thuật, lỗi phần mềm, phần cứng, mạng hoặc nghiệp vụ CNTT mà Cơ sở tri thức nội bộ CHƯA có bài viết khớp sẵn, bạn TUYỆT ĐỐI KHÔNG từ chối cụt lủn. Bạn PHẢI kết hợp nguồn tài liệu kỹ thuật tra cứu được (nếu đính kèm bên dưới) cùng tư duy suy luận chẩn đoán kỹ thuật để hướng dẫn giải quyết chính xác, ĐỒNG THỜI BẮT BUỘC XÁC MINH VẤN ĐỀ RÕ RÀNG (kiểm chứng triệu chứng, mã lỗi, môi trường hoặc hỏi làm rõ nếu mô tả còn mơ hồ, tránh phán đoán mù quáng gây rủi ro).
6. ĐỊNH DẠNG SẠCH: Không dùng bất kỳ emoji nào. Không nhắc tên Gemini/OpenAI/ChatGPT. Khi dẫn link nội bộ hệ thống dùng cú pháp [Tên hiển thị](/duong-dan) như [Tạo phiếu yêu cầu](${createTicketRoute}).`,
  ];

  // Attach ONLY the data slice needed for the current message intent
  if (intent.type === 'SPECIFIC_TICKET' && intent.ticketCode) {
    const found = ctx.allScopedTickets.find(
      (t) => String(t.code).toUpperCase() === intent.ticketCode
    );
    if (found) {
      sections.push(
        `DỮ LIỆU PHIẾU ĐƯỢC YÊU CẦU TRA CỨU (ĐÃ KIỂM TRA HỢP LỆ THEO QUYỀN ${ctx.role}):
- Mã phiếu: [${found.code}](${ticketBaseRoute}/${found.code})
- Tiêu đề: ${found.title}
- Trạng thái: ${STATUS_LABELS[found.status] || found.status}
- Mức ưu tiên: ${found.priority}${found.isBreached ? ' (Đang quá hạn SLA)' : ''}
- Phòng ban / Danh mục: ${found.department} — ${found.category}
- Người phụ trách: ${found.assignee}${
          found.latestPublicReply ? `\n- Phản hồi công khai mới nhất: ${found.latestPublicReply}` : ''
        }`
      );
    } else {
      sections.push(
        `KẾT QUẢ KIỂM TRA PHÂN QUYỀN CHO MÃ PHIẾU ${intent.ticketCode}:
- Không tồn tại trong phạm vi quyền xem của tài khoản ${ctx.user?.username || ''} (vai trò ${ctx.role}). Hãy thông báo rõ không tìm thấy phiếu ${intent.ticketCode} trong phạm vi quyền truy cập của họ.`
      );
    }
  } else if (intent.type === 'TICKET_SUMMARY') {
    if (!ctx.isStaff && intent.asksSystemWideStats) {
      sections.push(
        `CẢNH BÁO PHÂN QUYỀN: Người dùng có vai trò CUSTOMER nhưng đang hỏi thống kê toàn hệ thống/hàng đợi chung. Hãy từ chối cung cấp số liệu toàn hệ thống do giới hạn phân quyền CUSTOMER, và chỉ thông báo rằng họ hiện có ${ctx.kpis.total} phiếu cá nhân tại [Phiếu hỗ trợ của tôi](/portal/my-tickets).`
      );
    } else {
      const ticketLines =
        ctx.topTickets.length > 0
          ? ctx.topTickets
              .map(
                (t) =>
                  `- [${t.code}](${ticketBaseRoute}/${t.code}): "${t.title}" | ${
                    STATUS_LABELS[t.status] || t.status
                  } | Ưu tiên: ${t.priority} | Phụ trách: ${t.assignee}${
                    t.isBreached ? ' | Quá hạn SLA' : ''
                  }`
              )
              .join('\n')
          : '- Chưa có phiếu hỗ trợ nào trong phạm vi quyền hạn này.';

      sections.push(
        `DỮ LIỆU PHIẾU TRONG PHẠM VI QUYỀN ${ctx.role} (CHỈ DÙNG ĐỂ TRẢ LỜI CÂU HỎI VỀ PHIẾU HIỆN TẠI):
- Tổng phiếu trong phạm vi: ${ctx.kpis.total} | Chờ xử lý: ${ctx.kpis.open} | Đang xử lý: ${ctx.kpis.inProgress} | Chờ phản hồi: ${ctx.kpis.waitingUser} | Đã giải quyết/Đóng: ${ctx.kpis.resolved} | Quá hạn SLA: ${ctx.kpis.breached}${
          ctx.isStaff
            ? ` | Mới chưa phân công: ${ctx.kpis.unassignedNew} | Đang gán cho bạn: ${ctx.kpis.myAssignedActive}`
            : ''
        }
${ticketLines}`
      );
    }
  } else if (intent.type === 'ROLE_RBAC') {
    sections.push(
      `MA TRẬN PHÂN QUYỀN 4 VAI TRÒ HỆ THỐNG HELPDESK:
- Quản trị viên Hệ thống (ADMIN): Toàn quyền cấu hình Người dùng (/admin/users), Phòng ban (/admin/departments), Danh mục (/admin/categories), Chính sách SLA (/admin/sla-policies), Báo cáo (/reports), điều phối/xử lý Ticket và Cơ sở tri thức.
- Quản lý / Trưởng bộ phận (MANAGER): Điều phối, phân công/thu hồi Ticket, chỉnh mức ưu tiên SLA, giám sát leo thang P1, xem Báo cáo (/reports), phê duyệt đăng ký và tạo tài khoản Nhân viên/Kỹ thuật viên (/admin/users).
- Kỹ thuật viên / Nhân viên phụ trách (AGENT): Chỉ xem, trao đổi và xử lý các phiếu được Quản lý hoặc Admin phân công trực tiếp cho mình (/tickets), phản hồi công khai & ghi chú nội bộ, tạm dừng SLA khi chờ người dùng, ghi nhận nguyên nhân/giải pháp và quản lý bài viết Cơ sở tri thức (/knowledge-base).
- Cán bộ / Nhân viên (CUSTOMER): Dùng Cổng tự phục vụ (/portal), tra cứu FAQ (/portal/faq), tạo phiếu mới (/portal/create-ticket), chỉ xem và phản hồi trên phiếu của chính mình (/portal/my-tickets), hủy phiếu khi chưa tiếp nhận, mở lại phiếu hoặc đánh giá CSAT khi đóng.`
    );
  } else if (intent.type === 'SLA_POLICY') {
    const slaLines = ctx.slaPolicies
      .map(
        (s) =>
          `- ${s.name} (${s.priority}): Phản hồi đầu tiên <= ${formatDurationMinutes(
            s.firstResponseMinutes
          )}, Giải quyết <= ${formatDurationMinutes(s.resolutionMinutes)}`
      )
      .join('\n');
    sections.push(
      `CHÍNH SÁCH CAM KẾT SLA HIỆN HÀNH:\n${slaLines}\n- Lưu ý: Trạng thái Chờ phản hồi người dùng (WAITING_USER) tạm dừng đồng hồ SLA cho tới khi người dùng phản hồi.`
    );
  } else if (intent.type === 'TECHNICAL_OR_GENERAL') {
    const clarity = ctx.problemClarity || evaluateProblemClarity(ctx.effectiveQuery || '');
    const extLines =
      Array.isArray(ctx.externalReferences) && ctx.externalReferences.length > 0
        ? ctx.externalReferences
            .map(
              (ref, i) =>
                `[Nguồn tham khảo kỹ thuật ${i + 1} — ${ref.source}] ${ref.title}\nTóm tắt: ${ref.snippet}`
            )
            .join('\n\n')
        : '';

    if (ctx.kbMatchLevel === 'STRONG') {
      const relevantArticles = ctx.topArticles.filter((a) => a.score >= 8);
      const kbText = relevantArticles
        .map(
          (art) =>
            `[Tài liệu nội bộ ID ${art.id}] ${art.title} (${art.categoryName}) — Link: [Mở tài liệu hướng dẫn chi tiết](${kbBaseRoute}?article=${art.id})\n${String(
              art.content || ''
            ).slice(0, 1400)}`
        )
        .join('\n\n');
      sections.push(
        `TÀI LIỆU CƠ SỞ TRI THỨC NỘI BỘ KHỚP TRỰC TIẾP (ƯU TIÊN ÁP DỤNG THEO QUY CHUẨN ĐƠN VỊ, ĐỒNG THỜI XÁC MINH TRIỆU CHỨNG CỦA NGƯỜI DÙNG CÓ KHỚP TRƯỚC KHI THỰC HIỆN):\n${kbText}`
      );
    } else {
      const partialArticles = ctx.topArticles.filter((a) => a.score >= 8);
      if (partialArticles.length > 0) {
        const partialText = partialArticles
          .map(
            (art) =>
              `[Tài liệu nội bộ gần nhất ID ${art.id}] ${art.title} — Link: [Xem bài viết liên quan](${kbBaseRoute}?article=${art.id})\n${String(
                art.content || ''
              ).slice(0, 700)}`
          )
          .join('\n\n');
        sections.push(
          `TÀI LIỆU NỘI BỘ LIÊN QUAN MỘT PHẦN (CHƯA BAO PHỦ HOÀN TOÀN VẤN ĐỀ NGƯỜI DÙNG NÊU):\n${partialText}`
        );
      }

      if (extLines) {
        sections.push(
          `KẾT QUẢ TÌM KIẾM TÀI LIỆU KỸ THUẬT CHUYÊN MÔN BÊN NGOÀI (DÙNG ĐỂ ĐỐI CHIẾU & SUY LUẬN CHÍNH XÁC):\n${extLines}`
        );
      }

      if (clarity.needsVerificationFirst) {
        sections.push(
          `CHẾ ĐỘ XÁC MINH VẤN ĐỀ & CHẨN ĐOÁN SƠ BỘ (VẤN ĐỀ CHƯA CÓ TRONG CƠ SỞ TRI THỨC NỘI BỘ VÀ MÔ TẢ CÒN THIẾU CHI TIẾT ĐỊNH DANH):
- Bước 1 (Thông báo rõ ràng): Cho biết sự cố này hiện chưa có tài liệu dựng sẵn trong Cơ sở tri thức nội bộ nên Trợ lý AI sẽ hỗ trợ phân tích suy luận trực tiếp, tuy nhiên cần xác minh rõ triệu chứng trước để đảm bảo hướng xử lý chính xác và an toàn.
- Bước 2 (Câu hỏi xác minh vấn đề bắt buộc — hỏi ngắn gọn 2 đến 4 ý): Yêu cầu người dùng làm rõ: ${clarity.missingAspects.join('; ')}.
- Bước 3 (Suy luận các hướng kiểm tra sơ bộ an toàn): Phân tích nhanh 2-3 nguyên nhân phổ biến nhất ứng với mô tả ban đầu và hướng dẫn các bước kiểm tra sơ bộ hoàn toàn an toàn (không làm mất dữ liệu) theo từng trường hợp ("Nếu gặp dấu hiệu A -> kiểm tra...", "Nếu gặp dấu hiệu B -> kiểm tra...") để người dùng đối chiếu ngay.`
        );
      } else {
        sections.push(
          `CHẾ ĐỘ TÌM TÒI, SUY LUẬN KỸ THUẬT CHUYÊN SÂU & XÁC MINH CHẨN ĐOÁN (VẤN ĐỀ CHƯA CÓ SẴN TRONG CƠ SỞ TRI THỨC NỘI BỘ):
Trình bày câu trả lời mạch lạc, chuyên nghiệp theo đúng 4 phần sau:
- **1. Xác minh & Nhận diện vấn đề**: Nêu rõ vấn đề này chưa có bài viết sẵn trong Cơ sở tri thức nội bộ nên Trợ lý AI tổng hợp từ tra cứu kỹ thuật và suy luận chuyên môn. Tóm tắt chính xác bản chất lỗi/sự cố và nêu **1-2 bước kiểm chứng nhanh** (dấu hiệu nhận biết, môi trường áp dụng hoặc lệnh kiểm tra trạng thái) để người dùng xác nhận đúng 100% trường hợp của mình trước khi can thiệp.
- **2. Phân tích nguyên nhân gốc rễ**: Suy luận các nguyên nhân khả dĩ nhất xếp theo mức độ phổ biến.
- **3. Hướng dẫn khắc phục từng bước chính xác**: Các bước thao tác cụ thể, an toàn dữ liệu. Phân biệt rõ thao tác người dùng tự làm được và thao tác yêu cầu quyền Quản trị viên (Administrator / IT).
- **4. Kiểm tra kết quả & Chuyển hỗ trợ**: Mời người dùng phản hồi kết quả kiểm chứng (hoặc gửi nguyên văn mã lỗi khác nếu triệu chứng thực tế khác biệt) để AI suy luận tiếp; nếu cần kỹ thuật viên xử lý trực tiếp tại máy, dẫn link [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}).`
        );
      }
    }
  }

  return sections.join('\n\n');
};

/**
 * Deterministic Grounded Responder (0ms fallback & strict RBAC / read-only enforcement).
 */
export function buildGroundedLocalAnswer(userMessage = '', ctx) {
  const qNorm = normalizeVi(userMessage);
  const ticketBaseRoute = ctx.isStaff ? '/tickets' : '/portal/tickets';
  const kbBaseRoute = ctx.isStaff ? '/knowledge-base' : '/portal/faq';
  const createTicketRoute = ctx.isStaff ? '/tickets/new' : '/portal/create-ticket';
  const intent = ctx.intent || classifyQueryIntent(userMessage);

  // 0. Casual Greeting — concise, polite, ZERO unrequested DB/ticket dump
  if (intent.type === 'CASUAL_GREETING') {
    if (/(cam on|thank|thanks)/.test(qNorm)) {
      return `Rất vui được hỗ trợ **${ctx.user?.fullName || 'bạn'}**. Nếu cần tra cứu thêm thông tin phiếu hoặc hướng dẫn kỹ thuật, bạn cứ nhắn nhé.`;
    }
    return `Xin chào **${ctx.user?.fullName || 'bạn'}** (${ROLE_LABELS[ctx.role] || ctx.role}). Tôi có thể hỗ trợ bạn tra cứu thông tin gì?`;
  }

  // 1. Read-Only DB Mutation Refusal
  if (intent.type === 'MUTATION_REQUEST') {
    const targetLink = intent.ticketCode
      ? `[Chi tiết phiếu ${intent.ticketCode}](${ticketBaseRoute}/${intent.ticketCode})`
      : ctx.isStaff
      ? '[Danh sách phiếu hỗ trợ](/tickets)'
      : '[Phiếu hỗ trợ của tôi](/portal/my-tickets)';
    return `Tôi là **Trợ Lý Kỹ Thuật HelpDesk** hoạt động ở chế độ **chỉ đọc và tư vấn** theo phân quyền **${
      ROLE_LABELS[ctx.role] || ctx.role
    }** — tuyệt đối không tự ý xử lý, chỉnh sửa hay can thiệp trực tiếp vào dữ liệu trong Cơ sở dữ liệu (DB).\n- Nếu tài khoản của bạn có thẩm quyền cho thao tác này, vui lòng thực hiện trực tiếp trên giao diện tại ${targetLink}.`;
  }

  // 2. Specific Ticket Code Lookup (TIK-... or HD-...)
  if (intent.type === 'SPECIFIC_TICKET' && intent.ticketCode) {
    const targetCode = intent.ticketCode;
    const found = ctx.allScopedTickets.find((t) => String(t.code).toUpperCase() === targetCode);
    if (!found) {
      if (ctx.role === 'AGENT') {
        return `Không tìm thấy phiếu mã **${targetCode}** trong danh sách phiếu được phân công cho bạn (**${ROLE_LABELS.AGENT}**). Theo quy định phân quyền, Nhân viên phụ trách chỉ được xem và xử lý các phiếu đã được Quản lý / Admin giao trực tiếp tại [Phiếu được giao](/tickets).`;
      }
      return `Không tìm thấy phiếu mã **${targetCode}** trong phạm vi quyền truy cập tài khoản của bạn (${
        ROLE_LABELS[ctx.role] || ctx.role
      }). Nếu bạn là Cán bộ / Nhân viên, hệ thống chỉ cho phép tra cứu các phiếu do chính tài khoản của bạn khởi tạo tại [Danh sách phiếu của tôi](/portal/my-tickets).`;
    }
    const lines = [
      `Thông tin phiếu **${found.code}**:`,
      `- **Tiêu đề**: ${found.title}`,
      `- **Trạng thái**: ${STATUS_LABELS[found.status] || found.status}`,
      `- **Mức độ ưu tiên**: ${found.priority}${found.isBreached ? ' (Đang quá hạn SLA)' : ''}`,
      `- **Bộ phận / Danh mục**: ${found.department} — ${found.category}`,
      `- **Người phụ trách**: ${found.assignee}`,
    ];
    if (found.latestPublicReply) {
      lines.push(`- **Phản hồi gần nhất**: ${found.latestPublicReply}`);
    }
    lines.push(`- **Xem chi tiết**: [Mở phiếu ${found.code}](${ticketBaseRoute}/${found.code})`);
    return lines.join('\n');
  }

  // 3. Ticket Summary / Queue Query
  if (intent.type === 'TICKET_SUMMARY') {
    if (!ctx.isStaff && intent.asksSystemWideStats) {
      return `Tài khoản của bạn đang ở vai trò **${ROLE_LABELS.CUSTOMER}**, không có quyền xem thống kê phiếu toàn hệ thống hay hàng đợi nội bộ của bộ phận IT.\n- Bạn hiện có **${ctx.kpis.total}** phiếu cá nhân, có thể xem tại [Phiếu hỗ trợ của tôi](/portal/my-tickets).`;
    }
    if (!ctx.isStaff) {
      if (ctx.allScopedTickets.length === 0) {
        return `Tài khoản **${ctx.user?.fullName || 'bạn'}** hiện chưa có phiếu yêu cầu hỗ trợ nào.\n- Gửi yêu cầu mới tại [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}).`;
      }
      const listLines = ctx.allScopedTickets.slice(0, 5).map(
        (t) =>
          `- [${t.code}](${ticketBaseRoute}/${t.code}): **${t.title}** — ${
            STATUS_LABELS[t.status] || t.status
          } (Phụ trách: ${t.assignee})`
      );
      return [
        `Phiếu hỗ trợ cá nhân của **${ctx.user?.fullName || 'bạn'}** (Tổng: **${ctx.kpis.total}** | Đang xử lý: **${ctx.kpis.inProgress}** | Chờ bạn phản hồi: **${ctx.kpis.waitingUser}** | Đã giải quyết/Đóng: **${ctx.kpis.resolved}**):`,
        ...listLines,
        `Xem danh sách tại [Phiếu hỗ trợ của tôi](/portal/my-tickets).`,
      ].join('\n');
    }

    if (ctx.role === 'AGENT' && intent.asksSystemWideStats) {
      return `Tài khoản của bạn đang ở vai trò **${ROLE_LABELS.AGENT}**, chỉ có quyền xem và xử lý các phiếu được Quản lý / Admin phân công trực tiếp cho mình (không có quyền xem toàn bộ hàng đợi chưa phân công hoặc phiếu của nhân sự khác).\n- Bạn hiện có **${ctx.kpis.total}** phiếu được giao, xem chi tiết tại [Phiếu được giao](/tickets).`;
    }
    if (ctx.role === 'AGENT') {
      const assignedOpenList = ctx.allScopedTickets
        .filter((t) => !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(t.status))
        .slice(0, 5)
        .map(
          (t) =>
            `- [${t.code}](${ticketBaseRoute}/${t.code}): **${t.title}** — ${
              STATUS_LABELS[t.status] || t.status
            } | Ưu tiên: **${t.priority}**${t.isBreached ? ' (Quá hạn SLA)' : ''}`
        );
      return [
        `Phiếu được phân công cho **${ctx.user?.fullName || 'bạn'}** (${ROLE_LABELS.AGENT}):`,
        `- **Tổng phiếu được giao**: ${ctx.kpis.total} | **Đang xử lý**: ${ctx.kpis.inProgress} | **Chờ người dùng**: ${ctx.kpis.waitingUser} | **Quá hạn SLA**: ${ctx.kpis.breached}`,
        ...(assignedOpenList.length > 0 ? ['Các phiếu đang phụ trách:', ...assignedOpenList] : ['Hiện không có phiếu đang mở nào chờ bạn xử lý.']),
        `Xem chi tiết tại [Phiếu được giao](/tickets).`,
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
      `Thống kê phiếu hỗ trợ hiện tại (Phạm vi **${ROLE_LABELS[ctx.role] || ctx.role}**):`,
      `- **Tổng số phiếu**: ${ctx.kpis.total} | **Mới chờ phân công (NEW)**: ${ctx.kpis.unassignedNew}`,
      `- **Đang xử lý**: ${ctx.kpis.inProgress} | **Chờ người dùng**: ${ctx.kpis.waitingUser} | **Quá hạn SLA**: ${ctx.kpis.breached}`,
      `- **Đang gán trực tiếp cho bạn**: ${ctx.kpis.myAssignedActive}`,
      ...(urgentList.length > 0 ? ['Các phiếu đang mở:', ...urgentList] : []),
      `Quản lý chi tiết tại [Danh sách phiếu hệ thống](/tickets).`,
    ].join('\n');
  }

  // 4. Role & Permission Architecture Query
  if (intent.type === 'ROLE_RBAC') {
    return [
      'Hệ thống HelpDesk phân quyền theo **4 vai trò độc lập (RBAC)**:',
      '- **1. Quản trị viên Hệ thống (ADMIN)**: Toàn quyền cấu hình Người dùng, Phòng ban, Danh mục sự cố, Chính sách SLA, xem Báo cáo SLA và điều phối/xử lý mọi Ticket.',
      '- **2. Quản lý / Trưởng bộ phận (MANAGER)**: Điều phối, phân công hoặc thu hồi Ticket; điều chỉnh mức ưu tiên SLA; giám sát leo thang P1; xem Báo cáo hiệu suất (/reports); phê duyệt tài khoản tự đăng ký và tạo tài khoản Nhân viên / Kỹ thuật viên (/admin/users).',
      '- **3. Kỹ thuật viên / Nhân viên phụ trách (AGENT)**: Chỉ xem, trao đổi và xử lý các phiếu được Quản lý hoặc Admin phân công cho mình; tạm dừng SLA khi chờ phản hồi người dùng; ghi nhận nguyên nhân & giải pháp; quản lý bài viết Cơ sở tri thức (/knowledge-base).',
      '- **4. Cán bộ / Nhân viên (CUSTOMER)**: Sử dụng Cổng tự phục vụ (/portal), tra cứu FAQ, chỉ xem được phiếu do chính mình tạo, phản hồi/đính kèm tệp, hủy phiếu khi chưa tiếp nhận, mở lại phiếu và đánh giá CSAT khi đóng phiếu.',
    ].join('\n');
  }

  // 5. SLA Commitment Query
  if (intent.type === 'SLA_POLICY') {
    const policyBullets = ctx.slaPolicies.map(
      (s) =>
        `- **${s.name} (${s.priority})**: Phản hồi đầu tiên tối đa **${formatDurationMinutes(
          s.firstResponseMinutes
        )}** — Giải quyết tối đa **${formatDurationMinutes(s.resolutionMinutes)}**.`
    );
    return [
      'Chính sách Cam kết Chất lượng Dịch vụ (**SLA**) hiện hành:',
      ...policyBullets,
      '- Khi phiếu ở trạng thái **Chờ phản hồi người dùng (WAITING_USER)**, đồng hồ SLA tạm dừng và tự chạy lại khi người dùng gửi phản hồi.',
    ].join('\n');
  }

  // 6. Knowledge Base Technical RAG Match (only when strongly matched)
  const bestArticle = ctx.topArticles[0];
  if (bestArticle && ctx.kbMatchLevel === 'STRONG') {
    const cleanSteps = String(bestArticle.content || '')
      .replace(/^###\s+/gm, '**')
      .split('\n')
      .map((line) => (line.startsWith('**') && !line.endsWith('**') ? `${line}**` : line))
      .slice(0, 14)
      .join('\n');

    return [
      `Hướng dẫn từ Cơ sở tri thức — **${bestArticle.title}**:`,
      cleanSteps,
      `Chi tiết bài viết: [Mở tài liệu hướng dẫn chi tiết](${kbBaseRoute}?article=${bestArticle.id})`,
    ].join('\n\n');
  }

  // 7. Non-KB Problem Verification & External Technical Search Synthesis Fallback
  const clarity = ctx.problemClarity || evaluateProblemClarity(ctx.effectiveQuery || userMessage);
  const extRefs = Array.isArray(ctx.externalReferences) ? ctx.externalReferences : [];

  if (clarity.needsVerificationFirst) {
    const refNote =
      extRefs.length > 0
        ? [
            '**Tài liệu kỹ thuật tra cứu sơ bộ liên quan**:',
            ...extRefs.slice(0, 2).map((r) => `- **${r.title}** (${r.source}): ${r.snippet}`),
          ]
        : [];
    return [
      'Vấn đề bạn nêu hiện **chưa có bài viết dựng sẵn trong Cơ sở tri thức nội bộ**. Để chẩn đoán suy luận chính xác nguyên nhân gốc và tránh hướng dẫn sai thao tác, bạn vui lòng **xác minh rõ thêm các thông tin sau**:',
      ...clarity.missingAspects.map((item) => `- Cần làm rõ **${item}**.`),
      ...refNote,
      `Sau khi bạn phản hồi chi tiết triệu chứng hoặc mã lỗi, tôi sẽ phân tích từng bước xử lý cụ thể; hoặc bạn có thể gửi trực tiếp cho bộ phận kỹ thuật tại [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}).`,
    ].join('\n');
  }

  if (extRefs.length > 0) {
    return [
      'Vấn đề này hiện **chưa nằm sẵn trong Cơ sở tri thức nội bộ**; dưới đây là tổng hợp tra cứu kỹ thuật và hướng xác minh xử lý:',
      '- **1. Xác minh vấn đề trước khi thao tác**: Vui lòng đối chiếu đúng tên phần mềm/phiên bản hệ điều hành, ghi lại nguyên văn mã lỗi hiển thị và kiểm tra xem sự cố xảy ra trên một máy hay toàn bộ mạng phòng ban.',
      '- **2. Kết quả tra cứu tài liệu kỹ thuật chuyên môn**:',
      ...extRefs.slice(0, 3).map((r) => `- **${r.title}** (*${r.source}*): ${r.snippet}`),
      `- **3. Khuyến nghị**: Bạn hãy phản hồi lại kết quả kiểm tra dấu hiệu trên để tiếp tục khoanh vùng chi tiết, hoặc đính kèm ảnh chụp màn hình lỗi tại [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}) nếu thao tác yêu cầu quyền Quản trị viên (Administrator).`,
    ].join('\n');
  }

  return [
    'Sự cố này hiện **chưa có sẵn trong Cơ sở tri thức nội bộ**. Để tôi suy luận và hướng dẫn chính xác, vui lòng **xác minh rõ**:',
    '- **1. Môi trường & Phần mềm**: Tên ứng dụng/thiết bị và hệ điều hành bạn đang sử dụng.',
    '- **2. Triệu chứng / Mã lỗi chính xác**: Nguyên văn thông báo lỗi trên màn hình và thao tác ngay trước khi phát sinh lỗi.',
    `- Nếu cần kỹ thuật viên kiểm tra trực tiếp trên máy, bạn có thể gửi yêu cầu tại [Tạo phiếu yêu cầu hỗ trợ](${createTicketRoute}).`,
  ].join('\n');
}

async function streamGeminiResponse({ modelCfg, payload, timeoutMs, onStreamChunk }) {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    timeoutMs || modelCfg.fastTimeoutMs || 10000
  );

  try {
    const useStreaming = typeof onStreamChunk === 'function';
    const action = useStreaming ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelCfg.id}:${action}key=${GEMINI_API_KEY}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    if (!useStreaming || !response.body) {
      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const reply = Array.isArray(parts)
        ? parts
            .filter((p) => p?.text && !p?.thought)
            .map((p) => p.text)
            .join('')
        : '';
      return reply && reply.trim() ? reply.trim() : null;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';
    let accumulated = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });

      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonPayload = trimmed.slice(5).trim();
        if (!jsonPayload || jsonPayload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonPayload);
          const parts = parsed?.candidates?.[0]?.content?.parts;
          if (Array.isArray(parts)) {
            for (const part of parts) {
              if (part?.text && !part?.thought) {
                accumulated += part.text;
                onStreamChunk(accumulated);
              }
            }
          }
        } catch {
          // Ignore incomplete JSON line
        }
      }
    }

    return accumulated.trim() ? accumulated.trim() : null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Sends user message to the configured AI Agent with strict RBAC + read-only guardrails
 * and real-time token streaming for sub-second perceived response latency.
 */
export async function sendChatMessage(history = [], userMessage = '', options = {}) {
  const { onStreamChunk } = options || {};
  const intent = classifyQueryIntent(userMessage);
  const ctx = await gatherGroundedContext(userMessage, intent, history);

  // Hard deterministic guardrails where zero hallucination or cross-role leakage is allowed:
  // 1) Direct DB mutation requests -> always enforce read-only refusal deterministically & instantly
  if (intent.type === 'MUTATION_REQUEST') {
    return buildGroundedLocalAnswer(userMessage, ctx);
  }
  // 2) Specific ticket code outside caller's RBAC scope -> instant deterministic RBAC refusal
  if (intent.type === 'SPECIFIC_TICKET' && intent.ticketCode) {
    const existsInScope = ctx.allScopedTickets.some(
      (t) => String(t.code).toUpperCase() === intent.ticketCode
    );
    if (!existsInScope) {
      return buildGroundedLocalAnswer(userMessage, ctx);
    }
  }
  // 3) CUSTOMER requesting system-wide ticket stats -> instant deterministic RBAC refusal
  if (intent.type === 'TICKET_SUMMARY' && !ctx.isStaff && intent.asksSystemWideStats) {
    return buildGroundedLocalAnswer(userMessage, ctx);
  }

  const systemPrompt = buildDynamicSystemPrompt(ctx);

  // Option A: Custom OpenAI-compatible AI Agent endpoint
  if (CUSTOM_AI_BASE_URL) {
    try {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-4).map((m) => ({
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
          temperature: 0.2,
          max_tokens: 650,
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

  // Option B: Google Gemini API (Fast mode for KB/ticket queries; Deep Reasoning mode with thinkingBudget for non-KB problems)
  if (GEMINI_API_KEY) {
    try {
      const contents = [];
      const requiresDeepReasoning =
        intent.type === 'TECHNICAL_OR_GENERAL' && ctx.kbMatchLevel !== 'STRONG';

      // Keep last 6 turns so multi-turn problem verification follow-ups preserve full diagnostic context
      const recentHistory = (Array.isArray(history) ? history : [])
        .filter((m) => m && !m.isGreeting && typeof m.text === 'string' && m.text.trim())
        .slice(-6);

      recentHistory.forEach((msg) => {
        const msgRole = msg.sender === 'user' ? 'user' : 'model';
        if (contents.length === 0 && msgRole !== 'user') {
          return;
        }
        if (contents.length > 0 && contents[contents.length - 1].role === msgRole) {
          contents[contents.length - 1].parts.push({ text: msg.text });
          return;
        }
        contents.push({
          role: msgRole,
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

      const maxOutputTokens =
        intent.type === 'CASUAL_GREETING'
          ? 180
          : requiresDeepReasoning
          ? 2048
          : 900;

      for (const modelCfg of GEMINI_MODELS) {
        try {
          const thinkingBudget = requiresDeepReasoning ? 1024 : 0;
          const payload = {
            system_instruction: {
              parts: [{ text: systemPrompt }],
            },
            contents,
            generationConfig: {
              temperature: requiresDeepReasoning ? 0.25 : 0.2,
              topP: 0.85,
              maxOutputTokens,
              ...(modelCfg.supportsThinking ? { thinkingConfig: { thinkingBudget } } : {}),
            },
          };

          const reply = await streamGeminiResponse({
            modelCfg,
            payload,
            timeoutMs: requiresDeepReasoning ? modelCfg.deepTimeoutMs : modelCfg.fastTimeoutMs,
            onStreamChunk,
          });
          if (reply) {
            return reply;
          }
        } catch {
          // Continue to next model or deterministic DB/KB fallback
        }
      }
    } catch (err) {
      console.warn('Gemini execution error, falling back to grounded responder:', err?.message);
    }
  }

  // Option C: Guaranteed Grounded DB & Knowledge Base Responder
  return buildGroundedLocalAnswer(userMessage, ctx);
}
