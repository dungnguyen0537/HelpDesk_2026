import React, { useState, useEffect, useRef } from 'react';
import {
  ClockAlert,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  AlertCircle,
  Flame,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { useAdminStore } from '../store/adminStore';
import { useTicketStore } from '../store/ticketStore';

function formatResolutionDuration(resolutionMinutes) {
  const mins = Number(resolutionMinutes) || 0;
  if (mins >= 60) {
    return `${Number((mins / 60).toFixed(1))} giờ`;
  }
  return `${mins} phút`;
}

export default function AdminSlaPoliciesPage() {
  const {
    slaPolicies,
    addSlaPolicy,
    updateSlaPolicy,
    toggleSlaPolicyStatus,
  } = useAdminStore();

  const tickets = useTicketStore((state) => state.tickets);
  const fetchTickets = useTicketStore((state) => state.fetchTickets);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [createError, setCreateError] = useState('');

  // Toast notification state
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
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const [formData, setFormData] = useState({
    name: '',
    priority: 'MEDIUM',
    firstResponseMinutes: 30,
    resolutionHours: 4,
    escalationThreshold: '20% thời hạn còn lại',
    applicableCategory: '',
  });

  const [editingPolicy, setEditingPolicy] = useState(null);
  const [editFormData, setEditFormData] = useState({
    name: '',
    firstResponseMinutes: 30,
    resolutionMinutes: 240,
    escalationThreshold: '',
  });
  const [editError, setEditError] = useState('');

  // Dynamic KPI Summary Metrics computed from slaPolicies & tickets
  const totalTickets = tickets.length;
  const compliantTicketsCount = tickets.filter((t) => !t.isBreached).length;
  const breachedTicketsCount = totalTickets - compliantTicketsCount;
  const overallSlaRate =
    totalTickets > 0 ? ((compliantTicketsCount / totalTickets) * 100).toFixed(1) : '100.0';

  const activePolicies = slaPolicies.filter((p) => p.isActive);
  const policyPool = activePolicies.length > 0 ? activePolicies : slaPolicies;

  const avgFirstResponseMinutes =
    policyPool.length > 0
      ? Number(
          (
            policyPool.reduce((sum, p) => sum + (Number(p.firstResponseMinutes) || 0), 0) /
            policyPool.length
          ).toFixed(1)
        )
      : 0;

  const minFirstResponseMinutes =
    policyPool.length > 0
      ? Math.min(...policyPool.map((p) => Number(p.firstResponseMinutes) || 0))
      : 0;

  const avgResolutionMinutes =
    policyPool.length > 0
      ? policyPool.reduce((sum, p) => sum + (Number(p.resolutionMinutes) || 0), 0) /
        policyPool.length
      : 0;

  const avgResolutionDisplay = formatResolutionDuration(Math.round(avgResolutionMinutes));

  const activePrioritySet = new Set(activePolicies.map((p) => p.priority));
  const coveredTicketsCount = tickets.filter((t) => activePrioritySet.has(t.priority)).length;
  const coveragePct =
    totalTickets > 0
      ? Math.round((coveredTicketsCount / totalTickets) * 100)
      : activePolicies.length > 0
      ? 100
      : 0;

  const getPolicyLiveCompliance = (policy) => {
    const matching = tickets.filter((t) => t.priority === policy.priority);
    if (matching.length === 0) {
      return {
        rateText: policy.actualCompliance || '100%',
        numericRate: parseFloat(policy.actualCompliance) || 100,
        detailText: null,
      };
    }
    const onTime = matching.filter((t) => !t.isBreached).length;
    const rate = Number(((onTime / matching.length) * 100).toFixed(1));
    return {
      rateText: `${rate}%`,
      numericRate: rate,
      detailText: `${onTime}/${matching.length} phiếu`,
    };
  };

  const handleOpenCreateModal = () => {
    setCreateError('');
    setFormData({
      name: '',
      priority: 'MEDIUM',
      firstResponseMinutes: 30,
      resolutionHours: 4,
      escalationThreshold: '20% thời hạn còn lại',
      applicableCategory: '',
    });
    setShowModal(true);
  };

  const togglePolicyStatus = (policy) => {
    toggleSlaPolicyStatus(policy.id);
    showToast(
      policy.isActive
        ? `Đã tạm tắt chính sách "${policy.name}".`
        : `Đã kích hoạt áp dụng chính sách "${policy.name}".`
    );
  };

  const handleOpenEdit = (policy) => {
    setEditingPolicy(policy);
    setEditFormData({
      name: policy.name,
      firstResponseMinutes: policy.firstResponseMinutes,
      resolutionMinutes: policy.resolutionMinutes,
      escalationThreshold: policy.escalationThreshold,
    });
    setEditError('');
  };

  const handleUpdatePolicy = (e) => {
    e.preventDefault();
    const resp = Number(editFormData.firstResponseMinutes);
    const resol = Number(editFormData.resolutionMinutes);

    // Validation as per UC 2.6.8 Step 2.1: positive number and firstResponse < resolution
    if (!Number.isFinite(resp) || resp <= 0 || !Number.isFinite(resol) || resol <= 0) {
      setEditError('Thời hạn phản hồi và thời hạn xử lý phải là số dương lớn hơn 0.');
      return;
    }
    if (resp >= resol) {
      setEditError('Thời hạn phản hồi ban đầu phải nhỏ hơn thời hạn xử lý dứt điểm.');
      return;
    }

    updateSlaPolicy(editingPolicy.id, {
      firstResponseMinutes: Math.round(resp),
      resolutionMinutes: Math.round(resol),
      escalationThreshold:
        (editFormData.escalationThreshold || '').trim() || editingPolicy.escalationThreshold,
    });
    showToast(`Đã cập nhật thời hạn SLA cho "${editingPolicy.name}".`);
    setEditingPolicy(null);
    setEditError('');
  };

  const handleCreatePolicy = (e) => {
    e.preventDefault();
    const trimmedName = (formData.name || '').trim();
    if (!trimmedName) {
      setCreateError('Vui lòng nhập tên chính sách cam kết SLA.');
      return;
    }

    const resp = Number(formData.firstResponseMinutes);
    const resolHours = Number(formData.resolutionHours);
    const resol = Math.round(resolHours * 60);

    if (!Number.isFinite(resp) || resp <= 0 || !Number.isFinite(resolHours) || resol <= 0) {
      setCreateError('Thời hạn phản hồi và thời hạn xử lý phải là số dương lớn hơn 0.');
      return;
    }
    if (resp >= resol) {
      setCreateError('Thời hạn phản hồi ban đầu phải nhỏ hơn thời hạn xử lý dứt điểm.');
      return;
    }

    addSlaPolicy({
      name: trimmedName,
      priority: formData.priority,
      firstResponseMinutes: Math.round(resp),
      resolutionMinutes: resol,
      escalationThreshold: (formData.escalationThreshold || '').trim() || '15% thời gian còn lại',
      applicableCategory:
        (formData.applicableCategory || '').trim() || 'Tất cả các loại sự cố',
    });

    setFormData({
      name: '',
      priority: 'MEDIUM',
      firstResponseMinutes: 30,
      resolutionHours: 4,
      escalationThreshold: '20% thời hạn còn lại',
      applicableCategory: '',
    });
    setCreateError('');
    setShowModal(false);
    showToast(`Đã khởi tạo chính sách SLA "${trimmedName}" thành công.`);
  };

  const q = searchTerm.trim().toLowerCase();
  const filteredPolicies = slaPolicies.filter(
    (p) =>
      !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.priority || '').toLowerCase().includes(q) ||
      (p.applicableCategory || '').toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Quản Lý Chính Sách Cam Kết Dịch Vụ (SLA)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Quy định ngưỡng thời gian phản hồi, thời hạn xử lý dứt điểm và quy tắc tự động leo thang sự cố
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          icon={Plus}
          onClick={handleOpenCreateModal}
        >
          Tạo Chính Sách Mới
        </Button>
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

      {/* Dynamic SLA Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tỷ Lệ Đạt SLA Toàn Cơ Quan</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{overallSlaRate}%</div>
          <div
            className={`text-[11px] font-semibold flex items-center space-x-1 ${
              breachedTicketsCount > 0 ? 'text-amber-600' : 'text-emerald-600'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>
              {totalTickets > 0
                ? `${compliantTicketsCount}/${totalTickets} phiếu đúng hạn (${breachedTicketsCount} vi phạm)`
                : 'Chưa phát sinh phiếu vi phạm SLA'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Cam Kết Phản Hồi TB</span>
            <ClockAlert className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{avgFirstResponseMinutes} phút</div>
          <div className="text-[11px] text-slate-500">
            Mức khẩn cấp nhanh nhất: {minFirstResponseMinutes} phút
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Thời Hạn Xử Lý Cam Kết TB</span>
            <CheckCircle2 className="w-4 h-4 text-primary-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{avgResolutionDisplay}</div>
          <div className="text-[11px] text-slate-500">
            Bao phủ {coveragePct}% phiếu ({coveredTicketsCount}/{totalTickets})
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Quy Tắc Leo Thang (Escalation)</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {activePolicies.length > 0
              ? `${activePolicies.length}/${slaPolicies.length} Đang bật`
              : 'Đang tạm tắt'}
          </div>
          <div className="text-[11px] text-amber-600 font-semibold truncate">
            {activePolicies.length > 0
              ? `Ngưỡng đầu: ${activePolicies[0].escalationThreshold}`
              : 'Chưa có chính sách nào được kích hoạt'}
          </div>
        </div>
      </div>

      {/* Policies List Card */}
      <Card bodyClassName="p-0 overflow-hidden">
        {/* Search Header */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên chính sách, cấp độ ưu tiên..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            />
          </div>

          <span className="text-xs text-slate-400 font-medium">
            Hiển thị {filteredPolicies.length} / {slaPolicies.length} chính sách cam kết
          </span>
        </div>

        {/* Policies Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Tên Chính Sách SLA</th>
                <th className="py-3.5 px-4 text-center">Mức Ưu Tiên</th>
                <th className="py-3.5 px-4 text-center">Phản Hồi Ban Đầu</th>
                <th className="py-3.5 px-4 text-center">Thời Hạn Xử Lý</th>
                <th className="py-3.5 px-4">Quy Tắc Leo Thang</th>
                <th className="py-3.5 px-4 text-center">Tỷ Lệ Thực Tế</th>
                <th className="py-3.5 px-4">Trạng Thái</th>
                <th className="py-3.5 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredPolicies.length > 0 ? (
                filteredPolicies.map((p) => {
                  const compliance = getPolicyLiveCompliance(p);
                  const complianceTone =
                    compliance.numericRate >= 95
                      ? 'text-emerald-700 bg-emerald-50'
                      : compliance.numericRate >= 80
                      ? 'text-amber-700 bg-amber-50'
                      : 'text-rose-700 bg-rose-50';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-400 max-w-sm truncate">
                          {p.applicableCategory}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            p.priorityColor || 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {p.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-semibold text-slate-800">
                          {p.firstResponseMinutes} phút
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-bold text-slate-900">
                          {formatResolutionDuration(p.resolutionMinutes)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {p.escalationThreshold}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-col items-center">
                          <span className={`font-bold px-2 py-0.5 rounded-md ${complianceTone}`}>
                            {compliance.rateText}
                          </span>
                          {compliance.detailText && (
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              {compliance.detailText}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {p.isActive ? (
                          <span className="inline-flex items-center text-emerald-600 font-semibold space-x-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Áp dụng</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-semibold space-x-1">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tạm tắt</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg text-primary-600 hover:bg-primary-50 transition-colors cursor-pointer"
                            title="Thiết lập lại thời hạn SLA (UC 2.6.8)"
                          >
                            Thiết lập
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePolicyStatus(p)}
                            className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                              p.isActive
                                ? 'text-rose-600 hover:bg-rose-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            {p.isActive ? 'Tắt' : 'Bật'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400 italic">
                    Không tìm thấy chính sách SLA nào khớp với điều kiện tìm kiếm.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: Create SLA Policy */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-sm text-slate-900">Cấu Hình Chính Sách Cam Kết SLA Mới</h3>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setCreateError('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleCreatePolicy} className="p-5 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2"
                >
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Chính Sách Cam Kết *</label>
                <input
                  type="text"
                  required
                  placeholder="VD: SLA Ưu Tiên Cao Cho Hệ Thống Kế Toán"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({ ...formData, name: e.target.value });
                    if (createError) setCreateError('');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mức Độ Ưu Tiên Áp Dụng</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  >
                    <option value="URGENT">URGENT (Khẩn cấp)</option>
                    <option value="HIGH">HIGH (Ưu tiên cao)</option>
                    <option value="MEDIUM">MEDIUM (Bình thường)</option>
                    <option value="LOW">LOW (Tiêu chuẩn)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Thời Hạn Phản Hồi (Phút) *</label>
                  <input
                    type="number"
                    min="1"
                    max="480"
                    value={formData.firstResponseMinutes}
                    onChange={(e) => {
                      setFormData({ ...formData, firstResponseMinutes: e.target.value });
                      if (createError) setCreateError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Thời Hạn Giải Quyết (Giờ) *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="72"
                    value={formData.resolutionHours}
                    onChange={(e) => {
                      setFormData({ ...formData, resolutionHours: e.target.value });
                      if (createError) setCreateError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ngưỡng Leo Thang (Escalation)</label>
                  <input
                    type="text"
                    placeholder="VD: Còn 15% thời gian"
                    value={formData.escalationThreshold}
                    onChange={(e) => setFormData({ ...formData, escalationThreshold: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phạm Vi Sự Cố Áp Dụng</label>
                <textarea
                  rows={2}
                  placeholder="Mô tả các tiêu chí sự cố áp dụng chính sách này..."
                  value={formData.applicableCategory}
                  onChange={(e) => setFormData({ ...formData, applicableCategory: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowModal(false);
                    setCreateError('');
                  }}
                >
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Lưu Chính Sách
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit SLA Policy / Thiết lập mức độ ưu tiên (UC 2.6.8) */}
      {editingPolicy && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Thiết Lập Mức Độ Ưu Tiên & Thời Hạn SLA</h3>
                <span className="text-[11px] text-slate-500 font-semibold">{editingPolicy.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleUpdatePolicy} className="p-5 space-y-4">
              {editError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2"
                >
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mức Độ Ưu Tiên</label>
                <input
                  type="text"
                  disabled
                  value={`${editingPolicy.priority} - ${editingPolicy.name}`}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 font-bold text-slate-700 cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Thời Hạn Phản Hồi (Phút) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={editFormData.firstResponseMinutes}
                    onChange={(e) => {
                      setEditFormData({ ...editFormData, firstResponseMinutes: e.target.value });
                      if (editError) setEditError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Quy chuẩn P1: 15p, P2: 30p, P3: 60p, P4: 120p</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Thời Hạn Xử Lý (Phút) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={editFormData.resolutionMinutes}
                    onChange={(e) => {
                      setEditFormData({ ...editFormData, resolutionMinutes: e.target.value });
                      if (editError) setEditError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Ví dụ: 90 (1.5h), 120 (2h), 240 (4h), 1440 (24h)</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mốc Cảnh Báo Sắp Quá Hạn (Ngưỡng Leo Thang)</label>
                <input
                  type="text"
                  placeholder="VD: Còn 15% thời gian cam kết"
                  value={editFormData.escalationThreshold}
                  onChange={(e) => setEditFormData({ ...editFormData, escalationThreshold: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingPolicy(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Lưu Thiết Lập
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
