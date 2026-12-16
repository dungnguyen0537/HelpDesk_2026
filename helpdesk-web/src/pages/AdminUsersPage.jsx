import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Ban,
  KeyRound,
  Edit2,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import { useUserStore } from '../store/userStore';
import { useAdminStore } from '../store/adminStore';
import { useAuthStore } from '../store/authStore';

const ROLES_LIST = [
  { value: 'CUSTOMER', label: 'Cán bộ / Người dùng (CUSTOMER)', desc: 'Tạo phiếu và theo dõi tiến độ sự cố' },
  { value: 'AGENT', label: 'Kỹ thuật viên (AGENT)', desc: 'Trực tiếp Tiếp nhận, xử lý sự cố và Giải quyết phiếu được Quản lý giao' },
  { value: 'MANAGER', label: 'Trưởng phòng / Quản lý (MANAGER)', desc: 'Duy nhất có quyền phân công phiếu cho Kỹ thuật viên, giám sát SLA và báo cáo' },
  { value: 'ADMIN', label: 'Quản trị viên Hệ thống (ADMIN)', desc: 'Quản trị cấu hình tài khoản, phòng ban, SLA, Chatbot AI và giám sát hệ thống' },
];

export default function AdminUsersPage() {
  const {
    users,
    fetchUsers,
    addUser,
    updateUser,
    toggleUserStatus,
    deleteUser,
    resetPassword,
    approveUser,
    rejectUser,
  } = useUserStore();
  const storeDepartments = useAdminStore((s) => s.departments);
  const { user: currentUser, setUser: setAuthUser } = useAuthStore();
  const isAdmin = currentUser?.role === 'ADMIN';
  const assignableRoles = isAdmin
    ? ROLES_LIST
    : ROLES_LIST.filter((r) => r.value === 'CUSTOMER' || r.value === 'AGENT');
  const canManageTargetUser = (targetUser) => {
    if (isAdmin) return true;
    return targetUser?.role !== 'ADMIN' && targetUser?.role !== 'MANAGER';
  };

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Dynamic departments list merged from adminStore + any extra department names on existing users
  const departmentNames = useMemo(() => {
    const names = [];
    const seen = new Set();
    (storeDepartments || []).forEach((d) => {
      const name = (d?.name || '').trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    });
    (users || []).forEach((u) => {
      const name = (u?.department || '').trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    });
    return names.length > 0 ? names : ['IT Operations & Hạ Tầng Mạng'];
  }, [storeDepartments, users]);

  const resolveDepartmentId = (deptName) => {
    const matched = (storeDepartments || []).find(
      (d) => (d?.name || '').trim().toLowerCase() === (deptName || '').trim().toLowerCase()
    );
    return matched?.id || 1;
  };

  const isSelfAccount = (targetUser) => {
    if (!currentUser || !targetUser) return false;
    const curUsername = (currentUser.username || '').trim().toLowerCase();
    const tgtUsername = (targetUser.username || '').trim().toLowerCase();
    if (curUsername && tgtUsername) {
      return curUsername === tgtUsername;
    }
    const curEmail = (currentUser.email || '').trim().toLowerCase();
    const tgtEmail = (targetUser.email || '').trim().toLowerCase();
    if (curEmail && tgtEmail) {
      return curEmail === tgtEmail;
    }
    if (
      currentUser.id != null &&
      targetUser.backendId != null &&
      String(currentUser.id) === String(targetUser.backendId)
    ) {
      return true;
    }
    if (currentUser.id != null && targetUser.id != null && String(currentUser.id) === String(targetUser.id)) {
      return true;
    }
    return false;
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [resettingUser, setResettingUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(null);
  const [feedbackMsg, setFeedbackMsg] = useState(null);
  const feedbackTimerRef = useRef(null);

  // Form states
  const [addForm, setAddForm] = useState({
    fullName: '',
    employeeId: '',
    username: '',
    email: '',
    phone: '',
    role: 'CUSTOMER',
    department: departmentNames[0] || 'IT Operations & Hạ Tầng Mạng',
    password: 'password123',
  });

  const [editForm, setEditForm] = useState({
    fullName: '',
    employeeId: '',
    phone: '',
    role: 'CUSTOMER',
    department: departmentNames[0] || 'IT Operations & Hạ Tầng Mạng',
    isActive: true,
  });

  const [newPasswordInput, setNewPasswordInput] = useState('password123');

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Close open modals on Escape key
  useEffect(() => {
    if (!isAddModalOpen && !editingUser && !resettingUser && !deletingUser) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setEditingUser(null);
        setResettingUser(null);
        setDeletingUser(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen, editingUser, resettingUser, deletingUser]);

  // KPI Counts
  const safeUsers = users || [];
  const totalCount = safeUsers.length;
  const activeCount = safeUsers.filter((u) => u.isActive && u.approvalStatus !== 'PENDING').length;
  const pendingCount = safeUsers.filter((u) => u.approvalStatus === 'PENDING').length;
  const agentCount = safeUsers.filter((u) => u.role === 'AGENT').length;
  const managerAdminCount = safeUsers.filter((u) => u.role === 'ADMIN' || u.role === 'MANAGER').length;
  const lockedCount = safeUsers.filter((u) => !u.isActive && u.approvalStatus !== 'PENDING').length;

  // Filtered Users
  const filteredUsers = safeUsers.filter((u) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.employeeId && u.employeeId.toLowerCase().includes(q));

    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    const matchesDept = deptFilter === 'ALL' || u.department === deptFilter;
    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'PENDING' && u.approvalStatus === 'PENDING') ||
      (statusFilter === 'ACTIVE' && u.isActive && u.approvalStatus !== 'PENDING') ||
      (statusFilter === 'LOCKED' && !u.isActive && u.approvalStatus !== 'PENDING');

    return matchesSearch && matchesRole && matchesDept && matchesStatus;
  });

  const showNotification = (text, type = 'success') => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setFeedbackMsg({ text, type });
    feedbackTimerRef.current = setTimeout(() => setFeedbackMsg(null), 3500);
  };

  // Add User submit
  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!addForm.password || addForm.password.trim().length < 6) {
      showNotification('Mật khẩu khởi tạo phải có ít nhất 6 ký tự.', 'error');
      return;
    }
    if (!isAdmin && (addForm.role === 'ADMIN' || addForm.role === 'MANAGER')) {
      showNotification('Trưởng phòng chỉ được phép tạo tài khoản Kỹ thuật viên hoặc Cán bộ / Nhân viên.', 'error');
      return;
    }
    const selectedDept = addForm.department || departmentNames[0] || 'IT Operations & Hạ Tầng Mạng';
    const result = addUser({
      ...addForm,
      department: selectedDept,
      departmentId: resolveDepartmentId(selectedDept),
    });
    if (!result.success) {
      showNotification(result.message, 'error');
      return;
    }
    showNotification(`Đã thêm thành công tài khoản "${addForm.fullName}" (${addForm.username})`);
    setIsAddModalOpen(false);
    setAddForm({
      fullName: '',
      employeeId: '',
      username: '',
      email: '',
      phone: '',
      role: 'CUSTOMER',
      department: departmentNames[0] || 'IT Operations & Hạ Tầng Mạng',
      password: 'password123',
    });
  };

  // Edit User submit (with Self-Lock / Self-Demote Protection)
  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (!editingUser) return;
    const editingSelf = isSelfAccount(editingUser);
    if (editingSelf) {
      if (!editForm.isActive) {
        showNotification('Không thể tự khóa tài khoản đang đăng nhập.', 'error');
        return;
      }
      if (editForm.role !== editingUser.role) {
        showNotification('Không thể tự thay đổi hoặc hạ quyền vai trò của tài khoản đang đăng nhập.', 'error');
        return;
      }
    }

    if (!editingSelf && !canManageTargetUser(editingUser)) {
      showNotification('Trưởng phòng không có quyền chỉnh sửa tài khoản Quản trị viên hoặc Quản lý khác.', 'error');
      return;
    }
    if (!isAdmin && !editingSelf && (editForm.role === 'ADMIN' || editForm.role === 'MANAGER')) {
      showNotification('Chỉ Quản trị viên hệ thống mới được phép cấp quyền Quản lý hoặc Quản trị viên.', 'error');
      return;
    }

    const selectedDept = editForm.department || editingUser.department;
    updateUser(editingUser.id, {
      ...editForm,
      department: selectedDept,
      departmentId: resolveDepartmentId(selectedDept),
    });

    if (editingSelf && currentUser) {
      setAuthUser({
        ...currentUser,
        fullName: editForm.fullName.trim(),
        employeeId: editForm.employeeId,
        phone: editForm.phone,
        department: selectedDept,
      });
    }

    showNotification(`Đã cập nhật thông tin tài khoản "${editingUser.username}"`);
    setEditingUser(null);
  };

  // Toggle Lock/Unlock with Self-Lock Protection
  const handleToggleLock = (u) => {
    if (isSelfAccount(u) && u.isActive) {
      showNotification('Không thể tự khóa tài khoản Quản trị viên đang đăng nhập.', 'error');
      return;
    }
    const res = toggleUserStatus(u.id);
    showNotification(res.message, res.newStatus ? 'success' : 'error');
  };

  // Request Delete User with Self-Delete Protection
  const handleRequestDelete = (u) => {
    if (isSelfAccount(u)) {
      showNotification('Không thể tự xóa tài khoản Quản trị viên đang đăng nhập.', 'error');
      return;
    }
    setDeletingUser(u);
  };

  // Confirm Delete User (UC11)
  const handleConfirmDelete = () => {
    if (!deletingUser) return;
    if (isSelfAccount(deletingUser)) {
      showNotification('Không thể tự xóa tài khoản Quản trị viên đang đăng nhập.', 'error');
      setDeletingUser(null);
      return;
    }
    const targetName = deletingUser.fullName;
    const targetUsername = deletingUser.username;
    deleteUser(deletingUser.id);
    showNotification(`Đã xóa tài khoản "${targetName}" (${targetUsername}) khỏi hệ thống.`);
    setDeletingUser(null);
  };

  // Reset Password submit
  const handleResetPasswordSubmit = (e) => {
    e.preventDefault();
    if (!resettingUser) return;
    if (!newPasswordInput || newPasswordInput.trim().length < 6) {
      showNotification('Mật khẩu mới phải có ít nhất 6 ký tự.', 'error');
      return;
    }
    resetPassword(resettingUser.id, newPasswordInput.trim());
    showNotification(`Đã đặt lại mật khẩu cho tài khoản "${resettingUser.username}" thành công`);
    setResettingUser(null);
    setNewPasswordInput('password123');
  };

  const editingSelf = editingUser ? isSelfAccount(editingUser) : false;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Quản Trị Người Dùng & Phân Quyền Nhân Sự
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Quản lý tài khoản doanh nghiệp, phân bổ phòng ban, gán vai trò vận hành và kiểm soát truy cập
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          icon={Plus}
          onClick={() => {
            setAddForm((prev) => ({
              ...prev,
              department: departmentNames.includes(prev.department)
                ? prev.department
                : departmentNames[0] || 'IT Operations & Hạ Tầng Mạng',
            }));
            setIsAddModalOpen(true);
          }}
        >
          Thêm Tài Khoản Mới
        </Button>
      </div>

      {/* Floating Alert */}
      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center space-x-2 transition-all ${
            feedbackMsg.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedbackMsg.type === 'error' ? (
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
          ) : (
            <CheckCircle className="w-4 h-4 flex-shrink-0 text-emerald-600" />
          )}
          <span className="flex-1">{feedbackMsg.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-0.5 rounded hover:bg-black/5 text-current opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Tổng nhân sự
          </span>
          <span className="text-xl font-bold text-slate-900 mt-1 block">{totalCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/30 shadow-2xs">
          <span className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider block">
            Chờ xét duyệt
          </span>
          <span className="text-xl font-bold text-amber-700 mt-1 block">{pendingCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">
            Đang hoạt động
          </span>
          <span className="text-xl font-bold text-emerald-700 mt-1 block">{activeCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider block">
            Kỹ thuật viên
          </span>
          <span className="text-xl font-bold text-blue-700 mt-1 block">{agentCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-purple-600 uppercase tracking-wider block">
            Quản lý & Admin
          </span>
          <span className="text-xl font-bold text-purple-700 mt-1 block">{managerAdminCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider block">
            Đã khóa
          </span>
          <span className="text-xl font-bold text-rose-700 mt-1 block">{lockedCount}</span>
        </div>
      </div>

      {/* Main Table Card */}
      <Card bodyClassName="p-0 overflow-hidden">
        {/* Filters Bar */}
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo họ tên, username, email, mã NV..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter by Role */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-primary-500"
            >
              <option value="ALL">Tất cả vai trò</option>
              <option value="ADMIN">Quản trị viên (ADMIN)</option>
              <option value="MANAGER">Quản lý (MANAGER)</option>
              <option value="AGENT">Kỹ thuật viên (AGENT)</option>
              <option value="CUSTOMER">Người dùng (CUSTOMER)</option>
            </select>

            {/* Filter by Department */}
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-primary-500"
            >
              <option value="ALL">Tất cả phòng ban</option>
              {departmentNames.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            {/* Filter by Status */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-primary-500 font-medium"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="PENDING">Chờ phê duyệt ({pendingCount})</option>
              <option value="ACTIVE">Đang hoạt động ({activeCount})</option>
              <option value="LOCKED">Đã khóa ({lockedCount})</option>
            </select>

            {(searchTerm || roleFilter !== 'ALL' || deptFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setRoleFilter('ALL');
                  setDeptFilter('ALL');
                  setStatusFilter('ALL');
                }}
                className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                title="Xóa bộ lọc"
              >
                Đặt lại
              </button>
            )}
          </div>
        </div>

        {/* User Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Nhân sự / Mã NV</th>
                <th className="py-3 px-4">Tài khoản & Email</th>
                <th className="py-3 px-4">Vai Trò (Role)</th>
                <th className="py-3 px-4">Phòng Ban Trực Thuộc</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length > 0 ? (
                filteredUsers.map((u) => {
                  const isSelf = isSelfAccount(u);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-semibold text-slate-900">{u.fullName}</span>
                          {isSelf && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary-50 text-primary-700 border border-primary-200">
                              Bạn
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          {u.employeeId || `EMP-${String(u.id).padStart(4, '0')}`}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-700">{u.username}</div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            u.role === 'ADMIN'
                              ? 'danger'
                              : u.role === 'MANAGER'
                              ? 'purple'
                              : u.role === 'AGENT'
                              ? 'primary'
                              : 'default'
                          }
                        >
                          {u.role === 'ADMIN'
                            ? 'Quản trị viên'
                            : u.role === 'MANAGER'
                            ? 'Quản lý'
                            : u.role === 'AGENT'
                            ? 'Kỹ thuật viên'
                            : 'Người dùng'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-slate-700 block">{u.department}</span>
                        {u.phone && <span className="text-[11px] text-slate-400">{u.phone}</span>}
                      </td>
                      <td className="py-3.5 px-4">
                        {u.approvalStatus === 'PENDING' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-700 border-amber-300">
                            Chờ xét duyệt
                          </span>
                        ) : u.approvalStatus === 'REJECTED' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border bg-slate-100 text-slate-600 border-slate-300">
                            Bị từ chối
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              u.isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {u.isActive ? 'Đang hoạt động' : 'Tạm khóa'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {/* Special Actions for Pending Users */}
                        {u.approvalStatus === 'PENDING' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                approveUser(u.id, currentUser?.fullName || 'Quản trị viên');
                                showNotification(`Đã duyệt tài khoản cho "${u.fullName}"`);
                              }}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-2xs"
                              title="Phê duyệt và kích hoạt tài khoản"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Duyệt</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                rejectUser(u.id);
                                showNotification(`Đã từ chối tài khoản "${u.fullName}"`, 'error');
                              }}
                              className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors"
                              title="Từ chối phê duyệt"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Từ chối</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => handleRequestDelete(u)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-35 disabled:cursor-not-allowed align-middle"
                                title={isSelf ? 'Không thể xóa tài khoản đang đăng nhập' : 'Xóa tài khoản (UC11)'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {/* Edit Button */}
                            <button
                              type="button"
                              disabled={!isSelf && !canManageTargetUser(u)}
                              onClick={() => {
                                setEditingUser(u);
                                setEditForm({
                                  fullName: u.fullName || '',
                                  employeeId: u.employeeId || '',
                                  phone: u.phone || '',
                                  role: u.role || 'CUSTOMER',
                                  department: u.department || departmentNames[0] || 'IT Operations & Hạ Tầng Mạng',
                                  isActive: Boolean(u.isActive),
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-primary-600 hover:bg-slate-100 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                              title={
                                !isSelf && !canManageTargetUser(u)
                                  ? 'Chỉ Admin mới được chỉnh sửa tài khoản Quản trị / Quản lý'
                                  : 'Chỉnh sửa thông tin'
                              }
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Reset Password Button */}
                            <button
                              type="button"
                              disabled={!isSelf && !canManageTargetUser(u)}
                              onClick={() => {
                                setResettingUser(u);
                                setNewPasswordInput('password123');
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                              title={
                                !isSelf && !canManageTargetUser(u)
                                  ? 'Chỉ Admin mới được đặt lại mật khẩu tài khoản Quản trị / Quản lý'
                                  : 'Đặt lại mật khẩu'
                              }
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>

                            {/* Lock / Unlock Toggle */}
                            <button
                              type="button"
                              disabled={(isSelf && u.isActive) || (!isSelf && !canManageTargetUser(u))}
                              onClick={() => handleToggleLock(u)}
                              className={`p-1.5 rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                                u.isActive
                                  ? 'text-rose-500 hover:bg-rose-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                              title={
                                isSelf && u.isActive
                                  ? 'Không thể tự khóa tài khoản đang đăng nhập'
                                  : !isSelf && !canManageTargetUser(u)
                                  ? 'Chỉ Admin mới được khóa tài khoản Quản trị / Quản lý'
                                  : u.isActive
                                  ? 'Khóa tài khoản'
                                  : 'Mở khóa tài khoản'
                              }
                            >
                              {u.isActive ? <Ban className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                            </button>

                            {/* Delete User Button (UC11 — Admin only) */}
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => handleRequestDelete(u)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                                title={isSelf ? 'Không thể tự xóa tài khoản đang đăng nhập' : 'Xóa tài khoản (UC11)'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Không tìm thấy tài khoản nhân sự nào phù hợp với bộ lọc tìm kiếm.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: Thêm Tài Khoản Mới */}
      {isAddModalOpen && (
        <div
          onClick={() => setIsAddModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-primary-50 text-primary-600 rounded-lg">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Thêm Tài Khoản Nhân Sự Mới</h3>
                  <span className="text-[11px] text-slate-400">Cấp tài khoản vận hành vào hệ thống nội bộ</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] leading-relaxed">
              <strong>Cấp quyền nội bộ:</strong> Tài khoản do Quản trị viên (Admin) hoặc Trưởng bộ phận (Manager) tạo sẽ được <strong>kích hoạt ngay</strong> mà không cần qua bước chờ xét duyệt.
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Hoàng Minh Trí"
                    value={addForm.fullName}
                    onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã nhân viên (ID)</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: EMP-0345"
                    value={addForm.employeeId}
                    onChange={(e) => setAddForm({ ...addForm, employeeId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên đăng nhập (Username) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="tri.hm"
                    value={addForm.username}
                    onChange={(e) => setAddForm({ ...addForm, username: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email công ty <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="tri.hm@doanhnghiep.vn"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    placeholder="0912 888 999"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu khởi tạo</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={addForm.password}
                    onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vai trò phân quyền (Role) <span className="text-rose-500">*</span>
                </label>
                <select
                  value={addForm.role}
                  onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
                >
                  {assignableRoles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phòng ban trực thuộc <span className="text-rose-500">*</span>
                </label>
                <select
                  value={addForm.department}
                  onChange={(e) => setAddForm({ ...addForm, department: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
                >
                  {departmentNames.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end space-x-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Hủy bỏ
                </button>
                <Button type="submit" variant="primary" size="sm">
                  Lưu & Cấp Tài Khoản
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Chỉnh Sửa Tài Khoản */}
      {editingUser && (
        <div
          onClick={() => setEditingUser(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Chỉnh Sửa Thông Tin Tài Khoản</h3>
                  <span className="text-[11px] text-slate-400">
                    Tài khoản: {editingUser.username} {editingSelf ? '(Đang đăng nhập)' : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã nhân viên</label>
                  <input
                    type="text"
                    value={editForm.employeeId}
                    onChange={(e) => setEditForm({ ...editForm, employeeId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vai trò phân quyền</label>
                <select
                  value={editForm.role}
                  disabled={editingSelf}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  {(editingSelf ? ROLES_LIST : assignableRoles).map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                {editingSelf && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Không thể tự thay đổi hoặc hạ quyền vai trò của tài khoản đang đăng nhập.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban trực thuộc</label>
                <select
                  value={editForm.department}
                  onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
                >
                  {departmentNames.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <label
                  className={`flex items-center space-x-2 text-xs font-semibold text-slate-700 ${
                    editingSelf ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={editForm.isActive}
                    disabled={editingSelf}
                    onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 disabled:cursor-not-allowed"
                  />
                  <span>Tài khoản đang hoạt động (Active)</span>
                </label>
              </div>

              <div className="pt-3 flex items-center justify-end space-x-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Hủy bỏ
                </button>
                <Button type="submit" variant="primary" size="sm">
                  Cập Nhật Thay Đổi
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Đặt Lại Mật Khẩu */}
      {resettingUser && (
        <div
          onClick={() => setResettingUser(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Đặt Lại Mật Khẩu</h3>
                  <span className="text-[11px] text-slate-400">{resettingUser.fullName}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResettingUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Mật khẩu mới sẽ có hiệu lực ngay lập tức. Nhân sự có thể dùng mật khẩu này để đăng nhập vào hệ thống.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu mới</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Hủy
                </button>
                <Button type="submit" variant="primary" size="sm">
                  Xác Nhận Đổi Mật Khẩu
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Xác Nhận Xóa Tài Khoản (UC11) */}
      {deletingUser && (
        <div
          onClick={() => setDeletingUser(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-rose-50 text-rose-600 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Xác Nhận Xóa Tài Khoản</h3>
                  <span className="text-[11px] text-slate-400">Mã NV: {deletingUser.employeeId || deletingUser.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900 text-sm">{deletingUser.fullName}</div>
                <div className="text-slate-500">
                  Tài khoản: <strong className="text-slate-700">{deletingUser.username}</strong> — {deletingUser.email}
                </div>
                <div className="text-slate-500">
                  Phòng ban: <span className="text-slate-700 font-medium">{deletingUser.department}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start space-x-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Hành động này sẽ xóa vĩnh viễn tài khoản khỏi danh sách nhân sự trên hệ thống và thu hồi toàn bộ quyền đăng nhập. Bạn có chắc chắn muốn tiếp tục?
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end space-x-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Hủy bỏ
              </button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                icon={Trash2}
                onClick={handleConfirmDelete}
              >
                Xác Nhận Xóa Tài Khoản
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
