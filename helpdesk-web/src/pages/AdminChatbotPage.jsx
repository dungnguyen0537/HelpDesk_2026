import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Power,
  Database,
  BookOpen,
  Globe,
  Cpu,
  ShieldCheck,
  Users,
  Settings,
  MessageSquare,
  RotateCcw,
  Save,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  EyeOff,
  Link2,
  Clock,
  X,
  Search,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import {
  useChatbotConfigStore,
  DEFAULT_CHATBOT_CONFIG,
} from '../store/chatbotConfigStore';

function ToggleSwitch({ checked, onChange, disabled = false, labelId }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-labelledby={labelId}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary-500/30 ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${checked ? 'bg-emerald-600' : 'bg-slate-300'}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function SettingSwitchRow({
  id,
  icon: Icon,
  title,
  description,
  checked,
  onToggle,
  disabled = false,
  badgeText,
  badgeTone = 'slate',
}) {
  const badgeClasses =
    badgeTone === 'emerald'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : badgeTone === 'amber'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : badgeTone === 'blue'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  return (
    <div className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-start space-x-3 min-w-0">
        {Icon && (
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 border ${
              checked
                ? 'bg-primary-50 border-primary-100 text-primary-600'
                : 'bg-slate-100 border-slate-200 text-slate-400'
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span id={id} className="text-xs font-bold text-slate-900">
              {title}
            </span>
            {badgeText && (
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClasses}`}
              >
                {badgeText}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="flex items-center space-x-2 flex-shrink-0 pt-0.5">
        <span
          className={`text-[11px] font-bold hidden sm:inline ${
            checked ? 'text-emerald-600' : 'text-slate-400'
          }`}
        >
          {checked ? 'Đang bật' : 'Đang tắt'}
        </span>
        <ToggleSwitch checked={checked} onChange={onToggle} disabled={disabled} labelId={id} />
      </div>
    </div>
  );
}

const ROLE_BADGE_STYLES = {
  ADMIN: 'bg-rose-50 text-rose-700 border-rose-200',
  MANAGER: 'bg-amber-50 text-amber-700 border-amber-200',
  AGENT: 'bg-blue-50 text-blue-700 border-blue-200',
  CUSTOMER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const ROLE_DISPLAY_NAMES = {
  ADMIN: 'Quản trị viên (ADMIN)',
  MANAGER: 'Quản lý (MANAGER)',
  AGENT: 'Nhân viên phụ trách (AGENT)',
  CUSTOMER: 'Người dùng (CUSTOMER)',
};

export default function AdminChatbotPage() {
  const {
    config,
    isSavingConfig,
    adminStats,
    isLoadingSessions,
    fetchConfig,
    saveConfig,
    resetConfig,
    fetchAdminSessions,
    deleteAdminSession,
    clearAllAdminSessions,
  } = useChatbotConfigStore();

  const [activeTab, setActiveTab] = useState('settings');
  const [draft, setDraft] = useState(() => ({ ...DEFAULT_CHATBOT_CONFIG, ...config }));
  const [hasUnsavedFormEdits, setHasUnsavedFormEdits] = useState(false);

  // Audit session tab states
  const [sessionSearch, setSessionSearch] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [confirmResetModal, setConfirmResetModal] = useState(false);
  const [confirmClearLogsModal, setConfirmClearLogsModal] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  useEffect(() => {
    fetchConfig();
    fetchAdminSessions();
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [fetchConfig, fetchAdminSessions]);

  // Sync draft with store config whenever external/backend updates arrive and user doesn't have unsaved text edits
  useEffect(() => {
    if (!hasUnsavedFormEdits && config) {
      setDraft({ ...DEFAULT_CHATBOT_CONFIG, ...config });
    }
  }, [config, hasUnsavedFormEdits]);

  // Auto-select first session in audit viewer
  useEffect(() => {
    const list = adminStats?.recentSessions || [];
    if (list.length > 0) {
      const stillExists = list.some((s) => s.id === selectedSessionId);
      if (!stillExists) {
        setSelectedSessionId(list[0].id);
      }
    } else {
      setSelectedSessionId(null);
    }
  }, [adminStats?.recentSessions, selectedSessionId]);

  // Instant toggle handler: updates draft AND immediately saves to PostgreSQL so every switch works in 0ms
  const handleInstantToggle = async (fieldKey, nextValue, labelForToast) => {
    const updatedDraft = {
      ...draft,
      [fieldKey]: nextValue,
    };
    setDraft(updatedDraft);

    const res = await saveConfig(updatedDraft);
    if (res.success) {
      setHasUnsavedFormEdits(false);
      showToast(
        `${nextValue ? 'Đã bật' : 'Đã tắt'}: ${labelForToast}. Áp dụng trực tiếp trên toàn hệ thống.`
      );
    } else {
      showToast(res.message || 'Không thể lưu thay đổi cấu hình.', 'error');
    }
  };

  const handleFieldChange = (fieldKey, value) => {
    setDraft((prev) => ({
      ...prev,
      [fieldKey]: value,
    }));
    setHasUnsavedFormEdits(true);
  };

  const handleSaveAllSettings = async (e) => {
    if (e) e.preventDefault();
    const res = await saveConfig(draft);
    if (res.success) {
      setDraft({ ...DEFAULT_CHATBOT_CONFIG, ...res.config });
      setHasUnsavedFormEdits(false);
      showToast('Đã lưu toàn bộ cấu hình Trợ lý ảo Chatbot AI vào Cơ sở dữ liệu.');
    } else {
      showToast(res.message || 'Lưu cấu hình thất bại.', 'error');
    }
  };

  const handleConfirmResetDefaults = async () => {
    setConfirmResetModal(false);
    const res = await resetConfig();
    if (res.success) {
      setDraft({ ...DEFAULT_CHATBOT_CONFIG, ...res.config });
      setHasUnsavedFormEdits(false);
      showToast('Đã khôi phục toàn bộ cấu hình Chatbot AI về mặc định chuẩn.');
    } else {
      showToast(res.message || 'Khôi phục mặc định thất bại.', 'error');
    }
  };

  const handleDeleteSingleSession = async (sessionId) => {
    const res = await deleteAdminSession(sessionId);
    if (res.success) {
      showToast(`Đã xóa phiên hội thoại #${sessionId} khỏi nhật ký.`);
    } else {
      showToast(res.message || 'Không thể xóa phiên hội thoại.', 'error');
    }
  };

  const handleConfirmClearAllLogs = async () => {
    setConfirmClearLogsModal(false);
    const res = await clearAllAdminSessions();
    if (res.success) {
      showToast('Đã xóa toàn bộ nhật ký phiên hỏi đáp Chatbot AI.');
    } else {
      showToast(res.message || 'Không thể xóa nhật ký.', 'error');
    }
  };

  // Computed KPI summaries
  const activeDataSourceCount = [
    draft.allowReadDatabase,
    draft.allowReadSlaCatalog,
    draft.allowReadKnowledgeBase,
    draft.allowExternalSearch,
  ].filter(Boolean).length;

  const activeRolesCount = [
    draft.allowAdminRole,
    draft.allowManagerRole,
    draft.allowAgentRole,
    draft.allowCustomerRole,
  ].filter(Boolean).length;

  const filteredSessions = (adminStats?.recentSessions || []).filter((s) => {
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.fullName || '').toLowerCase().includes(q) ||
      (s.username || '').toLowerCase().includes(q) ||
      (s.userRole || '').toLowerCase().includes(q) ||
      (s.lastPreview || '').toLowerCase().includes(q) ||
      (s.messages || []).some((m) => (m.content || '').toLowerCase().includes(q))
    );
  });

  const selectedSession =
    filteredSessions.find((s) => s.id === selectedSessionId) || filteredSessions[0] || null;

  const formatDateTime = (iso) => {
    if (!iso) return 'Chưa ghi nhận';
    try {
      return new Date(iso).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return String(iso);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Quản Lý & Cấu Hình Trợ Lý Ảo Chatbot AI
            </h1>
            <span
              className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                draft.enabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  draft.enabled ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span>{draft.enabled ? 'Chatbot đang hoạt động' : 'Chatbot đang tạm tắt'}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Kiểm soát trạng thái bật/tắt Bot, phân quyền đọc Cơ sở dữ liệu, Cơ sở tri thức RAG, tra cứu kỹ thuật, phân quyền theo vai trò và giám sát hội thoại
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/knowledge-base"
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-primary-600" />
            <span>Quản Lý Bài Viết Tri Thức</span>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="md"
            icon={RotateCcw}
            disabled={isSavingConfig}
            onClick={() => setConfirmResetModal(true)}
          >
            Khôi Phục Mặc Định
          </Button>

          <Button
            type="button"
            variant="primary"
            size="md"
            icon={Save}
            disabled={isSavingConfig}
            onClick={handleSaveAllSettings}
          >
            {isSavingConfig
              ? 'Đang Lưu...'
              : hasUnsavedFormEdits
              ? 'Lưu Thay Đổi Cấu Hình *'
              : 'Lưu Cấu Hình'}
          </Button>
        </div>
      </div>

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 shadow-sm transition-all ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-lg hover:bg-black/5 text-current transition-colors cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Trạng Thái Tổng Thể</span>
            <Power className={`w-4 h-4 ${draft.enabled ? 'text-emerald-600' : 'text-rose-500'}`} />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {draft.enabled ? 'Đang Bật' : 'Tạm Tắt'}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {draft.enabled
              ? `Mô hình: ${
                  draft.preferredModel === 'LOCAL_RAG_ONLY'
                    ? 'Nội bộ Local RAG'
                    : draft.preferredModel
                }`
              : draft.hiddenWhenDisabled
              ? 'Đang ẩn hoàn toàn nút nổi'
              : 'Đang hiện thông báo bảo trì'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Quyền Nguồn Dữ Liệu & RAG</span>
            <Database className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{activeDataSourceCount} / 4 Nguồn</div>
          <div className="text-[11px] text-slate-500 truncate">
            DB: {draft.allowReadDatabase ? 'Bật' : 'Tắt'} | KB:{' '}
            {draft.allowReadKnowledgeBase ? 'Bật' : 'Tắt'} | Web:{' '}
            {draft.allowExternalSearch ? 'Bật' : 'Tắt'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Phân Quyền Vai Trò Dùng Bot</span>
            <ShieldCheck className="w-4 h-4 text-primary-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{activeRolesCount} / 4 Vai Trò</div>
          <div className="text-[11px] text-slate-500 truncate">
            Chế độ chỉ đọc DB nghiêm ngặt theo RBAC
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Nhật Ký Hội Thoại Đã Lưu</span>
            <MessageSquare className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {adminStats.totalSessions} phiên
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {adminStats.totalMessages} tin nhắn | {adminStats.totalPublishedArticles} tài liệu KB
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center space-x-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center space-x-2 cursor-pointer ${
            activeTab === 'settings'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Cấu Hình Công Tắc & Quyền Hạn</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('sessions');
            fetchAdminSessions();
          }}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center space-x-2 cursor-pointer ${
            activeTab === 'sessions'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Nhật Ký Hội Thoại ({adminStats.totalSessions})</span>
        </button>
      </div>

      {activeTab === 'settings' ? (
        <form onSubmit={handleSaveAllSettings} className="space-y-6">
          {/* Row 1: Master Control + Per-Role Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Card 1: Master Lifecycle & Visibility */}
            <Card>
              <div className="border-b border-slate-100 pb-3 mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                    <Power className="w-4 h-4 text-primary-600" />
                    <span>1. Công Tắc Vận Hành Tổng (Master Control)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Điều khiển trạng thái hoạt động và cách hiển thị biểu tượng Chatbot trên toàn hệ thống
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                <SettingSwitchRow
                  id="sw-master-enabled"
                  icon={Bot}
                  title="Bật Trợ lý ảo Chatbot AI toàn hệ thống"
                  description="Khi tắt công tắc này, Chatbot AI sẽ ngưng trả lời trên cả Cổng người dùng (/portal) lẫn Bảng điều hành nội bộ."
                  checked={draft.enabled}
                  badgeText={draft.enabled ? 'Trực tuyến' : 'Đã ngắt'}
                  badgeTone={draft.enabled ? 'emerald' : 'amber'}
                  onToggle={(val) =>
                    handleInstantToggle('enabled', val, 'Trợ lý ảo Chatbot AI toàn hệ thống')
                  }
                />

                <SettingSwitchRow
                  id="sw-hidden-when-disabled"
                  icon={EyeOff}
                  title="Ẩn hoàn toàn nút Chatbot nổi khi tắt hoặc không có quyền"
                  description="Bật: Ẩn hẳn biểu tượng Chatbot khỏi góc phải màn hình khi Bot tắt. Tắt: Vẫn hiện nút và hiển thị thông báo bảo trì tùy chỉnh."
                  checked={draft.hiddenWhenDisabled}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'hiddenWhenDisabled',
                      val,
                      'Chế độ ẩn hoàn toàn biểu tượng Chatbot khi tạm tắt'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-save-history"
                  icon={Clock}
                  title="Lưu nhật ký hội thoại vào Cơ sở dữ liệu PostgreSQL"
                  description="Tự động ghi lại các lượt hỏi đáp (USER / BOT) vào bảng chatbot_sessions & chatbot_messages để phục vụ kiểm toán chất lượng hỗ trợ."
                  checked={draft.saveChatHistory}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'saveChatHistory',
                      val,
                      'Ghi lưu lịch sử hội thoại vào PostgreSQL'
                    )
                  }
                />
              </div>
            </Card>

            {/* Card 2: Per-Role Chatbot Access Matrix */}
            <Card>
              <div className="border-b border-slate-100 pb-3 mb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <Users className="w-4 h-4 text-primary-600" />
                  <span>2. Phân Quyền Sử Dụng Chatbot Theo Vai Trò</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Cho phép bật hoặc khóa quyền sử dụng Chatbot độc lập cho từng nhóm vai trò đăng nhập
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                <SettingSwitchRow
                  id="sw-role-customer"
                  icon={Users}
                  title="Người dùng / Cán bộ nhân viên (CUSTOMER)"
                  description="Sử dụng trên Cổng tự phục vụ (/portal). Chỉ được hỏi tài liệu hướng dẫn và tra cứu phiếu do chính mình tạo."
                  checked={draft.allowCustomerRole}
                  badgeText="CUSTOMER"
                  badgeTone="emerald"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowCustomerRole',
                      val,
                      'Quyền dùng Chatbot cho Người dùng (CUSTOMER)'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-role-agent"
                  icon={Users}
                  title="Nhân viên phụ trách / Kỹ thuật viên (AGENT)"
                  description="Tra cứu cẩm nang xử lý kỹ thuật và chỉ tra cứu được các phiếu được phân công trực tiếp cho mình."
                  checked={draft.allowAgentRole}
                  badgeText="AGENT"
                  badgeTone="blue"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowAgentRole',
                      val,
                      'Quyền dùng Chatbot cho Nhân viên phụ trách (AGENT)'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-role-manager"
                  icon={Users}
                  title="Quản lý / Trưởng bộ phận (MANAGER)"
                  description="Hỗ trợ tra cứu hàng đợi điều phối phiếu, tình trạng vi phạm SLA và quy trình quản lý."
                  checked={draft.allowManagerRole}
                  badgeText="MANAGER"
                  badgeTone="amber"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowManagerRole',
                      val,
                      'Quyền dùng Chatbot cho Quản lý (MANAGER)'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-role-admin"
                  icon={ShieldCheck}
                  title="Quản trị viên Hệ thống (ADMIN)"
                  description="Sử dụng Chatbot để kiểm thử, đối soát dữ liệu toàn hệ thống và nghiệm thu cấu hình."
                  checked={draft.allowAdminRole}
                  badgeText="ADMIN"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowAdminRole',
                      val,
                      'Quyền dùng Chatbot cho Quản trị viên (ADMIN)'
                    )
                  }
                />
              </div>
            </Card>
          </div>

          {/* Row 2: Data Source & RAG Permissions + Reasoning & Widget UI */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Card 3: Data Access & Knowledge Sources */}
            <Card>
              <div className="border-b border-slate-100 pb-3 mb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <Database className="w-4 h-4 text-primary-600" />
                  <span>3. Quyền Đọc Cơ Sở Dữ Liệu & Nguồn Tri Thức (RAG)</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Kiểm soát chính xác những nguồn dữ liệu nào Chatbot được phép đọc (luôn khóa ở chế độ CHỈ ĐỌC)
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                <SettingSwitchRow
                  id="sw-read-db"
                  icon={Database}
                  title="Quyền đọc Cơ sở dữ liệu Phiếu hỗ trợ (Tickets DB)"
                  description="Cho phép Chatbot đọc thông tin mã phiếu (TIK-...), trạng thái xử lý, người phụ trách và phản hồi công khai theo đúng phạm vi phân quyền RBAC của người hỏi. Khi tắt, Bot không đọc bảng tickets."
                  checked={draft.allowReadDatabase}
                  badgeText="Chỉ đọc + RBAC"
                  badgeTone="blue"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowReadDatabase',
                      val,
                      'Quyền đọc Cơ sở dữ liệu Phiếu hỗ trợ'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-read-sla-catalog"
                  icon={ShieldCheck}
                  title="Quyền đọc Danh mục Phòng ban, Sự cố & Chính sách SLA"
                  description="Cho phép Chatbot đọc bảng cấu hình Phòng ban, Danh mục sự cố và định mức thời gian cam kết phản hồi / xử lý SLA hiện hành."
                  checked={draft.allowReadSlaCatalog}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowReadSlaCatalog',
                      val,
                      'Quyền đọc cấu hình Phòng ban, Danh mục & SLA'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-read-kb"
                  icon={BookOpen}
                  title="Quyền đọc Cơ sở tri thức nội bộ (Knowledge Base)"
                  description="Cho phép Chatbot tìm kiếm và trích dẫn các bài viết hướng dẫn kỹ thuật đã xuất bản trong kho Cơ sở tri thức nội bộ."
                  checked={draft.allowReadKnowledgeBase}
                  badgeText="Internal RAG"
                  badgeTone="emerald"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowReadKnowledgeBase',
                      val,
                      'Quyền đọc Cơ sở tri thức nội bộ'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-external-search"
                  icon={Globe}
                  title="Tự động tra cứu tài liệu kỹ thuật bên ngoài khi KB chưa có sẵn"
                  description="Khi sự cố người dùng hỏi chưa có bài viết trong Cơ sở tri thức nội bộ, cho phép Backend tra cứu tài liệu từ Microsoft Learn, SuperUser và Wikipedia kỹ thuật để AI tổng hợp câu trả lời."
                  checked={draft.allowExternalSearch}
                  badgeText="External Docs"
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowExternalSearch',
                      val,
                      'Quyền tra cứu tài liệu kỹ thuật bên ngoài'
                    )
                  }
                />
              </div>
            </Card>

            {/* Card 4: AI Reasoning, Verification & Widget UI Toggles */}
            <Card>
              <div className="border-b border-slate-100 pb-3 mb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <Cpu className="w-4 h-4 text-primary-600" />
                  <span>4. Chế Độ Suy Luận, Kiểm Chứng & Giao Diện Chat</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tùy chỉnh cơ chế suy luận chẩn đoán kỹ thuật và các thành phần tiện ích trên khung chat
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                <SettingSwitchRow
                  id="sw-deep-reasoning"
                  icon={Cpu}
                  title="Chế độ suy luận chẩn đoán chuyên sâu (Deep Reasoning)"
                  description="Kích hoạt ngân sách suy luận nội tâm (Thinking Budget) cho các sự cố phức tạp ngoài Cơ sở tri thức để phân tích nguyên nhân gốc rễ chính xác hơn. Tắt nếu muốn ưu tiên tốc độ phản hồi tức thì."
                  checked={draft.allowDeepReasoning}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowDeepReasoning',
                      val,
                      'Chế độ suy luận chẩn đoán chuyên sâu'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-problem-verification"
                  icon={ShieldCheck}
                  title="Bắt buộc xác minh rõ triệu chứng & mã lỗi khi mô tả mơ hồ"
                  description="Khi người dùng nêu vấn đề ngoài KB mà thiếu tên phần mềm/thiết bị hoặc mã lỗi cụ thể, bắt buộc Bot đặt câu hỏi xác minh rõ trước khi đưa thao tác can thiệp sâu."
                  checked={draft.requireProblemVerification}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'requireProblemVerification',
                      val,
                      'Chế độ bắt buộc xác minh rõ vấn đề'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-quick-suggestions"
                  icon={MessageSquare}
                  title="Hiển thị thanh câu hỏi gợi ý nhanh (Quick Prompts)"
                  description="Cho phép hiển thị các nút câu hỏi mẫu theo vai trò và các nguồn dữ liệu đang mở ở phía dưới khung hội thoại."
                  checked={draft.showQuickSuggestions}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'showQuickSuggestions',
                      val,
                      'Thanh câu hỏi gợi ý nhanh'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-create-ticket-shortcut"
                  icon={Bot}
                  title='Hiển thị thanh lối tắt chuyển nhanh "Tạo Phiếu Yêu Cầu"'
                  description="Hiển thị nút chuyển thẳng tới biểu mẫu gửi phiếu hỗ trợ ngay bên dưới cửa sổ Chatbot khi người dùng cần kỹ thuật viên xử lý trực tiếp."
                  checked={draft.showCreateTicketShortcut}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'showCreateTicketShortcut',
                      val,
                      'Thanh lối tắt Tạo Phiếu Yêu Cầu'
                    )
                  }
                />

                <SettingSwitchRow
                  id="sw-markdown-links"
                  icon={Link2}
                  title="Cho phép chèn liên kết điều hướng trực tiếp trong câu trả lời"
                  description="Cho phép Chatbot đính kèm link bấm mở thẳng trang chi tiết phiếu hoặc bài viết Cơ sở tri thức ngay trong tin nhắn."
                  checked={draft.allowMarkdownLinks}
                  onToggle={(val) =>
                    handleInstantToggle(
                      'allowMarkdownLinks',
                      val,
                      'Liên kết điều hướng nhanh trong tin nhắn'
                    )
                  }
                />
              </div>
            </Card>
          </div>

          {/* Row 3: Model Parameters, Greeting, Maintenance & Custom System Prompt */}
          <Card>
            <div className="border-b border-slate-100 pb-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <Settings className="w-4 h-4 text-primary-600" />
                  <span>5. Cấu Hình Mô Hình AI, Tham Số Phản Hồi & Chỉ Thị Hệ Thống</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tùy chỉnh mô hình xử lý ngôn ngữ, giới hạn token, tên hiển thị, lời chào mở đầu và chỉ thị quản trị bổ sung
                </p>
              </div>
              {hasUnsavedFormEdits && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-bold">
                  Có thay đổi văn bản/tham số chưa lưu — bấm &quot;Lưu Thay Đổi Cấu Hình&quot;
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mô Hình AI Ưu Tiên Vận Hành
                </label>
                <select
                  value={draft.preferredModel}
                  onChange={(e) => handleFieldChange('preferredModel', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                >
                  <option value="gemini-3.5-flash-lite">
                    Gemini 3.5 Flash Lite — Tốc độ cao (Khuyên dùng)
                  </option>
                  <option value="gemini-3.1-flash-lite">
                    Gemini 3.1 Flash Lite — Ổn định & Cân bằng
                  </option>
                  <option value="gemini-3.7-flash">
                    Gemini 3.7 Flash — Suy luận kỹ thuật nâng cao
                  </option>
                  <option value="LOCAL_RAG_ONLY">
                    Chế độ Nội bộ (Local RAG) — Không gọi API bên ngoài
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Phong Cách Trình Bày Phản Hồi
                </label>
                <select
                  value={draft.responseStyle}
                  onChange={(e) => handleFieldChange('responseStyle', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                >
                  <option value="CONCISE">Ngắn gọn, súc tích, đúng trọng tâm câu hỏi</option>
                  <option value="DETAILED">Chi tiết từng bước và giải thích đầy đủ</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Trạng Thái Mặc Định Thanh Gợi Ý Nhanh
                </label>
                <select
                  value={draft.defaultSuggestionsMode}
                  disabled={!draft.showQuickSuggestions}
                  onChange={(e) => handleFieldChange('defaultSuggestionsMode', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                >
                  <option value="collapsed">Thu gọn gọn gàng (Mở khi bấm)</option>
                  <option value="expanded">Mở sẵn danh sách câu hỏi gợi ý</option>
                  <option value="hidden">Ẩn mặc định (Có nút Hiện gợi ý)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Độ Linh Hoạt Ngôn Ngữ (Temperature: {Number(draft.temperature).toFixed(2)})
                </label>
                <input
                  type="range"
                  min="0"
                  max="0.8"
                  step="0.05"
                  value={draft.temperature}
                  onChange={(e) => handleFieldChange('temperature', parseFloat(e.target.value))}
                  className="w-full accent-primary-600 cursor-pointer mt-2"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>0.00 (Chính xác tuyệt đối)</span>
                  <span>0.80 (Diễn đạt linh hoạt)</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Giới Hạn Độ Dài Câu Trả Lời (Max Tokens)
                </label>
                <input
                  type="number"
                  min="256"
                  max="4096"
                  step="64"
                  value={draft.maxOutputTokens}
                  onChange={(e) => handleFieldChange('maxOutputTokens', Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Hợp lệ từ 256 đến 4096 tokens (Khuyên dùng: 1000 – 2048)
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tên Hiển Thị Của Chatbot
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.botName}
                  onChange={(e) => handleFieldChange('botName', e.target.value)}
                  placeholder="VD: Trợ Lý Kỹ Thuật AI HelpDesk"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dòng Mô Tả Phụ Dưới Tiêu Đề Khung Chat
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={draft.botSubtitle}
                  onChange={(e) => handleFieldChange('botSubtitle', e.target.value)}
                  placeholder="VD: Tra cứu tri thức, xác minh & suy luận kỹ thuật theo phân quyền"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mẫu Lời Chào Mở Đầu Hội Thoại
                  </label>
                  <textarea
                    rows={3}
                    value={draft.welcomeMessage}
                    onChange={(e) => handleFieldChange('welcomeMessage', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Hỗ trợ biến tự động: <code>{'{fullName}'}</code> (họ tên người đang đăng nhập) và{' '}
                    <code>{'{botName}'}</code> (tên Chatbot).
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Thông Báo Hiển Thị Khi Tạm Tắt / Bảo Trì Chatbot
                  </label>
                  <textarea
                    rows={3}
                    value={draft.maintenanceMessage}
                    onChange={(e) => handleFieldChange('maintenanceMessage', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Hiển thị cho người dùng khi Bot đang tạm tắt mà không bật chế độ ẩn hoàn toàn nút nổi.
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Chỉ Thị Nghiệp Vụ Bổ Sung Của Quản Trị Viên (Custom System Instructions)
                </label>
                <textarea
                  rows={3}
                  value={draft.customSystemInstructions}
                  onChange={(e) => handleFieldChange('customSystemInstructions', e.target.value)}
                  placeholder="VD: Luôn nhắc số tổng đài nội bộ 8888 khi gặp sự cố mất mạng diện rộng; không hướng dẫn người dùng tự chỉnh sửa Registry Windows..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Quy tắc này được nhúng trực tiếp vào System Prompt của AI (vẫn đảm bảo tuân thủ ranh giới chỉ đọc DB và phân quyền RBAC).
                </span>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-[11px] text-slate-400">
                Cập nhật lần cuối bởi:{' '}
                <strong className="text-slate-600">{config.updatedBy || 'system'}</strong>
                {config.updatedAt ? ` lúc ${formatDateTime(config.updatedAt)}` : ''}
              </div>

              <div className="flex items-center space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasUnsavedFormEdits || isSavingConfig}
                  onClick={() => {
                    setDraft({ ...DEFAULT_CHATBOT_CONFIG, ...config });
                    setHasUnsavedFormEdits(false);
                  }}
                >
                  Hoàn Tác Thay Đổi Chưa Lưu
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={Save}
                  disabled={isSavingConfig}
                >
                  {isSavingConfig ? 'Đang Lưu...' : 'Lưu Toàn Bộ Cấu Hình'}
                </Button>
              </div>
            </div>
          </Card>
        </form>
      ) : (
        /* TAB 2: CHATBOT SESSIONS & TRANSCRIPT VIEWER */
        <Card bodyClassName="p-0 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-md w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm theo họ tên, tài khoản, vai trò hoặc nội dung câu hỏi..."
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={RefreshCw}
                disabled={isLoadingSessions}
                onClick={() => fetchAdminSessions()}
              >
                Làm Mới
              </Button>
              {adminStats.totalSessions > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={Trash2}
                  onClick={() => setConfirmClearLogsModal(true)}
                  className="text-rose-600 border-rose-200 hover:bg-rose-50"
                >
                  Xóa Toàn Bộ Nhật Ký
                </Button>
              )}
            </div>
          </div>

          {filteredSessions.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-600">
                Chưa có phiên hội thoại Chatbot nào được ghi nhận
              </p>
              <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                {draft.saveChatHistory
                  ? 'Các lượt hỏi đáp mới của người dùng với Trợ lý ảo AI sẽ tự động xuất hiện tại đây.'
                  : 'Chế độ "Lưu nhật ký hội thoại vào Cơ sở dữ liệu" hiện đang tắt. Hãy bật lại ở tab Cấu hình nếu muốn ghi nhận phiên chat.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
              {/* Left: Session List */}
              <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {filteredSessions.map((sess) => {
                  const isSelected = selectedSession && selectedSession.id === sess.id;
                  return (
                    <div
                      key={sess.id}
                      onClick={() => setSelectedSessionId(sess.id)}
                      className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                        isSelected ? 'bg-primary-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {sess.fullName}
                          </span>
                          <span className="text-[11px] text-slate-400">(@{sess.username})</span>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              ROLE_BADGE_STYLES[sess.userRole] ||
                              'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {sess.userRole}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2">{sess.lastPreview}</p>
                        <div className="text-[10px] text-slate-400 flex items-center space-x-2">
                          <span>Phiên #{sess.id}</span>
                          <span>|</span>
                          <span>{sess.messageCount} tin nhắn</span>
                          <span>|</span>
                          <span>{formatDateTime(sess.lastMessageAt || sess.startedAt)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSingleSession(sess.id);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors flex-shrink-0 cursor-pointer"
                        title="Xóa phiên hội thoại này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Right: Conversation Transcript */}
              <div className="lg:col-span-7 flex flex-col max-h-[540px]">
                {selectedSession ? (
                  <>
                    <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-bold text-slate-900">
                          Chi tiết Phiên #{selectedSession.id} — {selectedSession.fullName} (
                          {ROLE_DISPLAY_NAMES[selectedSession.userRole] || selectedSession.userRole})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Bắt đầu lúc: {formatDateTime(selectedSession.startedAt)}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {selectedSession.messageCount} tin nhắn
                      </span>
                    </div>

                    <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/40">
                      {(selectedSession.messages || []).map((m) => {
                        const isUser = m.senderType === 'USER';
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                          >
                            <span className="text-[10px] font-semibold text-slate-400 mb-1 px-1">
                              {isUser ? `${selectedSession.fullName} (USER)` : 'Chatbot AI (BOT)'} •{' '}
                              {formatDateTime(m.createdAt)}
                            </span>
                            <div
                              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs whitespace-pre-line leading-relaxed ${
                                isUser
                                  ? 'bg-primary-600 text-white rounded-tr-none'
                                  : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-2xs'
                              }`}
                            >
                              {m.content}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Modal: Confirm Reset Default Config */}
      {confirmResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Khôi Phục Cấu Hình Mặc Định Chatbot AI
              </h3>
              <button
                type="button"
                onClick={() => setConfirmResetModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Thao tác này sẽ bật lại toàn bộ các quyền tiêu chuẩn (Đọc DB theo RBAC, Đọc Cơ sở tri thức, Tra cứu tài liệu kỹ thuật, Phân quyền 4 vai trò) và đưa mô hình, lời chào, chỉ thị bổ sung về thiết lập chuẩn ban đầu.
              </p>
              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmResetModal(false)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmResetDefaults}
                >
                  Xác Nhận Khôi Phục
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Clear All Session Logs */}
      {confirmClearLogsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Xóa Toàn Bộ Nhật Ký Hội Thoại Chatbot
              </h3>
              <button
                type="button"
                onClick={() => setConfirmClearLogsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Bạn có chắc chắn muốn xóa toàn bộ <strong>{adminStats.totalSessions}</strong> phiên hội thoại ({adminStats.totalMessages} tin nhắn) đã lưu trong Cơ sở dữ liệu không? Hành động này không ảnh hưởng tới các bài viết Cơ sở tri thức hay Phiếu hỗ trợ.
              </p>
              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmClearLogsModal(false)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmClearAllLogs}
                >
                  Xóa Toàn Bộ
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
