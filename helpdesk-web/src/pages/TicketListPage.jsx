import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  Plus,
  Download,
  Clock,
  UserCheck,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { TICKET_STATUS, TICKET_PRIORITY } from '../utils/constants';
import { useTicketStore } from '../store/ticketStore';
import { useAuthStore } from '../store/authStore';
import { useAdminStore } from '../store/adminStore';

const PAGE_SIZE = 10;

export default function TicketListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tickets = useTicketStore((state) => state.tickets);
  const fetchTickets = useTicketStore((state) => state.fetchTickets);
  const storeDepartments = useAdminStore((state) => state.departments);
  const { user } = useAuthStore();

  const isAgent = user?.role === 'AGENT';

  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedPriority, setSelectedPriority] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  const departmentOptions = useMemo(() => {
    const names = new Set();
    (tickets || []).forEach((t) => {
      if (t?.department && t.department.trim()) {
        names.add(t.department.trim());
      }
    });
    (storeDepartments || []).forEach((d) => {
      if (d?.name && d.name.trim() && d.isActive !== false) {
        names.add(d.name.trim());
      }
    });
    return Array.from(names);
  }, [tickets, storeDepartments]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setSearchQuery(q);
      setActiveTab('ALL');
      setCurrentPage(1);
    }
  }, [searchParams]);

  const isAssignedToMe = (t) => {
    if (!user) return false;
    if (t.assigneeId && user.id && Number(t.assigneeId) === Number(user.id)) return true;
    if (!user.fullName || !(t.assignee || t.assignedTo)) return false;
    return (t.assignee || t.assignedTo).split('(')[0].toLowerCase().trim() === user.fullName.toLowerCase().trim();
  };

  // Strict RBAC: AGENT only sees tickets assigned to them (UC06 / Section 2.6.6)
  const visibleTickets = isAgent ? tickets.filter(isAssignedToMe) : tickets;

  // Dynamic tab counts
  const tabCounts = {
    ALL: visibleTickets.length,
    MY_ASSIGNED: visibleTickets.filter(isAssignedToMe).length,
    IN_PROGRESS: visibleTickets.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'ASSIGNED' || t.status === 'WAITING_USER').length,
    UNASSIGNED: visibleTickets.filter((t) => !t.assignee && t.status !== 'CANCELLED' && t.status !== 'CLOSED').length,
    BREACHED: visibleTickets.filter((t) => t.isBreached).length,
    RESOLVED: visibleTickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length,
  };

  // Filtering
  const filteredTickets = visibleTickets.filter((t) => {
    const q = searchQuery.toLowerCase().trim();
    const matchSearch =
      !q ||
      (t.id || '').toLowerCase().includes(q) ||
      (t.title || '').toLowerCase().includes(q) ||
      (t.creator && t.creator.toLowerCase().includes(q)) ||
      (t.department && t.department.toLowerCase().includes(q)) ||
      (t.assignee && t.assignee.toLowerCase().includes(q));

    const matchTab =
      activeTab === 'ALL' || activeTab === 'MY_ASSIGNED'
        ? true
        : activeTab === 'IN_PROGRESS'
        ? t.status === 'IN_PROGRESS' || t.status === 'ASSIGNED' || t.status === 'WAITING_USER'
        : activeTab === 'UNASSIGNED'
        ? !t.assignee && t.status !== 'CANCELLED' && t.status !== 'CLOSED'
        : activeTab === 'BREACHED'
        ? t.isBreached
        : activeTab === 'RESOLVED'
        ? t.status === 'RESOLVED' || t.status === 'CLOSED'
        : true;

    const matchDepartment = selectedDepartment === 'ALL' || t.department === selectedDepartment;
    const matchStatus = selectedStatus === 'ALL' || t.status === selectedStatus;
    const matchPriority = selectedPriority === 'ALL' || t.priority === selectedPriority;

    return matchSearch && matchTab && matchDepartment && matchStatus && matchPriority;
  });

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedTickets = filteredTickets.slice(startIdx, startIdx + PAGE_SIZE);

  // Export filtered tickets to CSV/Excel safely via Blob + URL.createObjectURL
  const handleExportCsv = () => {
    const escapeCsvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Mã Phiếu', 'Tiêu Đề', 'Phòng Ban', 'Người Tạo', 'Độ Ưu Tiên', 'Trạng Thái', 'Kỹ Thuật Viên', 'Cam Kết SLA'];
    const rows = filteredTickets.map((t) => [
      escapeCsvCell(t.id),
      escapeCsvCell(t.title || ''),
      escapeCsvCell(t.department || ''),
      escapeCsvCell(t.creator || ''),
      escapeCsvCell(t.priority || ''),
      escapeCsvCell(t.status || ''),
      escapeCsvCell(t.assignee || 'Chưa phân công'),
      escapeCsvCell(t.slaResolution || ''),
    ]);
    const csvString =
      '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `DanhSachPhieu_HelpDesk_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  const tabs = isAgent
    ? [
        { key: 'ALL', label: 'Phiếu được giao', count: tabCounts.ALL },
        { key: 'IN_PROGRESS', label: 'Đang xử lý', count: tabCounts.IN_PROGRESS },
        { key: 'BREACHED', label: 'Vi phạm SLA', count: tabCounts.BREACHED },
        { key: 'RESOLVED', label: 'Đã giải quyết', count: tabCounts.RESOLVED },
      ]
    : [
        { key: 'ALL', label: 'Tất cả phiếu', count: tabCounts.ALL },
        { key: 'UNASSIGNED', label: 'Chưa phân công', count: tabCounts.UNASSIGNED },
        { key: 'BREACHED', label: 'Vi phạm SLA', count: tabCounts.BREACHED },
        { key: 'RESOLVED', label: 'Đã giải quyết', count: tabCounts.RESOLVED },
      ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">
            {isAgent ? 'Phiếu Được Giao Phụ Trách' : 'Danh Sách Phiếu Hỗ Trợ'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAgent
              ? 'Theo dõi, tiếp nhận và xử lý các phiếu yêu cầu được Quản lý phân công cho bạn'
              : 'Quản lý, phân công và kiểm soát tiến độ xử lý sự cố toàn hệ thống'}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" size="md" icon={Download} onClick={handleExportCsv}>
            Xuất dữ liệu
          </Button>
          {!isAgent && (
            <Button
              variant="primary"
              size="md"
              icon={Plus}
              onClick={() => navigate('/tickets/new')}
            >
              Tạo Phiếu Mới
            </Button>
          )}
        </div>
      </div>

      {/* Tabs Filter */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              setCurrentPage(1);
            }}
            className={`pb-3 px-4 text-xs font-semibold flex items-center space-x-2 border-b-2 transition-all cursor-pointer ${
              activeTab === tab.key
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full ${
                activeTab === tab.key
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filters Bar */}
      <Card bodyClassName="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo mã, tiêu đề, người tạo..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>

          <select
            value={selectedDepartment}
            onChange={(e) => {
              setSelectedDepartment(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Lọc theo phòng ban"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
          >
            <option value="ALL">Tất cả phòng ban</option>
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="NEW">Mới tạo (NEW)</option>
            <option value="ASSIGNED">Đã phân công (ASSIGNED)</option>
            <option value="IN_PROGRESS">Đang xử lý (IN_PROGRESS)</option>
            <option value="WAITING_USER">Chờ người dùng (WAITING_USER)</option>
            <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
            <option value="CLOSED">Đã đóng (CLOSED)</option>
            <option value="CANCELLED">Đã hủy (CANCELLED)</option>
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => {
              setSelectedPriority(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
          >
            <option value="ALL">Tất cả mức ưu tiên</option>
            <option value="URGENT">Khẩn cấp (URGENT)</option>
            <option value="HIGH">Cao (HIGH)</option>
            <option value="MEDIUM">Trung bình (MEDIUM)</option>
            <option value="LOW">Thấp (LOW)</option>
          </select>

          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              setSearchQuery('');
              setSelectedDepartment('ALL');
              setSelectedStatus('ALL');
              setSelectedPriority('ALL');
              setActiveTab('ALL');
              setCurrentPage(1);
            }}
          >
            Đặt lại bộ lọc
          </Button>
        </div>
      </Card>

      {/* Ticket Table */}
      <Card bodyClassName="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Mã Phiếu & Tiêu Đề</th>
                <th className="py-3 px-4">Phòng Ban / Người Tạo</th>
                <th className="py-3 px-4">Độ Ưu Tiên</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4">Kỹ Thuật Viên</th>
                <th className="py-3 px-4">Cam Kết SLA</th>
                <th className="py-3 px-4 text-right">Chi Tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedTickets.length > 0 ? (
                paginatedTickets.map((ticket) => {
                  const statusInfo = TICKET_STATUS[ticket.status] || { label: ticket.status, color: 'bg-slate-100' };
                  const priorityInfo = TICKET_PRIORITY[ticket.priority] || { label: ticket.priority, color: 'text-slate-600' };

                  return (
                    <tr
                      key={ticket.id}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                      onClick={() => navigate(`/tickets/${ticket.id}`)}
                    >
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-primary-600 block">{ticket.id}</span>
                        <span className="font-medium text-slate-900 block max-w-sm truncate mt-0.5">
                          {ticket.title}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-slate-700 block font-medium">{ticket.department}</span>
                        <span className="text-[11px] text-slate-400 block">{ticket.creator}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${priorityInfo.color}`}>
                          {priorityInfo.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${statusInfo.color}`}>
                          {statusInfo.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {ticket.assignee ? (
                          <div className="flex items-center space-x-1.5 text-slate-800">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                            <span>{ticket.assignee}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Chưa phân công</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center space-x-1">
                          <Clock className={`w-3.5 h-3.5 ${ticket.isBreached ? 'text-rose-500' : 'text-slate-400'}`} />
                          <span className={`font-semibold ${ticket.isBreached ? 'text-rose-600' : 'text-slate-700'}`}>
                            {ticket.slaResolution}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/tickets/${ticket.id}`);
                          }}
                        >
                          Mở phiếu
                        </Button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-xs">
                    Không tìm thấy phiếu phù hợp với điều kiện lọc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            {filteredTickets.length === 0
              ? 'Hiển thị 0 phiếu'
              : `Hiển thị ${startIdx + 1} - ${Math.min(startIdx + PAGE_SIZE, filteredTickets.length)} trong tổng số ${filteredTickets.length} phiếu`}
          </span>
          <div className="flex items-center space-x-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Trước
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={`px-3 py-1 rounded font-medium cursor-pointer ${
                  pageNum === safePage
                    ? 'bg-primary-600 text-white'
                    : 'border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pageNum}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
