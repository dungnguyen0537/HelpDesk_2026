import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Bell,
  Search,
  LogOut,
  User as UserIcon,
  ChevronDown,
  Shield,
  Menu,
} from 'lucide-react';
import Breadcrumbs from './Breadcrumbs';
import { useAuthStore } from '../../store/authStore';
import { useAdminStore } from '../../store/adminStore';
import { useTicketStore } from '../../store/ticketStore';
import { formatTimeAgo } from '../../utils/formatters';
import { isBackendSession } from '../../api/axiosClient';
import { authApi } from '../../api/authApi';

export default function Header({ onOpenMobileSidebar }) {
  const { user, logout } = useAuthStore();
  const { notifications, markNotificationAsRead, markAllNotificationsAsRead } = useAdminStore();
  const allTickets = useTicketStore((state) => state.tickets);
  const navigate = useNavigate();
  const location = useLocation();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [clockNow, setClockNow] = useState(() => Date.now());

  useEffect(() => {
    const timerId = setInterval(() => {
      setClockNow(Date.now());
    }, 60000);
    return () => clearInterval(timerId);
  }, []);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const visibleNotifications = React.useMemo(() => {
    const list = notifications || [];
    if (user?.role !== 'AGENT') return list;
    const assignedTicketIds = new Set(
      (allTickets || [])
        .filter((t) => {
          if (t.assigneeId && user?.id && Number(t.assigneeId) === Number(user.id)) return true;
          const uName = (user?.fullName || '').toLowerCase().trim();
          const tAssignee = (t.assignee || t.assignedTo || '').split('(')[0].toLowerCase().trim();
          return Boolean(uName && tAssignee && uName === tAssignee);
        })
        .map((t) => t.id)
    );
    return list.filter((n) => !n.ticketId || assignedTicketIds.has(n.ticketId));
  }, [notifications, allTickets, user]);

  const unreadCount = visibleNotifications.filter((n) => !n.isRead).length;

  // Close open dropdowns on route changes
  useEffect(() => {
    setDropdownOpen(false);
    setNotificationOpen(false);
  }, [location.pathname, location.search]);

  // Close open dropdowns on click-outside (mousedown) or Escape key
  useEffect(() => {
    if (!dropdownOpen && !notificationOpen) return;

    const handleMouseDown = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotificationOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setNotificationOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen, notificationOpen]);

  const handleLogout = async () => {
    setDropdownOpen(false);
    setNotificationOpen(false);
    if (isBackendSession()) {
      await Promise.race([
        authApi.logout().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
    logout();
    navigate('/login');
  };

  const handleQuickSearchSubmit = (e) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (q) {
      navigate(`/tickets?q=${encodeURIComponent(q)}`);
      setQuickSearch('');
    }
  };

  const roleLabel = {
    ADMIN: 'Quản trị viên',
    MANAGER: 'Trưởng bộ phận',
    AGENT: 'Hỗ trợ viên',
    CUSTOMER: 'Khách hàng',
  };

  return (
    <header className="h-14 sm:h-16 bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between">
      {/* Left: Mobile Menu Button & Breadcrumbs */}
      <div className="flex items-center space-x-2 sm:space-x-4">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="md:hidden p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          title="Mở menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <Breadcrumbs />
      </div>

      {/* Right: Search, Notifications, Profile */}
      <div className="flex items-center space-x-3">
        {/* Quick Search */}
        <form onSubmit={handleQuickSearchSubmit} className="relative hidden md:block">
          <input
            type="text"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="Tìm mã ticket, tiêu đề... (Enter)"
            className="w-64 pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 focus:bg-white transition-all text-slate-800 placeholder-slate-400"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        </form>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotificationOpen((prev) => !prev);
              setDropdownOpen(false);
            }}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors relative cursor-pointer"
            aria-label="Thông báo"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full animate-pulse"></span>
            )}
          </button>

          {notificationOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-30">
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Thông báo {unreadCount > 0 ? `(${unreadCount})` : ''}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsAsRead}
                    className="text-[11px] text-primary-600 cursor-pointer hover:underline font-medium"
                  >
                    Đã đọc tất cả
                  </button>
                )}
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-50">
                {visibleNotifications.length > 0 ? (
                  visibleNotifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        markNotificationAsRead(n.id);
                        setNotificationOpen(false);
                        if (n.ticketId) {
                          navigate(`/tickets/${n.ticketId}`);
                        }
                      }}
                      className={`px-4 py-2.5 hover:bg-slate-50 cursor-pointer transition-colors ${
                        !n.isRead ? 'bg-primary-50/40' : ''
                      }`}
                    >
                      <p
                        className={`text-xs font-medium ${
                          n.type === 'sla_warning' ? 'text-rose-600' : 'text-slate-800'
                        }`}
                      >
                        {n.title}
                      </p>
                      <span className="text-[10px] text-slate-400">
                        {formatTimeAgo(n.createdAt, clockNow) || 'Vừa xong'}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    Không có thông báo mới.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-slate-200" />

        {/* User Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setDropdownOpen((prev) => !prev);
              setNotificationOpen(false);
            }}
            className="flex items-center space-x-2.5 p-1 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer text-left"
          >
            <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-xs">
              {user?.fullName?.charAt(0) || 'U'}
            </div>
            <div className="hidden lg:block">
              <p className="text-xs font-semibold text-slate-800 leading-tight">
                {user?.fullName || 'Người dùng'}
              </p>
              <span className="text-[10px] font-medium text-slate-500">
                {roleLabel[user?.role] || user?.role || 'Khách'}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-30">
              <div className="px-4 py-2 border-b border-slate-100">
                <p className="text-xs font-semibold text-slate-800">{user?.fullName}</p>
                <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setDropdownOpen(false);
                  navigate('/profile');
                }}
                className="w-full px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center space-x-2 text-left"
              >
                <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                <span>Hồ sơ cá nhân</span>
              </button>

              {(user?.role === 'ADMIN' || user?.role === 'MANAGER') && (
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    navigate('/admin/users');
                  }}
                  className="w-full px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center space-x-2 text-left"
                >
                  <Shield className="w-3.5 h-3.5 text-slate-400" />
                  <span>{user?.role === 'ADMIN' ? 'Quản trị hệ thống' : 'Nhân sự & Phê duyệt'}</span>
                </button>
              )}

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center space-x-2 text-left"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-500" />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
