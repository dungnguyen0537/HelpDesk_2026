import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Send,
  Lock,
  User,
  Paperclip,
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  History,
  ShieldAlert,
  RotateCcw,
  ExternalLink,
  Eye,
  X,
  Download,
  FileText,
  Star,
  BookOpen,
  Check,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import { useTicketStore } from '../store/ticketStore';
import { useAuthStore } from '../store/authStore';
import { useUserStore } from '../store/userStore';
import { useKnowledgeStore } from '../store/knowledgeStore';
import { ticketApi } from '../api/ticketApi';
import { isBackendSession } from '../api/axiosClient';
import { TICKET_STATUS, TICKET_PRIORITY } from '../utils/constants';
import { formatDate, formatCommentTimestamp, formatTicketCommentContent } from '../utils/formatters';
import { connectTicketRealtime } from '../services/ticketRealtimeClient';

const CHAT_ROLE_META = {
  ADMIN: {
    label: 'Quản trị viên · ADMIN',
    badgeLight: 'bg-rose-50 text-rose-700 border-rose-200',
    avatarCls: 'bg-rose-600 text-white',
  },
  MANAGER: {
    label: 'Quản lý · MANAGER',
    badgeLight: 'bg-purple-50 text-purple-700 border-purple-200',
    avatarCls: 'bg-purple-600 text-white',
  },
  AGENT: {
    label: 'Kỹ thuật viên · AGENT',
    badgeLight: 'bg-sky-50 text-sky-700 border-sky-200',
    avatarCls: 'bg-sky-600 text-white',
  },
  CUSTOMER: {
    label: 'Nhân viên · CUSTOMER',
    badgeLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    avatarCls: 'bg-emerald-600 text-white',
  },
};

const LIFECYCLE_STEPS = [
  { key: 'NEW', label: 'Mới tiếp nhận', subtitle: 'Khởi tạo yêu cầu' },
  { key: 'ASSIGNED', label: 'Đã phân công', subtitle: 'Điều phối kỹ thuật' },
  { key: 'IN_PROGRESS', label: 'Đang xử lý', subtitle: 'Khắc phục sự cố' },
  { key: 'RESOLVED', label: 'Đã giải quyết', subtitle: 'Chờ nghiệm thu' },
  { key: 'CLOSED', label: 'Đã đóng', subtitle: 'Hoàn tất & CSAT' },
];

const STAFF_CANNED_RESPONSES = [
  {
    id: 'ack',
    label: 'Đã tiếp nhận & đang kiểm tra',
    content:
      'Chào bạn, bộ phận Hỗ trợ Kỹ thuật IT đã tiếp nhận yêu cầu và đang tiến hành kiểm tra nguyên nhân sự cố. Chúng tôi sẽ cập nhật tiến độ xử lý trong thời gian sớm nhất.',
  },
  {
    id: 'need_info',
    label: 'Yêu cầu bổ sung ảnh chụp/log',
    content:
      'Chào bạn, để xác định chính xác nguyên nhân sự cố, vui lòng cung cấp thêm ảnh chụp màn hình thông báo lỗi hoặc mã thiết bị và vị trí làm việc hiện tại giúp kỹ thuật viên.',
  },
  {
    id: 'recheck',
    label: 'Hướng dẫn kiểm tra lại thiết bị',
    content:
      'Chào bạn, đội ngũ kỹ thuật đã cấu hình và đồng bộ lại dịch vụ từ xa. Vui lòng khởi động lại ứng dụng hoặc thiết bị và kiểm tra xem đã hoạt động bình thường chưa.',
  },
  {
    id: 'resolved',
    label: 'Thông báo đã khắc phục xong',
    content:
      'Chào bạn, sự cố đã được khắc phục hoàn tất và kiểm tra vận hành ổn định. Vui lòng nghiệm thu kết quả và bấm Xác nhận đóng phiếu nếu bạn đã hài lòng với giải pháp.',
  },
];

const MAX_COMMENT_ATTACHMENTS = 5;
const MAX_COMMENT_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const {
    tickets,
    isSyncing,
    fetchTickets,
    fetchTicketComments,
    syncSingleTicketRealtime,
    applyRealtimeEvent,
    updateTicketStatus,
    updateTicketPriority,
    assignTicket,
    addComment,
    resolveTicket,
    cancelTicket,
    reopenTicket,
    rateTicket,
  } = useTicketStore();

  useEffect(() => {
    fetchTickets().then(() => {
      if (id) fetchTicketComments(id);
    });
  }, [id, fetchTickets, fetchTicketComments]);
  const { user } = useAuthStore();
  const allUsers = useUserStore((state) => state.users);
  const { categories: kbCategories, addArticle: addKbArticle } = useKnowledgeStore();

  const isAdmin = user?.role === 'ADMIN';
  const isManager = user?.role === 'MANAGER';
  const isAgent = user?.role === 'AGENT';
  const isStaff = isAdmin || isManager || isAgent;
  const canSuperviseAllTickets = isAdmin || isManager;
  const canAssignTicket = isManager;
  const backendMode = isBackendSession();

  const [backendAgents, setBackendAgents] = useState([]);
  const [isLoadingAgents, setIsLoadingAgents] = useState(false);
  const [isSavingTicketMeta, setIsSavingTicketMeta] = useState(false);
  const [ticketSaveSuccess, setTicketSaveSuccess] = useState('');
  const [highlightAssigneeBox, setHighlightAssigneeBox] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());

  const loadBackendAgents = React.useCallback(() => {
    if (!canAssignTicket || !isBackendSession()) return;
    setIsLoadingAgents(true);
    ticketApi
      .getAgents()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setBackendAgents(list);
      })
      .catch(() => {})
      .finally(() => {
        setIsLoadingAgents(false);
      });
  }, [canAssignTicket]);

  useEffect(() => {
    loadBackendAgents();
  }, [loadBackendAgents]);

  // Dynamic list of active AGENT technicians only (matching backend UserServiceImpl.getActiveAgents())
  const sourceStaffUsers = backendMode
    ? backendAgents.filter((u) => u.isActive !== false && (!u.role || u.role === 'AGENT'))
    : allUsers.filter((u) => u.isActive && u.role === 'AGENT');

  const hasLoadedBackendTickets = !backendMode || tickets.some((t) => t.backendId != null);

  const dynamicTechnicians = sourceStaffUsers.map((u) => {
    const staffId = u.backendId ?? u.id;
    const rawFullName = String(u.fullName || '').trim();
    const baseNameLower = rawFullName.split('(')[0].trim().toLowerCase();
    const roleLabel =
      u.role === 'ADMIN' ? 'Admin' : u.role === 'MANAGER' ? 'Quản Lý' : 'Kỹ Thuật';

    // Avoid duplicate role parentheses when fullName already includes role text e.g. "Nguyễn Văn Nam (Kỹ thuật viên)"
    const alreadyHasRoleInName = /\((admin|quản trị|quản lý|trưởng phòng|kỹ thuật[^)]*)\)/i.test(
      rawFullName
    );
    const displayIdentity = alreadyHasRoleInName
      ? rawFullName
      : /\([^)]+\)$/.test(rawFullName)
      ? rawFullName.replace(/\(([^)]+)\)$/, `($1 · ${roleLabel})`)
      : `${rawFullName} (${roleLabel})`;

    let totalActive = 0;
    let inProgressCount = 0;
    let assignedWaitingCount = 0;
    let waitingUserCount = 0;

    if (hasLoadedBackendTickets && Array.isArray(tickets) && tickets.length > 0) {
      tickets.forEach((t) => {
        if (!t || ['RESOLVED', 'CLOSED', 'CANCELLED'].includes(t.status)) return;
        const matchedById =
          t.assigneeId != null && staffId != null && String(t.assigneeId) === String(staffId);
        const tAssigneeRaw = String(t.assignee || t.assignedTo || '').trim();
        const tAssigneeBase = tAssigneeRaw.split('(')[0].trim().toLowerCase();
        const matchedByName =
          !matchedById &&
          Boolean(
            tAssigneeRaw &&
              (tAssigneeRaw.toLowerCase() === rawFullName.toLowerCase() ||
                (baseNameLower && tAssigneeBase === baseNameLower))
          );
        if (!matchedById && !matchedByName) return;

        totalActive += 1;
        if (t.status === 'IN_PROGRESS') {
          inProgressCount += 1;
        } else if (t.status === 'WAITING_USER' || t.status === 'PENDING') {
          waitingUserCount += 1;
        } else {
          assignedWaitingCount += 1;
        }
      });
    } else {
      totalActive = Number(u.activeTicketCount ?? u.agentProfile?.currentTicketCount ?? 0);
      inProgressCount = Number(u.inProgressTicketCount ?? 0);
      assignedWaitingCount = Number(u.assignedWaitingIntakeCount ?? 0);
      waitingUserCount = Number(u.waitingUserTicketCount ?? 0);
    }

    const maxCap = Number(u.agentProfile?.maxActiveTickets) || 5;
    let workloadSuffix = 'Rảnh';
    if (totalActive === 0) {
      workloadSuffix = 'Rảnh';
    } else if (totalActive >= maxCap) {
      workloadSuffix = `Quá tải (${totalActive} ticket đang mở)`;
    } else if (inProgressCount > 0) {
      workloadSuffix =
        totalActive > inProgressCount
          ? `Đang xử lý ${inProgressCount} ticket (Tổng ${totalActive} ticket)`
          : `Đang xử lý ${inProgressCount} ticket`;
    } else if (assignedWaitingCount > 0 && waitingUserCount > 0) {
      workloadSuffix = `Đã giao ${assignedWaitingCount} ticket · Chờ phản hồi ${waitingUserCount} ticket`;
    } else if (assignedWaitingCount > 0) {
      workloadSuffix = `Đang nhận ${assignedWaitingCount} ticket (Chờ tiếp nhận)`;
    } else if (waitingUserCount > 0) {
      workloadSuffix = `Đang chờ người dùng phản hồi (${waitingUserCount} ticket)`;
    } else {
      workloadSuffix = `Đang phụ trách ${totalActive} ticket`;
    }

    return {
      id: staffId,
      value: rawFullName,
      totalActive,
      inProgressCount,
      workloadSuffix,
      label: `${displayIdentity} - ${workloadSuffix}`,
    };
  });

  const [activeCommentTab, setActiveCommentTab] = useState('PUBLIC'); // 'PUBLIC' or 'INTERNAL'

  useEffect(() => {
    if (!isStaff) {
      setActiveCommentTab('PUBLIC');
    }
  }, [isStaff]);
  const [commentText, setCommentText] = useState('');
  const [commentAttachments, setCommentAttachments] = useState([]);
  const [commentFileError, setCommentFileError] = useState('');
  const commentFileInputRef = useRef(null);
  const assigneeSelectRef = useRef(null);
  const conversationFeedRef = useRef(null);
  const prevCommentCountRef = useRef(0);
  const [assigneeWarning, setAssigneeWarning] = useState('');
  const [realtimeChannelState, setRealtimeChannelState] = useState('LOCAL');

  const [previewModal, setPreviewModal] = useState(null); // { url, name }
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveForm, setResolveForm] = useState({
    reason: '',
    solution: '',
  });

  // Promote Resolution to Knowledge Base Modal & Toast State
  const [showPromoteKbModal, setShowPromoteKbModal] = useState(false);
  const [kbForm, setKbForm] = useState({
    title: '',
    category: 'VPN_NET',
    summary: '',
    content: '',
  });
  const [kbToast, setKbToast] = useState(null); // { message, articleId }

  useEffect(() => {
    setCommentAttachments([]);
    setCommentFileError('');
  }, [id]);

  // Customer Modals State
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingFeedback, setRatingFeedback] = useState('');

  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Find ticket from store by ticketNumber/id OR numeric backendId
  const ticket = tickets.find((t) => t.id === id || (t.backendId && String(t.backendId) === String(id)));
  const isTicketClosedOrDone = ticket?.status === 'CLOSED' || ticket?.status === 'CANCELLED';
  const hasAssignee = Boolean((ticket?.assignee || ticket?.assignedTo || '').trim());

  useEffect(() => {
    if (hasAssignee) {
      setAssigneeWarning('');
    }
  }, [hasAssignee, id]);

  // Live 1-minute clock & comment refresh while ticket is open; stops automatically once ticket is CLOSED/CANCELLED
  useEffect(() => {
    if (!ticket || isTicketClosedOrDone) return undefined;

    const refreshActiveTicket = () => {
      setClockNow(Date.now());
      if (isBackendSession()) {
        syncSingleTicketRealtime(ticket.id);
      }
    };

    const intervalId = setInterval(refreshActiveTicket, 60000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshActiveTicket();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [id, ticket?.id, isTicketClosedOrDone, syncSingleTicketRealtime]);

  // Instant Realtime Chat Subscription (WebSocket + SSE + BroadcastChannel) while ticket is open
  useEffect(() => {
    if (!ticket || isTicketClosedOrDone) {
      setRealtimeChannelState('CLOSED');
      return undefined;
    }

    const connection = connectTicketRealtime({
      ticketId: ticket.id,
      backendId: ticket.backendId,
      onEvent: (event) => {
        applyRealtimeEvent(ticket.id, event);
        setClockNow(Date.now());
      },
      onSyncFallback: () => {
        syncSingleTicketRealtime(ticket.id);
      },
      onConnectionState: (mode) => {
        setRealtimeChannelState(mode);
      },
    });

    return () => {
      connection.disconnect();
    };
  }, [ticket?.id, ticket?.backendId, isTicketClosedOrDone, applyRealtimeEvent, syncSingleTicketRealtime]);

  const currentVisibleCommentCount = (ticket?.comments || []).filter((cmt) => {
    if (!isStaff) return !cmt.isInternal;
    if (activeCommentTab === 'INTERNAL') return true;
    return !cmt.isInternal;
  }).length;

  useEffect(() => {
    prevCommentCountRef.current = 0;
  }, [id, activeCommentTab]);

  // Smoothly scroll conversation feed to newest message when sent or received in realtime
  useEffect(() => {
    const el = conversationFeedRef.current;
    if (!el) return;
    if (prevCommentCountRef.current === 0 && currentVisibleCommentCount > 0) {
      el.scrollTop = el.scrollHeight;
    } else if (currentVisibleCommentCount > prevCommentCountRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
    prevCommentCountRef.current = currentVisibleCommentCount;
  }, [currentVisibleCommentCount, id, activeCommentTab]);

  const isAssignedAgent = (() => {
    if (!ticket || !user || !isAgent) return false;
    const currentUserId = user.backendId ?? user.id;
    if (
      ticket.assigneeId != null &&
      currentUserId != null &&
      (!isBackendSession() || ticket.backendId != null) &&
      Number(ticket.assigneeId) === Number(currentUserId)
    ) {
      return true;
    }
    const agentBaseName = (user.fullName || '').split('(')[0].toLowerCase().trim();
    const tAssigneeBase = (ticket.assignee || ticket.assignedTo || '')
      .split('(')[0]
      .toLowerCase()
      .trim();
    return Boolean(agentBaseName && tAssigneeBase && agentBaseName === tAssigneeBase);
  })();

  const canProcessTicketStatus = isAssignedAgent;

  // Enforce strict access control:
  // - ADMIN / MANAGER: supervisory & dispatch view access
  // - AGENT: strictly only tickets assigned to them (UC06 / Section 2.6.6)
  // - CUSTOMER: strictly only tickets created by them (UC03 / Section 2.6.3)
  const hasTicketAccess = (() => {
    if (!ticket || !user) return false;
    if (canSuperviseAllTickets) return true;
    if (isAgent) {
      return isAssignedAgent;
    }
    if (
      ticket.creatorId &&
      user.id &&
      (!isBackendSession() || ticket.backendId) &&
      Number(ticket.creatorId) === Number(user.id)
    ) {
      return true;
    }
    const userEmail = (user.email || '').toLowerCase().trim();
    const userName = (user.fullName || '').toLowerCase().trim();
    const userUsername = (user.username || '').toLowerCase().trim();
    const tEmail = (ticket.creatorEmail || '').toLowerCase().trim();
    const tCreatorBase = (ticket.creator || '').split('(')[0].toLowerCase().trim();
    const tRequesterBase = (ticket.requester || '').split('(')[0].toLowerCase().trim();
    const tUsername = (ticket.creatorUsername || '').toLowerCase().trim();

    if (userEmail && tEmail && tEmail === userEmail) return true;
    if (userUsername && tUsername && tUsername === userUsername) return true;
    if (userName && tCreatorBase && tCreatorBase === userName) return true;
    if (userName && tRequesterBase && tRequesterBase === userName) return true;
    return false;
  })();

  if (!ticket && isSyncing) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-600">Đang tải thông tin phiếu hỗ trợ...</p>
      </div>
    );
  }

  if (!ticket || !hasTicketAccess) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-800">
          {!ticket ? 'Không tìm thấy phiếu hỗ trợ' : 'Bạn không có quyền xem phiếu này'}
        </h2>
        <p className="text-xs text-slate-500">
          {!ticket
            ? 'Mã phiếu yêu cầu không tồn tại trong hệ thống.'
            : user?.role === 'AGENT'
            ? 'Nhân viên phụ trách chỉ được phép xem, trao đổi và xử lý các phiếu được Quản lý phân công cho mình.'
            : 'Người dùng chỉ được phép xem và trao đổi trên các phiếu do chính mình tạo.'}
        </p>
        <Button variant="primary" onClick={() => navigate(isStaff ? '/tickets' : '/portal/my-tickets')}>
          Quay lại danh sách phiếu
        </Button>
      </div>
    );
  }

  const statusInfo = TICKET_STATUS[ticket.status] || {
    label: ticket.status,
    color: 'bg-slate-100 text-slate-700 border-slate-300',
  };

  const priorityInfo = TICKET_PRIORITY[ticket.priority] || {
    label: ticket.priority,
    color: 'text-slate-600 bg-slate-50 border-slate-200',
  };

  const isAwaitingAcceptance = ticket.status === 'NEW' || ticket.status === 'ASSIGNED';

  const selectedAssigneeOptionValue = (() => {
    if (!hasAssignee) return '';
    if (ticket.assigneeId != null) {
      const byId = dynamicTechnicians.find((t) => String(t.id) === String(ticket.assigneeId));
      if (byId) return String(byId.id);
    }
    const byName = dynamicTechnicians.find((t) => t.value === ticket.assignee);
    if (byName) return String(byName.id);
    return `legacy:${ticket.assignee}`;
  })();

  const showTimedSaveSuccess = (msg) => {
    setTicketSaveSuccess(msg);
    setTimeout(() => {
      setTicketSaveSuccess((prev) => (prev === msg ? '' : prev));
    }, 4000);
  };

  const focusAssigneeControl = () => {
    setAssigneeWarning(
      isAwaitingAcceptance
        ? 'Vui lòng chọn Kỹ thuật viên (AGENT) phụ trách phiếu ở mục bên dưới để kỹ thuật viên tiếp nhận xử lý.'
        : 'Phiếu chưa có Kỹ thuật viên phụ trách. Vui lòng chọn Kỹ thuật viên ở mục bên dưới.'
    );
    setHighlightAssigneeBox(true);
    setTimeout(() => setHighlightAssigneeBox(false), 2200);
    if (assigneeSelectRef.current) {
      assigneeSelectRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      assigneeSelectRef.current.focus();
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!canProcessTicketStatus) {
      setAssigneeWarning(
        'Quản lý và Quản trị viên không được bấm Tiếp nhận / Giải quyết phiếu — chỉ Kỹ thuật viên (AGENT) đang được gán mới được chuyển trạng thái xử lý.'
      );
      return;
    }

    const requiresAssignedPerson = [
      'ASSIGNED',
      'IN_PROGRESS',
      'WAITING_USER',
      'RESOLVED',
      'CLOSED',
    ].includes(newStatus);

    if (requiresAssignedPerson && !hasAssignee) {
      focusAssigneeControl();
      return;
    }

    setAssigneeWarning('');
    if (newStatus === 'RESOLVED') {
      setShowResolveModal(true);
      return;
    }

    setIsSavingTicketMeta(true);
    try {
      const result = await updateTicketStatus(ticket.id, newStatus);
      if (result && result.ok === false) {
        setAssigneeWarning(result.error || 'Không thể cập nhật trạng thái phiếu. Vui lòng thử lại.');
        return;
      }
      if (backendMode) {
        const statusLabel = TICKET_STATUS[newStatus]?.label || newStatus;
        showTimedSaveSuccess(`Đã lưu trạng thái: ${statusLabel}`);
      }
    } catch (err) {
      setAssigneeWarning(err?.message || 'Không thể cập nhật trạng thái phiếu. Vui lòng thử lại.');
    } finally {
      setIsSavingTicketMeta(false);
    }
  };

  const handleSubmitResolution = async (e) => {
    e.preventDefault();
    if (!canProcessTicketStatus) {
      setShowResolveModal(false);
      setAssigneeWarning(
        'Chỉ Kỹ thuật viên (AGENT) đang được phân công mới được đánh dấu giải quyết phiếu.'
      );
      return;
    }
    if (!resolveForm.reason.trim() || !resolveForm.solution.trim()) return;

    const reason = resolveForm.reason.trim();
    const solution = resolveForm.solution.trim();
    setShowResolveModal(false);
    setResolveForm({ reason: '', solution: '' });
    setIsSavingTicketMeta(true);
    try {
      const result = await resolveTicket(ticket.id, reason, solution);
      if (result && result.ok === false) {
        setAssigneeWarning(result.error || 'Không thể lưu kết quả giải quyết phiếu.');
      } else if (backendMode) {
        showTimedSaveSuccess('Đã ghi nhận kết quả giải quyết phiếu');
      }
    } catch (err) {
      setAssigneeWarning(err?.message || 'Không thể lưu kết quả giải quyết phiếu.');
    } finally {
      setIsSavingTicketMeta(false);
    }
  };

  const handleAssigneeChange = async (selectedOptionValue) => {
    if (!canAssignTicket) {
      setAssigneeWarning('Chỉ duy nhất Quản lý (MANAGER) mới có quyền phân công phiếu hỗ trợ.');
      return;
    }
    if (selectedOptionValue.startsWith('legacy:')) return;
    setAssigneeWarning('');

    if (!selectedOptionValue) {
      if (ticket.status === 'RESOLVED') {
        setAssigneeWarning(
          'Phiếu đã giải quyết đang chờ người dùng nghiệm thu, chỉ có thể chuyển giao sang Kỹ thuật viên khác.'
        );
        return;
      }
      setIsSavingTicketMeta(true);
      try {
        const res = await assignTicket(ticket.id, '', null);
        if (res && res.ok === false) {
          setAssigneeWarning(res.error || 'Không thể hủy phân công trên máy chủ.');
        } else if (backendMode) {
          showTimedSaveSuccess('Đã hủy phân công kỹ thuật viên phụ trách');
        }
      } catch (err) {
        setAssigneeWarning(err?.message || 'Không thể hủy phân công trên máy chủ.');
      } finally {
        setIsSavingTicketMeta(false);
      }
      return;
    }

    const matchedTech = dynamicTechnicians.find(
      (tech) => String(tech.id) === String(selectedOptionValue) || tech.value === selectedOptionValue
    );
    if (!matchedTech) {
      setAssigneeWarning('Không tìm thấy thông tin Kỹ thuật viên đã chọn. Vui lòng tải lại danh sách.');
      return;
    }

    setIsSavingTicketMeta(true);
    try {
      const res = await assignTicket(ticket.id, matchedTech.value, matchedTech.id);
      if (res && res.ok === false) {
        setAssigneeWarning(res.error || 'Không thể lưu phân công kỹ thuật viên lên máy chủ.');
      } else if (backendMode) {
        showTimedSaveSuccess(`Đã phân công: ${matchedTech.value}`);
      }
    } catch (err) {
      setAssigneeWarning(err?.message || 'Không thể lưu phân công kỹ thuật viên lên máy chủ.');
    } finally {
      setIsSavingTicketMeta(false);
    }
  };

  const handleInsertCannedResponse = (tplContent) => {
    setCommentText((prev) => {
      const base = prev.trim();
      const combined = base ? `${base}\n${tplContent}` : tplContent;
      return combined.slice(0, 1000);
    });
  };

  const handleCommentFileChange = (e) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    setCommentFileError('');
    const fileArray = Array.from(selectedFiles);

    if (commentAttachments.length + fileArray.length > MAX_COMMENT_ATTACHMENTS) {
      setCommentFileError(`Mỗi phản hồi chỉ được đính kèm tối đa ${MAX_COMMENT_ATTACHMENTS} tệp hoặc hình ảnh.`);
      e.target.value = '';
      return;
    }

    const validFiles = [];
    for (const file of fileArray) {
      if (file.size > MAX_COMMENT_ATTACHMENT_BYTES) {
        setCommentFileError(`Tệp "${file.name}" vượt quá dung lượng tối đa 10 MB.`);
        continue;
      }
      validFiles.push(file);
    }

    validFiles.forEach((file) => {
      const sizeStr =
        file.size < 1024 * 1024
          ? `${Math.max(1, Math.round(file.size / 1024))} KB`
          : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
      const isImage =
        (file.type && file.type.startsWith('image/')) ||
        /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name);

      // Read images and files <= 2MB as DataURL for persistent preview/download; larger files use ObjectURL
      if (isImage || file.size <= 2 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          setCommentAttachments((prev) => {
            if (prev.length >= MAX_COMMENT_ATTACHMENTS) return prev;
            return [
              ...prev,
              {
                name: file.name,
                size: sizeStr,
                type: file.type || 'application/octet-stream',
                dataUrl: ev.target?.result || '',
                isImage,
              },
            ];
          });
        };
        reader.readAsDataURL(file);
      } else {
        const blobUrl = URL.createObjectURL(file);
        setCommentAttachments((prev) => {
          if (prev.length >= MAX_COMMENT_ATTACHMENTS) return prev;
          return [
            ...prev,
            {
              name: file.name,
              size: sizeStr,
              type: file.type || 'application/octet-stream',
              blobUrl,
              isImage: false,
            },
          ];
        });
      }
    });

    e.target.value = '';
  };

  const handleRemoveCommentAttachment = (idx) => {
    setCommentAttachments((prev) => prev.filter((_, i) => i !== idx));
    setCommentFileError('');
  };

  const handleSendComment = (e) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if ((!trimmed && commentAttachments.length === 0) || trimmed.length > 1000) return;
    if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') return;

    const authorName = user ? `${user.fullName}` : 'Bạn (Quản Trị / Kỹ Thuật)';
    const authorRole = user?.role || 'AGENT';

    addComment(ticket.id, {
      author: authorName,
      authorId: user?.backendId || user?.id || null,
      authorUsername: user?.username || '',
      role: authorRole,
      content: trimmed,
      isInternal: isStaff && activeCommentTab === 'INTERNAL',
      attachments: commentAttachments,
    });

    setCommentText('');
    setCommentAttachments([]);
    setCommentFileError('');
  };

  const inferKbCategory = () => {
    const haystack = `${ticket.category || ''} ${ticket.department || ''} ${ticket.title || ''}`.toLowerCase();
    if (/(mạng|wifi|wi-fi|vpn|switch|lan|internet)/.test(haystack)) return 'VPN_NET';
    if (/(máy in|in ấn|phần cứng|thiết bị|màn hình|kẹt giấy)/.test(haystack)) return 'PRINTER_HW';
    if (/(tài khoản|mật khẩu|phân quyền|2fa|bảo mật|đăng nhập)/.test(haystack)) return 'AUTH_SEC';
    if (kbCategories.some((c) => c.id === 'OFFICE_MAIL')) return 'OFFICE_MAIL';
    return kbCategories[0]?.id || 'VPN_NET';
  };

  const handleOpenPromoteKbModal = () => {
    const publicStaffReplies = (ticket.comments || []).filter(
      (c) => !c.isInternal && c.role !== 'CUSTOMER' && c.content
    );
    const fallbackSolution =
      publicStaffReplies.length > 0
        ? publicStaffReplies[publicStaffReplies.length - 1].content
        : 'Đã kiểm tra cấu hình kỹ thuật và khôi phục trạng thái vận hành ổn định.';

    const causeText =
      ticket.resolutionReason ||
      'Phát sinh lỗi cấu hình hoặc kết nối trong quá trình vận hành thiết bị / hệ thống của người dùng.';
    const solutionContent = ticket.solutionText || fallbackSolution;
    const rawSummary = `${solutionContent}`.replace(/\s+/g, ' ').trim();

    setKbForm({
      title: `Hướng dẫn xử lý: ${ticket.title}`,
      category: inferKbCategory(),
      summary: rawSummary.length > 150 ? `${rawSummary.slice(0, 147)}...` : rawSummary,
      content: [
        '### 1. Triệu chứng & Phạm vi ghi nhận',
        `- **Mã phiếu tham chiếu**: \`${ticket.id}\``,
        `- **Danh mục kỹ thuật**: ${ticket.category || 'Hỗ trợ kỹ thuật'} (${ticket.department || 'IT Operations'})`,
        `- **Mô tả sự cố**: ${ticket.description || ticket.title}`,
        '',
        '### 2. Nguyên nhân gốc (Root Cause)',
        causeText,
        '',
        '### 3. Quy trình & Giải pháp khắc phục',
        solutionContent,
      ].join('\n'),
    });
    setShowPromoteKbModal(true);
  };

  const handleConfirmPromoteKb = (e) => {
    e.preventDefault();
    if (!kbForm.title.trim() || !kbForm.content.trim()) return;

    const created = addKbArticle({
      title: kbForm.title.trim(),
      category: kbForm.category,
      summary: kbForm.summary.trim(),
      content: kbForm.content.trim(),
      author: user?.fullName || ticket.assignee || 'Kỹ Thuật Viên IT',
    });

    setShowPromoteKbModal(false);
    setKbToast({
      message: `Đã xuất bản vào Cơ sở tri thức: "${created.title}"`,
      articleId: created.id,
    });
    setTimeout(() => {
      setKbToast((prev) => (prev?.articleId === created.id ? null : prev));
    }, 6000);
  };

  const canPromoteToKb =
    isStaff && (Boolean(ticket.solutionText) || ticket.status === 'RESOLVED' || ticket.status === 'CLOSED');

  // Lifecycle Stepper Progress Calculation
  const isWaitingUser = ticket.status === 'WAITING_USER' || ticket.status === 'PENDING';
  const isCancelled = ticket.status === 'CANCELLED';
  const currentStepIndex = (() => {
    if (ticket.status === 'CLOSED') return 4;
    if (ticket.status === 'RESOLVED') return 3;
    if (ticket.status === 'IN_PROGRESS' || isWaitingUser) return 2;
    if (ticket.status === 'ASSIGNED') return 1;
    if (isCancelled) return ticket.assignee ? 1 : 0;
    return 0;
  })();

  const visibleComments = (ticket.comments || []).filter((cmt) => {
    if (!isStaff) return !cmt.isInternal; // Customer NEVER sees internal notes
    if (activeCommentTab === 'INTERNAL') return true;
    return !cmt.isInternal;
  });

  const visibleHistory = (ticket.history || []).filter(
    (h) =>
      isStaff ||
      (!h.isInternal && !String(h.content || '').toLowerCase().includes('ghi chú nội bộ'))
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification for Knowledge Base Promotion */}
      {kbToast && (
        <div className="fixed top-5 right-5 z-50 flex items-center space-x-3 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-2xl border border-slate-700 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span className="font-medium max-w-xs sm:max-w-md truncate">{kbToast.message}</span>
          <button
            type="button"
            onClick={() => navigate(`/knowledge-base?article=${kbToast.articleId}`)}
            className="px-2.5 py-1 rounded-lg bg-primary-600 hover:bg-primary-500 text-white font-semibold transition-colors flex-shrink-0 cursor-pointer"
          >
            Xem bài viết
          </button>
          <button
            type="button"
            onClick={() => setKbToast(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => navigate(isStaff ? '/tickets' : '/portal/my-tickets')}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-bold text-primary-600">{ticket.id}</span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${priorityInfo.color}`}
              >
                {priorityInfo.label}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${statusInfo.color}`}
              >
                {statusInfo.label}
              </span>
            </div>
            <h1 className="text-lg md:text-xl font-bold text-slate-900 mt-0.5">
              {ticket.title}
            </h1>
          </div>
        </div>

        {/* Quick Resolution Controls according to Separation-of-Duties RBAC */}
        <div className="flex flex-wrap items-center gap-2">
          {isStaff ? (
            <>
              {canProcessTicketStatus && !isTicketClosedOrDone && (
                <>
                  {ticket.status === 'NEW' || ticket.status === 'ASSIGNED' ? (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={isSavingTicketMeta}
                      onClick={() => handleStatusChange('IN_PROGRESS')}
                      title="Xác nhận bắt đầu tiếp nhận và xử lý phiếu được phân công"
                    >
                      <ShieldAlert className="w-4 h-4 mr-1" />
                      {isSavingTicketMeta ? 'Đang xử lý...' : 'Tiếp nhận xử lý'}
                    </Button>
                  ) : ticket.status === 'IN_PROGRESS' ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSavingTicketMeta}
                        onClick={() => handleStatusChange('WAITING_USER')}
                        className="text-purple-700 hover:bg-purple-50 border-purple-300"
                        title="Tạm dừng tính giờ SLA trong lúc đợi người dùng cung cấp thông tin"
                      >
                        <Clock className="w-4 h-4 mr-1 text-purple-600" />
                        Chờ người dùng (Dừng SLA)
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSavingTicketMeta}
                        onClick={() => handleStatusChange('RESOLVED')}
                        className="text-emerald-700 hover:bg-emerald-50 border-emerald-300"
                        title="Ghi nhận nguyên nhân và giải pháp hoàn thành"
                      >
                        <CheckCircle className="w-4 h-4 mr-1 text-emerald-600" />
                        Đánh dấu đã giải quyết
                      </Button>
                    </>
                  ) : isWaitingUser ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSavingTicketMeta}
                        onClick={() => handleStatusChange('IN_PROGRESS')}
                        className="text-blue-700 hover:bg-blue-50 border-blue-300"
                      >
                        <RotateCcw className="w-4 h-4 mr-1 text-blue-600" />
                        Tiếp tục xử lý (Chạy SLA)
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSavingTicketMeta}
                        onClick={() => handleStatusChange('RESOLVED')}
                        className="text-emerald-700 hover:bg-emerald-50 border-emerald-300"
                        title="Ghi nhận nguyên nhân và giải pháp hoàn thành"
                      >
                        <CheckCircle className="w-4 h-4 mr-1 text-emerald-600" />
                        Đánh dấu đã giải quyết
                      </Button>
                    </>
                  ) : ticket.status === 'RESOLVED' ? (
                    <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                      <span>Đã giải quyết — Chờ người dùng nghiệm thu</span>
                    </span>
                  ) : null}
                </>
              )}

              {isManager && !isTicketClosedOrDone && (
                !hasAssignee ? (
                  <button
                    type="button"
                    onClick={focusAssigneeControl}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 transition-colors cursor-pointer"
                    title="Bấm để chuyển đến mục chọn Kỹ thuật viên (AGENT) phụ trách ở khung bên phải"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                    <span>Phân công kỹ thuật viên phụ trách</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                    <User className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                    <span>Phụ trách: {ticket.assignee} (Kỹ thuật viên tiếp nhận &amp; xử lý)</span>
                  </span>
                )
              )}

              {isAdmin && !isTicketClosedOrDone && (
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  <Eye className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  <span>Chế độ giám sát (Quản lý phân công · Kỹ thuật viên xử lý)</span>
                </span>
              )}

              {canPromoteToKb && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleOpenPromoteKbModal}
                  className="text-primary-700 hover:bg-primary-50 border-primary-300"
                  title="Chuyển đổi nguyên nhân và giải pháp của phiếu này thành cẩm nang tri thức"
                >
                  <BookOpen className="w-4 h-4 mr-1 text-primary-600" />
                  Lưu Giải Pháp Vào Cơ Sở Tri Thức
                </Button>
              )}
            </>
          ) : (
            /* Customer Actions */
            <>
              {ticket.status === 'WAITING_USER' && (
                <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center space-x-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Kỹ thuật viên đang đợi phản hồi từ bạn</span>
                </span>
              )}

              {ticket.status === 'RESOLVED' && (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setRatingScore(5);
                      setRatingFeedback('');
                      setShowRatingModal(true);
                    }}
                  >
                    <CheckCircle className="w-4 h-4 mr-1.5" />
                    Xác nhận khắc phục & Đóng phiếu
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setReopenReason('');
                      setShowReopenModal(true);
                    }}
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                  >
                    <RotateCcw className="w-4 h-4 mr-1.5" />
                    Chưa ổn, mở lại phiếu
                  </Button>
                </>
              )}

              {(ticket.status === 'NEW' || ticket.status === 'ASSIGNED') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelReason('');
                    setShowCancelModal(true);
                  }}
                  className="text-rose-600 border-rose-200 hover:bg-rose-50"
                >
                  <X className="w-4 h-4 mr-1.5" />
                  Hủy yêu cầu hỗ trợ
                </Button>
              )}

              {ticket.status === 'CLOSED' && (
                <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Phiếu đã đóng hoàn tất
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Visual Ticket Lifecycle Stepper */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Tiến Trình Vòng Đời Phiếu Hỗ Trợ
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Theo dõi trực quan các giai đoạn tiếp nhận, xử lý kỹ thuật và nghiệm thu dịch vụ
            </p>
          </div>
          <div>
            {isWaitingUser ? (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-300">
                <Clock className="w-3.5 h-3.5 text-purple-600" />
                <span>Tạm dừng SLA — Chờ phản hồi người dùng</span>
              </span>
            ) : isCancelled ? (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-300">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>Trạng thái đặc biệt: Đã hủy yêu cầu</span>
              </span>
            ) : ticket.status === 'CLOSED' ? (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Đã đóng phiếu hoàn tất (Bước 5/5)</span>
              </span>
            ) : (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary-50 text-primary-700 border border-primary-200">
                <CheckCircle className="w-3.5 h-3.5 text-primary-600" />
                <span>
                  Giai đoạn {currentStepIndex + 1}/5: {LIFECYCLE_STEPS[currentStepIndex]?.label}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 sm:gap-2">
          {LIFECYCLE_STEPS.map((step, idx) => {
            const isCompleted =
              !isCancelled && (idx < currentStepIndex || ticket.status === 'CLOSED');
            const isPassedBeforeCancel = isCancelled && idx < currentStepIndex;
            const isCurrent = idx === currentStepIndex;

            let circleClasses = 'bg-slate-100 text-slate-400 border-slate-200';
            let labelClasses = 'text-slate-400';
            let subLabel = step.subtitle;

            if (isCompleted || isPassedBeforeCancel) {
              circleClasses = 'bg-emerald-600 text-white border-emerald-600 shadow-xs';
              labelClasses = 'text-slate-900';
            } else if (isCurrent) {
              if (isCancelled) {
                circleClasses = 'bg-rose-50 text-rose-600 border-rose-400 ring-4 ring-rose-100';
                labelClasses = 'text-rose-700';
                subLabel = 'Đã hủy yêu cầu';
              } else if (isWaitingUser) {
                circleClasses = 'bg-purple-50 text-purple-700 border-purple-400 ring-4 ring-purple-100';
                labelClasses = 'text-purple-800';
                subLabel = 'Tạm dừng — Chờ phản hồi';
              } else if (ticket.status === 'RESOLVED') {
                circleClasses = 'bg-emerald-50 text-emerald-700 border-emerald-500 ring-4 ring-emerald-100';
                labelClasses = 'text-emerald-800';
              } else {
                circleClasses = 'bg-primary-600 text-white border-primary-600 ring-4 ring-primary-100';
                labelClasses = 'text-primary-700';
              }
            }

            return (
              <div key={step.key} className="relative flex sm:flex-col items-center sm:text-center gap-3 sm:gap-1.5">
                {idx < LIFECYCLE_STEPS.length - 1 && (
                  <div
                    className={`hidden sm:block absolute top-4 left-1/2 w-full h-0.5 ${
                      idx < currentStepIndex && !isCancelled
                        ? 'bg-emerald-500'
                        : isPassedBeforeCancel
                        ? 'bg-rose-300'
                        : 'bg-slate-200'
                    }`}
                  />
                )}
                <div
                  className={`relative z-10 w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-bold flex-shrink-0 transition-all ${circleClasses}`}
                >
                  {isCompleted || isPassedBeforeCancel ? (
                    <Check className="w-4 h-4" />
                  ) : isCurrent && isCancelled ? (
                    <X className="w-4 h-4" />
                  ) : isCurrent && isWaitingUser ? (
                    <Clock className="w-4 h-4" />
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className={`text-xs font-bold leading-tight ${labelClasses}`}>{step.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 truncate">{subLabel}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Left 70% conversation, Right 30% metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Description & Comments */}
        <div className="lg:col-span-2 space-y-6">
          {/* Manager P1 Escalation Banner on >= 3rd Reopen */}
          {ticket.isEscalatedToManager && (
            <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4.5 space-y-1.5 text-rose-900 shadow-2xs">
              <div className="flex items-center space-x-2 font-bold text-xs uppercase tracking-wider text-rose-800">
                <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>Cảnh Báo Leo Thang Quản Lý (P1 - Khẩn Cấp)</span>
              </div>
              <p className="text-xs text-rose-800 leading-relaxed">
                Phiếu hỗ trợ đã được mở lại lần thứ <strong>{ticket.reopenCount || 3}</strong> (vượt ngưỡng 2 lần tiêu chuẩn). Hệ thống đã tự động nâng độ ưu tiên lên <strong>Khẩn cấp (P1 - URGENT)</strong> và chuyển thông báo cho Quản lý bộ phận trực tiếp giám sát xử lý.
              </p>
            </div>
          )}

          {/* Waiting User Action Banner (ITSM Step 5) */}
          {ticket.status === 'WAITING_USER' && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4.5 space-y-2 text-amber-900 shadow-2xs">
              <div className="flex items-center space-x-2 font-bold text-xs uppercase tracking-wider text-amber-800">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Kỹ Thuật Viên Đang Đợi Thông Tin Phản Hồi Từ Bạn</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Kỹ thuật viên đã tiếp nhận và yêu cầu bạn cung cấp thêm thông tin hoặc kiểm tra lại thiết bị. Vui lòng nhập nội dung trả lời vào khung phản hồi phía dưới. Khi bạn gửi phản hồi, hệ thống sẽ tự động kích hoạt lại trạng thái <strong>Đang xử lý</strong>.
              </p>
            </div>
          )}

          {/* Cancellation Notice if cancelled (Baocao_DA UC03 / UC06) */}
          {ticket.status === 'CANCELLED' && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4.5 space-y-1.5 text-rose-800">
              <div className="flex items-center space-x-2 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Phiếu Yêu Cầu Đã Bị Hủy Bởi Người Dùng (FR03 / UC03)</span>
              </div>
              <p className="text-xs text-rose-700">
                Lý do hủy: <strong>{ticket.cancellationReason || 'Người dùng đã hủy trước khi kỹ thuật viên tiếp nhận.'}</strong>
              </p>
            </div>
          )}

          {/* Resolution Summary Card if resolved or closed */}
          {(ticket.resolutionReason || ticket.solutionText || ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center space-x-2 text-emerald-800 font-bold text-xs uppercase tracking-wider">
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Ghi Nhận Kết Quả Xử Lý & Giải Pháp (ITSM Step 6)</span>
                </div>
                {canPromoteToKb && (
                  <button
                    type="button"
                    onClick={handleOpenPromoteKbModal}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors self-start sm:self-auto cursor-pointer shadow-2xs"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Lưu Giải Pháp Vào Cơ Sở Tri Thức</span>
                  </button>
                )}
              </div>
              <div className="text-xs space-y-1 text-slate-700 pt-1">
                <div>
                  <strong className="text-slate-900">Nguyên nhân sự cố:</strong>{' '}
                  {ticket.resolutionReason || 'Đã kiểm tra và xác định nguyên nhân kỹ thuật.'}
                </div>
                <div>
                  <strong className="text-slate-900">Giải pháp khắc phục:</strong>{' '}
                  {ticket.solutionText || 'Đã hoàn tất xử lý và khôi phục dịch vụ ổn định cho người dùng.'}
                </div>
              </div>
            </div>
          )}

          {/* Issue Content Card */}
          <Card title="Nội dung sự cố ban đầu">
            <p className="text-xs md:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {ticket.description || 'Không có mô tả chi tiết cho sự cố này.'}
            </p>

            {ticket.attachments && ticket.attachments.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-700 block mb-2.5">
                  Tệp & Hình ảnh đính kèm ({ticket.attachments.length}):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {ticket.attachments.map((file, idx) => {
                    const isImg = file.isImage || (file.dataUrl && file.dataUrl.startsWith('data:image')) || (file.name && /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name));
                    return (
                      <div
                        key={idx}
                        className="flex items-center space-x-2.5 p-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 transition-all text-xs group"
                      >
                        {isImg && file.dataUrl ? (
                          <div
                            onClick={() => setPreviewModal({ url: file.dataUrl, name: file.name })}
                            className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 cursor-pointer flex-shrink-0 group/img"
                            title="Bấm để xem ảnh phóng to"
                          >
                            <img
                              src={file.dataUrl}
                              alt={file.name}
                              className="w-full h-full object-cover group-hover/img:scale-105 transition-transform"
                            />
                            <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity text-white">
                              <Eye className="w-3.5 h-3.5" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-primary-100/70 flex items-center justify-center flex-shrink-0 text-primary-600">
                            <FileText className="w-5 h-5" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-slate-800 block truncate" title={file.name}>
                            {file.name}
                          </span>
                          <span className="text-[10px] text-slate-400 block">{file.size || 'Tệp đính kèm'}</span>
                          {file.dataUrl && (
                            <a
                              href={file.dataUrl}
                              download={file.name}
                              className="text-[10px] text-primary-600 hover:underline font-medium inline-flex items-center space-x-0.5 mt-0.5"
                            >
                              <Download className="w-2.5 h-2.5 mr-0.5" />
                              <span>Tải về</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* Comment Stream — 2-Sided Zalo / Messenger Realtime Chat */}
          <Card bodyClassName="p-0 overflow-hidden">
            {/* Header & Tabs for comment mode */}
            {isStaff ? (
              <div className="border-b border-slate-200 px-5 pt-3 bg-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex space-x-4">
                  <button
                    type="button"
                    onClick={() => setActiveCommentTab('PUBLIC')}
                    className={`pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                      activeCommentTab === 'PUBLIC'
                        ? 'border-primary-600 text-primary-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Trao đổi công khai (Khách hàng thấy)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveCommentTab('INTERNAL')}
                    className={`pb-3 text-xs font-semibold border-b-2 flex items-center space-x-1.5 transition-colors cursor-pointer ${
                      activeCommentTab === 'INTERNAL'
                        ? 'border-amber-600 text-amber-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                    <span>Ghi chú nội bộ (Chỉ Kỹ thuật)</span>
                  </button>
                </div>
                <div className="pb-3 flex items-center space-x-2 text-[11px]">
                  {isTicketClosedOrDone ? (
                    <span className="text-slate-400">Đã chốt thời gian khi đóng phiếu</span>
                  ) : (
                    <>
                      <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>
                          Realtime trực tuyến
                          {realtimeChannelState === 'WS'
                            ? ' (WS)'
                            : realtimeChannelState === 'SSE'
                            ? ' (Stream)'
                            : ''}
                        </span>
                      </span>
                      <span className="hidden sm:inline text-slate-400">
                        · Tự động cập nhật mỗi 1 phút
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="border-b border-slate-200 px-5 py-3 bg-white flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Nội Dung Trao Đổi & Phản Hồi
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {isTicketClosedOrDone
                      ? 'Phiếu đã hoàn tất — mốc thời gian đã chốt'
                      : 'Tin nhắn hai chiều hiển thị tức thời • Tự động làm mới thời gian mỗi 1 phút'}
                  </span>
                </div>
                {!isTicketClosedOrDone && (
                  <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Realtime trực tuyến</span>
                  </span>
                )}
              </div>
            )}

            {/* 2-Sided Zalo / Messenger Conversation Feed */}
            <div
              ref={conversationFeedRef}
              className="px-4 sm:px-5 py-5 space-y-4 min-h-[260px] max-h-[480px] overflow-y-auto bg-slate-100/75"
            >
              {visibleComments.length > 0 ? (
                visibleComments.map((cmt) => {
                  const roleKey = CHAT_ROLE_META[cmt.role] ? cmt.role : 'AGENT';
                  const roleMeta = CHAT_ROLE_META[roleKey];
                  const isStaffAuthor =
                    cmt.role === 'ADMIN' || cmt.role === 'MANAGER' || cmt.role === 'AGENT';

                  const isOwnMessage = (() => {
                    if (!user) return false;
                    const curUsername = (user.username || '').trim().toLowerCase();
                    const cmtUsername = (cmt.authorUsername || '').trim().toLowerCase();
                    if (curUsername && cmtUsername) {
                      return curUsername === cmtUsername;
                    }
                    if (
                      cmt.authorId != null &&
                      (user.backendId != null || user.id != null) &&
                      (!isBackendSession() || ticket.backendId)
                    ) {
                      return String(cmt.authorId) === String(user.backendId ?? user.id);
                    }
                    const curName = (user.fullName || '').trim().toLowerCase();
                    const cmtName = (cmt.author || '').trim().toLowerCase();
                    return Boolean(curName && cmtName && curName === cmtName);
                  })();

                  // 2-sided separation:
                  // - Customer viewer: Customer side on RIGHT, IT Support staff side on LEFT
                  // - Staff viewer: IT Support staff side on RIGHT (own bubble vivid primary, colleague tinted), Customer side on LEFT
                  const isRightSide = isStaff
                    ? isStaffAuthor || isOwnMessage
                    : !isStaffAuthor || isOwnMessage;

                  const isPrimaryOwnBubble = isRightSide && isOwnMessage && !cmt.isInternal;

                  const bubbleClasses = cmt.isInternal
                    ? 'bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl rounded-tr-xs shadow-2xs'
                    : isPrimaryOwnBubble
                    ? 'bg-primary-600 text-white border border-primary-600 rounded-2xl rounded-tr-xs shadow-sm'
                    : isRightSide
                    ? 'bg-sky-50 border border-sky-200 text-slate-800 rounded-2xl rounded-tr-xs shadow-2xs'
                    : 'bg-white border border-slate-200/95 text-slate-800 rounded-2xl rounded-tl-xs shadow-2xs';

                  const initialChar = (cmt.author || 'U').trim().charAt(0).toUpperCase();

                  return (
                    <div
                      key={cmt.id}
                      data-chat-side={isRightSide ? 'right' : 'left'}
                      data-chat-own={isOwnMessage ? 'true' : 'false'}
                      className={`flex items-start gap-2.5 sm:gap-3 ${
                        isRightSide ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      {/* Role-Colored Avatar */}
                      <div
                        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-2xs flex-shrink-0 mt-0.5 ${roleMeta.avatarCls}`}
                        title={`${cmt.author} (${roleMeta.label})`}
                      >
                        {initialChar}
                      </div>

                      {/* Message Column (Header + Bubble + Timestamp) */}
                      <div
                        className={`max-w-[85%] sm:max-w-[74%] flex flex-col ${
                          isRightSide ? 'items-end' : 'items-start'
                        }`}
                      >
                        {/* Sender Name, "Bạn" Tag, Role Badge & Internal Badge */}
                        <div
                          className={`flex flex-wrap items-center gap-1.5 mb-1 px-0.5 ${
                            isRightSide ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <span className="text-xs font-bold text-slate-800">{cmt.author}</span>
                          {isOwnMessage && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-primary-100 text-primary-700 font-bold">
                              Bạn
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-md border font-semibold ${roleMeta.badgeLight}`}
                          >
                            {roleMeta.label}
                          </span>
                          {cmt.isInternal && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-200/90 text-amber-900 font-semibold inline-flex items-center">
                              <Lock className="w-2.5 h-2.5 mr-0.5" />
                              Nội bộ
                            </span>
                          )}
                        </div>

                        {/* Zalo / Messenger Chat Bubble */}
                        <div className={`px-3.5 sm:px-4 py-2.5 ${bubbleClasses}`}>
                          <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line break-words">
                            {formatTicketCommentContent(cmt.content)}
                          </p>

                          {/* Comment Attachments (UC05 / FR05) */}
                          {Array.isArray(cmt.attachments) && cmt.attachments.length > 0 && (
                            <div
                              className={`mt-2.5 pt-2.5 border-t grid grid-cols-1 gap-2 ${
                                isPrimaryOwnBubble ? 'border-white/20' : 'border-slate-200/75'
                              }`}
                            >
                              {cmt.attachments.map((att, attIdx) => {
                                const previewUrl = att.dataUrl || att.blobUrl || '';
                                const isImg =
                                  att.isImage ||
                                  (previewUrl && previewUrl.startsWith('data:image')) ||
                                  (att.name && /\.(png|jpe?g|gif|webp|bmp)$/i.test(att.name));
                                const downloadHref =
                                  previewUrl ||
                                  `data:text/plain;charset=utf-8,${encodeURIComponent(
                                    `Tệp đính kèm phản hồi: ${att.name}`
                                  )}`;

                                return (
                                  <div
                                    key={`${cmt.id}-att-${attIdx}`}
                                    className={`flex items-center space-x-2.5 p-2 rounded-xl border transition-colors text-xs ${
                                      isPrimaryOwnBubble
                                        ? 'border-white/25 bg-white/15 hover:bg-white/20 text-white'
                                        : 'border-slate-200 bg-slate-50/90 hover:bg-white text-slate-800'
                                    }`}
                                  >
                                    {isImg && previewUrl ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewModal({ url: previewUrl, name: att.name })
                                        }
                                        className="relative w-11 h-11 rounded-lg overflow-hidden border border-slate-200/60 flex-shrink-0 group/cmtimg cursor-pointer"
                                        title="Bấm để phóng to hình ảnh"
                                      >
                                        <img
                                          src={previewUrl}
                                          alt={att.name}
                                          className="w-full h-full object-cover group-hover/cmtimg:scale-105 transition-transform"
                                        />
                                        <span className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover/cmtimg:opacity-100 flex items-center justify-center transition-opacity text-white">
                                          <Eye className="w-3.5 h-3.5" />
                                        </span>
                                      </button>
                                    ) : (
                                      <div
                                        className={`w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                          isPrimaryOwnBubble
                                            ? 'bg-white/20 text-white'
                                            : 'bg-primary-100/70 text-primary-600'
                                        }`}
                                      >
                                        <FileText className="w-4 h-4" />
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <span
                                        className={`font-semibold block truncate ${
                                          isPrimaryOwnBubble ? 'text-white' : 'text-slate-800'
                                        }`}
                                        title={att.name}
                                      >
                                        {att.name}
                                      </span>
                                      <div className="flex items-center space-x-2 mt-0.5">
                                        <span
                                          className={`text-[10px] ${
                                            isPrimaryOwnBubble
                                              ? 'text-primary-100'
                                              : 'text-slate-400'
                                          }`}
                                        >
                                          {att.size || 'Tệp đính kèm'}
                                        </span>
                                        <a
                                          href={downloadHref}
                                          download={att.name}
                                          className={`text-[10px] hover:underline font-semibold inline-flex items-center ${
                                            isPrimaryOwnBubble
                                              ? 'text-white'
                                              : 'text-primary-600'
                                          }`}
                                        >
                                          <Download className="w-2.5 h-2.5 mr-0.5" />
                                          Tải về
                                        </a>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Timestamp Below Bubble */}
                        <span
                          className="text-[10px] text-slate-400 mt-1 px-1"
                          title={cmt.createdAt ? formatDate(cmt.createdAt) : cmt.time || ''}
                        >
                          {formatCommentTimestamp(cmt, clockNow, isTicketClosedOrDone)}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-10 text-slate-400 text-xs italic">
                  Chưa có trao đổi nào. Hãy nhập nội dung bên dưới để bắt đầu hội thoại trực tuyến.
                </div>
              )}
            </div>

            {/* Reply Input Form (Hidden when ticket is CLOSED or CANCELLED per UC 2.6.4 Step 2.3) */}
            {ticket.status === 'CLOSED' || ticket.status === 'CANCELLED' ? (
              <div className="p-4 border-t border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
                Phiếu đã {ticket.status === 'CLOSED' ? 'đóng hoàn tất' : 'bị hủy'} — không thể gửi thêm trao đổi mới.
              </div>
            ) : (
              <form onSubmit={handleSendComment} className="p-4 border-t border-slate-200 bg-slate-50/50 space-y-2.5">
                {/* Staff Canned Responses (Mẫu phản hồi nhanh) */}
                {isStaff && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">
                      Mẫu phản hồi nhanh:
                    </span>
                    {STAFF_CANNED_RESPONSES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleInsertCannedResponse(tpl.content)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700 transition-colors cursor-pointer"
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  rows={3}
                  maxLength={1000}
                  placeholder={
                    isStaff
                      ? activeCommentTab === 'INTERNAL'
                        ? 'Nhập ghi chú kỹ thuật bảo mật (chỉ nhân viên IT đọc được)...'
                        : 'Nhập tin nhắn gửi cho người yêu cầu (Ctrl + Enter để gửi nhanh)...'
                      : 'Nhập tin nhắn trao đổi với kỹ thuật viên (Ctrl + Enter để gửi nhanh)...'
                  }
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      handleSendComment(e);
                    }
                  }}
                  className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 bg-white"
                />

                {/* Comment Attachment Error */}
                {commentFileError && (
                  <div className="flex items-center space-x-1.5 text-xs text-rose-600 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{commentFileError}</span>
                  </div>
                )}

                {/* Staged Comment Attachments Preview */}
                {commentAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {commentAttachments.map((att, idx) => (
                      <div
                        key={`${att.name}-${idx}`}
                        className="inline-flex items-center space-x-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                      >
                        {att.isImage && att.dataUrl ? (
                          <img
                            src={att.dataUrl}
                            alt={att.name}
                            className="w-6 h-6 rounded object-cover border border-slate-200"
                          />
                        ) : (
                          <FileText className="w-4 h-4 text-primary-600 flex-shrink-0" />
                        )}
                        <span className="font-medium text-slate-700 max-w-[160px] truncate" title={att.name}>
                          {att.name}
                        </span>
                        <span className="text-[10px] text-slate-400">({att.size})</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCommentAttachment(idx)}
                          className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Gỡ tệp đính kèm"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={commentFileInputRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.log,.zip,.csv"
                      onChange={handleCommentFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => commentFileInputRef.current?.click()}
                      disabled={commentAttachments.length >= MAX_COMMENT_ATTACHMENTS}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Đính kèm tối đa 3 tệp hoặc hình ảnh (mỗi tệp tối đa 10 MB)"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                      <span>Đính kèm tệp/ảnh ({commentAttachments.length}/{MAX_COMMENT_ATTACHMENTS})</span>
                    </button>
                    <span className="text-[11px] text-slate-400">
                      {isStaff
                        ? activeCommentTab === 'INTERNAL'
                          ? 'Ghi chú nội bộ (Khách hàng không nhìn thấy nội dung này)'
                          : 'Tin nhắn công khai gửi đến khách hàng'
                        : 'Tin nhắn gửi trực tiếp đến kỹ thuật viên phụ trách'}{' '}
                      ({commentText.length}/1000)
                    </span>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant={isStaff && activeCommentTab === 'INTERNAL' ? 'secondary' : 'primary'}
                    disabled={!commentText.trim() && commentAttachments.length === 0}
                  >
                    <Send className="w-3.5 h-3.5 mr-1" />
                    Gửi phản hồi
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        {/* Right Column: Ticket Meta & SLA Policy */}
        <div className="space-y-6">
          {/* Metadata Card */}
          <Card title={isStaff ? 'Thông Tin Quản Trị' : 'Thông Tin Phiếu Yêu Cầu'}>
            <div className="space-y-3.5 text-xs">
              {isStaff && assigneeWarning && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-start space-x-2 text-[11px] font-medium"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span>{assigneeWarning}</span>
                </div>
              )}

              {isStaff && !assigneeWarning && (isSavingTicketMeta || ticketSaveSuccess) && (
                <div
                  className={`p-2 rounded-lg border flex items-center space-x-2 text-[11px] font-semibold ${
                    isSavingTicketMeta
                      ? 'bg-sky-50 border-sky-200 text-sky-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>
                    {isSavingTicketMeta ? 'Đang lưu thay đổi lên hệ thống...' : ticketSaveSuccess}
                  </span>
                </div>
              )}

              <div>
                <label className="text-slate-500 block mb-1">Trạng thái phiếu:</label>
                {canProcessTicketStatus && !isTicketClosedOrDone && ticket.status !== 'RESOLVED' ? (
                  <select
                    value={ticket.status === 'PENDING' ? 'WAITING_USER' : ticket.status}
                    disabled={isSavingTicketMeta}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:opacity-60"
                  >
                    {(ticket.status === 'NEW' || ticket.status === 'ASSIGNED') && (
                      <option value={ticket.status} disabled>
                        {statusInfo.label} (Hiện tại)
                      </option>
                    )}
                    <option value="IN_PROGRESS">Đang xử lý (IN_PROGRESS)</option>
                    <option value="WAITING_USER">Chờ người dùng (PENDING / Dừng SLA)</option>
                    <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
                  </select>
                ) : (
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${statusInfo.color}`}
                    >
                      {statusInfo.label}
                    </span>
                    {canSuperviseAllTickets && !isTicketClosedOrDone && (
                      <span className="text-[11px] text-slate-500 block mt-1">
                        Chỉ Kỹ thuật viên (AGENT) đang được phân công mới được Tiếp nhận &amp; Giải quyết phiếu.
                      </span>
                    )}
                  </div>
                )}
              </div>

              {canSuperviseAllTickets && !isTicketClosedOrDone ? (
                <div>
                  <label className="text-slate-500 block mb-1">Mức độ ưu tiên (SLA):</label>
                  <select
                    value={ticket.priority || 'MEDIUM'}
                    disabled={isSavingTicketMeta}
                    onChange={async (e) => {
                      const nextPriority = e.target.value;
                      setIsSavingTicketMeta(true);
                      try {
                        const res = await updateTicketPriority(ticket.id, nextPriority);
                        if (res && res.ok === false) {
                          setAssigneeWarning(res.error || 'Không thể cập nhật mức độ ưu tiên.');
                        } else if (backendMode) {
                          showTimedSaveSuccess('Đã cập nhật mức độ ưu tiên & SLA');
                        }
                      } catch (err) {
                        setAssigneeWarning(err?.message || 'Không thể cập nhật mức độ ưu tiên.');
                      } finally {
                        setIsSavingTicketMeta(false);
                      }
                    }}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:opacity-60"
                  >
                    <option value="LOW">Thấp (P4 - LOW)</option>
                    <option value="MEDIUM">Trung bình (P3 - MEDIUM)</option>
                    <option value="HIGH">Cao (P2 - HIGH)</option>
                    <option value="URGENT">Khẩn cấp (P1 - URGENT)</option>
                  </select>
                </div>
              ) : isStaff ? (
                <div>
                  <label className="text-slate-500 block mb-1">Mức độ ưu tiên (SLA):</label>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${priorityInfo.color}`}
                  >
                    {priorityInfo.label}
                  </span>
                </div>
              ) : null}

              <div
                className={
                  highlightAssigneeBox
                    ? 'p-2 -mx-2 rounded-xl ring-2 ring-amber-400 bg-amber-50/50 transition-all'
                    : 'transition-all'
                }
              >
                <label className="text-slate-500 block mb-1">
                  Kỹ thuật viên phụ trách:{' '}
                  {canAssignTicket && !isTicketClosedOrDone && <span className="text-rose-500">*</span>}
                </label>
                {canAssignTicket ? (
                  <>
                    <select
                      ref={assigneeSelectRef}
                      value={selectedAssigneeOptionValue}
                      onChange={(e) => handleAssigneeChange(e.target.value)}
                      disabled={
                        isTicketClosedOrDone ||
                        isSavingTicketMeta ||
                        (backendMode && isLoadingAgents && dynamicTechnicians.length === 0)
                      }
                      className={`w-full px-2.5 py-2 border rounded-lg font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-slate-100 disabled:text-slate-500 ${
                        !hasAssignee && !isTicketClosedOrDone
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      <option value="" disabled={ticket.status === 'RESOLVED'}>
                        {backendMode && isLoadingAgents && dynamicTechnicians.length === 0
                          ? '-- Đang tải danh sách kỹ thuật viên... --'
                          : ticket.status === 'RESOLVED'
                          ? '-- Chỉ chuyển giao sang Kỹ thuật viên khác --'
                          : '-- Chưa phân công --'}
                      </option>
                      {dynamicTechnicians.map((tech) => (
                        <option key={String(tech.id)} value={String(tech.id)}>
                          {tech.label}
                        </option>
                      ))}
                      {selectedAssigneeOptionValue.startsWith('legacy:') && ticket.assignee && (
                        <option value={selectedAssigneeOptionValue} disabled>
                          {ticket.assignee}
                        </option>
                      )}
                    </select>
                    {backendMode && !isLoadingAgents && dynamicTechnicians.length === 0 && (
                      <button
                        type="button"
                        onClick={loadBackendAgents}
                        className="mt-1 text-[11px] font-semibold text-primary-600 hover:underline cursor-pointer"
                      >
                        Tải lại danh sách Kỹ thuật viên (AGENT)
                      </button>
                    )}
                    {!hasAssignee && !isTicketClosedOrDone && (
                      <span className="text-[11px] text-amber-700 font-medium block mt-1">
                        Chọn Kỹ thuật viên (AGENT) để phân công tiếp nhận và xử lý phiếu.
                      </span>
                    )}
                  </>
                ) : (
                  <div className="mt-1">
                    <div className="font-semibold text-slate-800 text-xs">
                      {ticket.assignedTo || ticket.assignee || 'Chưa phân công (Chờ Quản lý điều phối)'}
                    </div>
                    {isAdmin && !isTicketClosedOrDone && (
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        Chỉ duy nhất Quản lý (MANAGER) có quyền phân công Kỹ thuật viên.
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-500 block">Phòng ban phụ trách:</span>
                <span className="font-semibold text-slate-800 block mt-0.5">
                  {ticket.department || 'IT Operations & Mạng'}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-500 block">Người yêu cầu:</span>
                <span className="font-semibold text-slate-800 block mt-0.5">{ticket.creator}</span>
                {ticket.creatorEmail && (
                  <span className="text-[11px] text-slate-400 block">Email: {ticket.creatorEmail}</span>
                )}
                {ticket.location && (
                  <span className="text-[11px] text-slate-400 block">Vị trí: {ticket.location}</span>
                )}
                {ticket.phone && (
                  <span className="text-[11px] text-slate-400 block">SĐT: {ticket.phone}</span>
                )}
                <span className="text-[11px] text-slate-400 block mt-1">
                  Khởi tạo: {formatDate(ticket.createdAt)}
                </span>
              </div>
            </div>
          </Card>

          {/* SLA Tracking Countdown */}
          <Card title="Cam Kết Dịch Vụ (SLA Matrix)">
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="flex items-center justify-between text-emerald-800 font-semibold mb-1">
                  <span>Phản hồi lần đầu (MTTA):</span>
                  <span>ĐẠT CHỈ TIÊU</span>
                </div>
                <p className="text-[11px] text-emerald-700">Tiếp nhận xử lý đúng quy định cam kết dịch vụ</p>
              </div>

              <div
                className={`p-3 rounded-lg border ${
                  ticket.isBreached
                    ? 'bg-rose-50 border-rose-200'
                    : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div className="flex items-center justify-between font-semibold mb-1">
                  <span
                    className={
                      ticket.isBreached
                        ? 'text-rose-800'
                        : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                        ? 'text-emerald-800'
                        : 'text-amber-800'
                    }
                  >
                    Thời hạn xử lý (MTTR):
                  </span>
                  <span
                    className={`font-bold ${
                      ticket.isBreached
                        ? 'text-rose-600'
                        : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {ticket.slaResolution || ticket.slaRemaining || 'Đạt SLA'}
                  </span>
                </div>
                <p
                  className={`text-[11px] ${
                    ticket.isBreached
                      ? 'text-rose-600'
                      : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {ticket.slaNotice || 'Cam kết SLA hệ thống vận hành'}
                </p>
              </div>
            </div>
          </Card>

          {/* Timeline History */}
          <Card title="Nhật Ký Kiểm Toán (Audit)">
            <div className="space-y-3 text-[11px] text-slate-600">
              {visibleHistory.length > 0 ? (
                visibleHistory.map((h, idx) => (
                  <div key={h.id || idx} className="flex items-start space-x-2">
                    <div
                      className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${
                        h.type === 'status'
                          ? 'bg-amber-500'
                          : h.type === 'assign'
                          ? 'bg-primary-500'
                          : h.type === 'comment'
                          ? 'bg-sky-500'
                          : 'bg-slate-400'
                      }`}
                    />
                    <div>
                      <span className="font-semibold text-slate-800">{h.time || h.date}</span> -{' '}
                      {h.content}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-slate-400 italic">Chưa có nhật ký ghi nhận</div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Lightbox Modal for Image Preview */}
      {previewModal && (
        <div
          onClick={() => setPreviewModal(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-700 flex flex-col"
          >
            <div className="flex items-center justify-between p-3.5 bg-slate-950 text-white border-b border-slate-800">
              <span className="text-xs font-semibold truncate max-w-md">{previewModal.name}</span>
              <div className="flex items-center space-x-2">
                <a
                  href={previewModal.url}
                  download={previewModal.name}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  title="Tải ảnh về máy"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewModal(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors"
                  title="Đóng xem trước"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-2 flex items-center justify-center overflow-auto max-h-[calc(90vh-60px)]">
              <img
                src={previewModal.url}
                alt={previewModal.name}
                className="max-w-full max-h-[80vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Resolution Details Modal (ITSM Step 6) */}
      {showResolveModal && (
        <div
          onClick={() => setShowResolveModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Ghi Nhận Kết Quả Xử Lý Phiếu</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResolveModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitResolution} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  1. Nguyên Nhân Gốc Của Sự Cố <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={resolveForm.reason}
                  onChange={(e) => setResolveForm({ ...resolveForm, reason: e.target.value })}
                  placeholder="Ví dụ: Dây nhảy mạng bị lỏng đầu RJ45, Switch bị tràn loopback..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  2. Giải Pháp Khắc Phục Đã Áp Dụng <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={resolveForm.solution}
                  onChange={(e) => setResolveForm({ ...resolveForm, solution: e.target.value })}
                  placeholder="Ví dụ: Đã bấm lại đầu cáp mạng Cat6, cấu hình STP chống loop trên cổng Switch số 14..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowResolveModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy bỏ
                </button>
                <Button type="submit" variant="primary" size="sm">
                  <CheckCircle className="w-4 h-4 mr-1.5" />
                  Xác nhận hoàn thành xử lý
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Đánh giá CSAT & Đóng phiếu (FR04 / UC04) */}
      {showRatingModal && (
        <div
          onClick={() => setShowRatingModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Đánh Giá & Đóng Phiếu Hỗ Trợ</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                Bạn xác nhận sự cố <strong className="text-slate-900">"{ticket.title}"</strong> đã được kỹ thuật viên xử lý thỏa đáng.
              </div>

              {/* Star Rating Selector matching Figure 3.3.3 */}
              <div className="space-y-2 text-center py-2">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Mức độ hài lòng của bạn (1 - 5 sao):
                </span>
                <div className="flex items-center justify-center space-x-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingScore(star)}
                      className="p-1.5 transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                    >
                      <Star
                        className={`w-8 h-8 ${
                          star <= ratingScore
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <span className="text-xs font-semibold text-amber-700 block italic">
                  {ratingScore === 5 && 'Rất hài lòng - Xử lý xuất sắc!'}
                  {ratingScore === 4 && 'Hài lòng - Dịch vụ tốt'}
                  {ratingScore === 3 && 'Bình thường - Chấp nhận được'}
                  {ratingScore === 2 && 'Chưa hài lòng - Còn chậm'}
                  {ratingScore === 1 && 'Rất không hài lòng'}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nhận xét đóng góp ý kiến (Tùy chọn):
                </label>
                <textarea
                  rows={3}
                  value={ratingFeedback}
                  onChange={(e) => setRatingFeedback(e.target.value)}
                  placeholder="Ý kiến khen ngợi hoặc phản ánh để nâng cao chất lượng hỗ trợ..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowRatingModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    rateTicket(ticket.id, ratingScore, ratingFeedback);
                    setShowRatingModal(false);
                  }}
                >
                  <CheckCircle className="w-4 h-4 mr-1.5" />
                  Xác nhận & Đóng phiếu
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Mở lại phiếu (FR04 / UC04) */}
      {showReopenModal && (
        <div
          onClick={() => setShowReopenModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Yêu Cầu Mở Lại Phiếu Hỗ Trợ</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReopenModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Nếu sự cố vẫn chưa được xử lý dứt điểm hoặc phát sinh lại, bạn có thể yêu cầu kỹ thuật viên tiếp tục hỗ trợ.
              </p>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="font-bold flex items-center space-x-1.5 text-amber-800">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>Quy định mở lại phiếu (ITSM Step 7):</span>
                </div>
                <p>
                  Mỗi phiếu được mở lại tối đa <strong>2 lần</strong> tiêu chuẩn. Lần mở lại hiện tại:{' '}
                  <strong>{(ticket.reopenCount || 0) + 1}/2</strong>.
                </p>
                {(ticket.reopenCount || 0) >= 2 && (
                  <p className="text-rose-700 font-bold pt-1">
                    Lưu ý: Mở lại lần thứ 3 sẽ tự động nâng mức Khẩn cấp (P1) và chuyển cảnh báo thẳng lên Quản lý bộ phận!
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Lý do chưa khắc phục <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  required
                  rows={3}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Mô tả cụ thể hiện trạng lỗi hiện tại..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowReopenModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={!reopenReason.trim()}
                  onClick={() => {
                    if (!reopenReason.trim()) return;
                    reopenTicket(ticket.id, reopenReason.trim());
                    setShowReopenModal(false);
                  }}
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  Mở lại phiếu ngay
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hủy phiếu yêu cầu (FR03 / UC03) */}
      {showCancelModal && (
        <div
          onClick={() => setShowCancelModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <X className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Xác Nhận Hủy Phiếu Yêu Cầu</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Bạn chỉ có thể hủy phiếu khi kỹ thuật viên chưa bắt đầu xử lý. Phiếu đã hủy sẽ không được kỹ thuật viên tiếp nhận nữa.
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Lý do hủy:</label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ví dụ: Đã tự khắc phục được, không cần hỗ trợ nữa..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Không hủy
                </button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    cancelTicket(ticket.id, cancelReason);
                    setShowCancelModal(false);
                  }}
                >
                  <X className="w-4 h-4 mr-1.5" />
                  Xác nhận hủy phiếu
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lưu Giải Pháp Vào Cơ Sở Tri Thức (Promote Resolution to KB) */}
      {showPromoteKbModal && (
        <div
          onClick={() => setShowPromoteKbModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-primary-50 text-primary-600">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    Lưu Giải Pháp Vào Cơ Sở Tri Thức (Knowledge Base)
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Trích xuất tự động từ phiếu hỗ trợ {ticket.id}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPromoteKbModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPromoteKb} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tiêu Đề Bài Viết Tri Thức <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={kbForm.title}
                  onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Chuyên Mục Tri Thức
                </label>
                <select
                  value={kbForm.category}
                  onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                >
                  {kbCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tóm Tắt Ngắn Gọn
                </label>
                <input
                  type="text"
                  value={kbForm.summary}
                  onChange={(e) => setKbForm({ ...kbForm, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nội Dung Giải Pháp Chuẩn Hóa (Markdown) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={8}
                  required
                  value={kbForm.content}
                  onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPromoteKbModal(false)}
                >
                  Hủy bỏ
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  <BookOpen className="w-4 h-4 mr-1.5" />
                  Xuất Bản Vào Cơ Sở Tri Thức
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
