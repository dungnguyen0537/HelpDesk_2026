import React, { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ticket,
  Clock,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  ArrowUpRight,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Layers,
  FolderTree,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import { useTicketStore } from '../store/ticketStore';
import { useAuthStore } from '../store/authStore';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

const VI_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function toLocalDateKey(dateInput) {
  if (!dateInput) return null;
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildLast7DaysBuckets(anchorDate, tickets) {
  const anchor = new Date(anchorDate);
  anchor.setHours(23, 59, 59, 999);

  const buckets = [];
  const bucketMap = new Map();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() - offset);
    const key = toLocalDateKey(d);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const weekday = VI_WEEKDAYS[d.getDay()];
    const entry = {
      key,
      day: `${weekday} (${dd}/${mm})`,
      created: 0,
      resolved: 0,
    };
    buckets.push(entry);
    bucketMap.set(key, entry);
  }

  tickets.forEach((t) => {
    const createdKey = toLocalDateKey(t.createdAt);
    if (createdKey && bucketMap.has(createdKey)) {
      bucketMap.get(createdKey).created += 1;
    }

    if (t.status === 'RESOLVED' || t.status === 'CLOSED') {
      const resolvedKey = toLocalDateKey(t.resolvedAt || t.updatedAt || t.createdAt);
      if (resolvedKey && bucketMap.has(resolvedKey)) {
        bucketMap.get(resolvedKey).resolved += 1;
      }
    }
  });

  return buckets;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const rawTickets = useTicketStore((state) => state.tickets);
  const fetchTickets = useTicketStore((state) => state.fetchTickets);
  const { user } = useAuthStore();
  const isAgent = user?.role === 'AGENT';

  const tickets = useMemo(() => {
    if (!isAgent) return rawTickets;
    return (rawTickets || []).filter((t) => {
      if (!user) return false;
      if (t.assigneeId && user.id && Number(t.assigneeId) === Number(user.id)) return true;
      const fullName = (user.fullName || '').trim().toLowerCase();
      const assigneeName = (t.assignee || t.assignedTo || '').split('(')[0].trim().toLowerCase();
      return Boolean(fullName && assigneeName && assigneeName === fullName);
    });
  }, [rawTickets, isAgent, user]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // Dynamic KPI Metrics
  const totalTickets = tickets.length;
  const newTicketsCount = tickets.filter((t) => t.status === 'NEW').length;
  const inProgressTickets = tickets.filter(
    (t) => t.status === 'IN_PROGRESS' || t.status === 'ASSIGNED'
  ).length;
  const pendingTickets = tickets.filter(
    (t) => t.status === 'WAITING_USER' || t.status === 'PENDING'
  ).length;
  const resolvedTickets = tickets.filter(
    (t) => t.status === 'RESOLVED' || t.status === 'CLOSED'
  ).length;
  const breachedTicketsCount = tickets.filter((t) => Boolean(t.isBreached)).length;
  const activeBreachedCount = tickets.filter(
    (t) =>
      Boolean(t.isBreached) &&
      t.status !== 'RESOLVED' &&
      t.status !== 'CLOSED' &&
      t.status !== 'CANCELLED'
  ).length;
  const urgentTicketsCount = tickets.filter(
    (t) =>
      (t.priority === 'URGENT' || t.isBreached) &&
      t.status !== 'RESOLVED' &&
      t.status !== 'CLOSED' &&
      t.status !== 'CANCELLED'
  ).length;

  const resolutionRate = totalTickets ? Math.round((resolvedTickets / totalTickets) * 100) : 100;

  // Dynamic SLA compliance rate from tickets (!t.isBreached)
  const slaCompliantCount = tickets.filter((t) => !t.isBreached).length;
  const slaComplianceRate =
    totalTickets > 0 ? ((slaCompliantCount / totalTickets) * 100).toFixed(1) : '100.0';

  // Dynamic Last-7-Days Trend Data with graceful baseline if all dates fall outside the current 7-day window
  const { trendData, isHistoricalWindow } = useMemo(() => {
    const nowBuckets = buildLast7DaysBuckets(new Date(), tickets);
    const nowActivity = nowBuckets.reduce((sum, b) => sum + b.created + b.resolved, 0);

    if (tickets.length === 0 || nowActivity > 0) {
      return { trendData: nowBuckets, isHistoricalWindow: false };
    }

    // All existing tickets fall outside [today - 6d, today]: find latest valid ticket timestamp for graceful 7-day baseline
    let latestTs = null;
    tickets.forEach((t) => {
      [t.createdAt, t.updatedAt, t.resolvedAt].forEach((raw) => {
        if (!raw) return;
        const parsed = new Date(raw).getTime();
        if (!Number.isNaN(parsed) && (latestTs === null || parsed > latestTs)) {
          latestTs = parsed;
        }
      });
    });

    if (latestTs !== null) {
      const anchoredBuckets = buildLast7DaysBuckets(new Date(latestTs), tickets);
      const anchoredActivity = anchoredBuckets.reduce((sum, b) => sum + b.created + b.resolved, 0);
      if (anchoredActivity > 0) {
        return { trendData: anchoredBuckets, isHistoricalWindow: true };
      }
    }

    // Final fallback if tickets exist without parseable timestamps
    const fallback = nowBuckets.map((b, idx) =>
      idx === nowBuckets.length - 1
        ? { ...b, created: totalTickets, resolved: resolvedTickets }
        : b
    );
    return { trendData: fallback, isHistoricalWindow: false };
  }, [tickets, totalTickets, resolvedTickets]);

  // Dynamic Category Distribution
  const categoryPalette = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];
  const categoryData = useMemo(() => {
    if (tickets.length === 0) return [];
    const categoryCounts = tickets.reduce((acc, t) => {
      const cat = (t.category || '').trim() || 'Khác';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    return Object.keys(categoryCounts).map((catName, idx) => ({
      name: catName,
      value: categoryCounts[catName],
      color: categoryPalette[idx % categoryPalette.length],
    }));
  }, [tickets]);

  // Urgent tickets list from store (tickets needing immediate action)
  const urgentTickets = tickets
    .filter(
      (t) =>
        (t.priority === 'URGENT' || t.priority === 'HIGH' || t.isBreached) &&
        t.status !== 'RESOLVED' &&
        t.status !== 'CLOSED' &&
        t.status !== 'CANCELLED'
    )
    .slice(0, 5);

  const quickStatusItems = [
    {
      key: 'NEW',
      label: 'Mới tiếp nhận',
      count: newTicketsCount,
      tone: 'bg-slate-50 border-slate-200 text-slate-800 hover:border-primary-300',
      dot: 'bg-slate-500',
    },
    {
      key: 'IN_PROGRESS',
      label: 'Đang xử lý / Đã gán',
      count: inProgressTickets,
      tone: 'bg-blue-50/70 border-blue-200 text-blue-900 hover:border-blue-400',
      dot: 'bg-blue-600',
    },
    {
      key: 'WAITING_USER',
      label: 'Chờ khách phản hồi',
      count: pendingTickets,
      tone: 'bg-amber-50/70 border-amber-200 text-amber-900 hover:border-amber-400',
      dot: 'bg-amber-500',
    },
    {
      key: 'BREACHED',
      label: 'Vi phạm cam kết SLA',
      count: breachedTicketsCount,
      tone:
        breachedTicketsCount > 0
          ? 'bg-rose-50 border-rose-300 text-rose-900 hover:border-rose-500'
          : 'bg-emerald-50/50 border-emerald-200 text-emerald-800 hover:border-emerald-400',
      dot: breachedTicketsCount > 0 ? 'bg-rose-600 animate-pulse' : 'bg-emerald-500',
    },
    {
      key: 'RESOLVED',
      label: 'Đã giải quyết & Đóng',
      count: resolvedTickets,
      tone: 'bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:border-emerald-400',
      dot: 'bg-emerald-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-primary-900 via-primary-800 to-slate-900 rounded-2xl p-6 text-white shadow-md">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-primary-700/60 text-primary-200 text-xs font-semibold mb-2">
            Hệ Thống Đang Trực Tuyến 24/7
          </span>
          <h1 className="text-xl md:text-2xl font-bold">Chào mừng trở lại bảng điều hành HelpDesk</h1>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            {totalTickets > 0
              ? `Tất cả dịch vụ hỗ trợ đang vận hành ổn định. Tỷ lệ cam kết SLA toàn hệ thống đạt ${slaComplianceRate}% (${slaCompliantCount}/${totalTickets} phiếu đúng hạn).`
              : `Hệ thống sẵn sàng tiếp nhận yêu cầu hỗ trợ. Tỷ lệ cam kết SLA toàn hệ thống đạt ${slaComplianceRate}%.`}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            type="button"
            variant="light"
            size="md"
            onClick={() => navigate('/tickets')}
          >
            Xem danh sách phiếu
          </Button>
          <Button
            type="button"
            variant="white"
            size="md"
            icon={Plus}
            onClick={() => navigate('/tickets/new')}
          >
            Tạo Ticket Mới
          </Button>
        </div>
      </div>

      {/* Interactive SLA Breach Alert & Quick Status Summary Bar */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => navigate('/tickets')}
          className={`w-full text-left rounded-xl border px-4 py-3 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer shadow-sm ${
            activeBreachedCount > 0
              ? 'bg-rose-50 border-rose-200 hover:bg-rose-100/70 hover:border-rose-300'
              : 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/60 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                activeBreachedCount > 0
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {activeBreachedCount > 0 ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <div
                className={`text-xs sm:text-sm font-bold ${
                  activeBreachedCount > 0 ? 'text-rose-900' : 'text-emerald-900'
                }`}
              >
                {activeBreachedCount > 0
                  ? `Cảnh báo SLA: Phát hiện ${activeBreachedCount} phiếu đang quá hạn cam kết dịch vụ cần xử lý ngay`
                  : `Trạng thái SLA ổn định: Không có phiếu đang mở nào vi phạm cam kết (${slaComplianceRate}% đạt chuẩn)`}
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  activeBreachedCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {activeBreachedCount > 0
                  ? `Hiện có ${urgentTicketsCount} phiếu khẩn cấp/vi phạm đang chờ điều phối hoặc phản hồi kỹ thuật.`
                  : 'Nhấn vào thanh trạng thái này để mở danh sách điều phối và giám sát chi tiết toàn bộ phiếu.'}
              </div>
            </div>
          </div>
          <span
            className={`inline-flex items-center text-xs font-semibold px-3 py-1.5 rounded-lg self-start sm:self-center flex-shrink-0 ${
              activeBreachedCount > 0
                ? 'bg-rose-600 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {activeBreachedCount > 0 ? 'Điều phối xử lý ngay' : 'Mở danh sách phiếu'}
            <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
          </span>
        </button>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {quickStatusItems.map((item) => {
            const pct = totalTickets > 0 ? Math.round((item.count / totalTickets) * 100) : 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate('/tickets')}
                className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${item.tone}`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${item.dot}`} />
                    <span className="text-[11px] font-semibold truncate">{item.label}</span>
                  </div>
                  <div className="text-[10px] opacity-75 mt-0.5 pl-3.5">{pct}% tổng phiếu</div>
                </div>
                <span className="text-base font-bold flex-shrink-0">{item.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Tổng Số Phiếu</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Ticket className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-slate-800">{totalTickets}</span>
            <div className="flex items-center text-xs text-emerald-600 font-medium mt-1">
              <TrendingUp className="w-3.5 h-3.5 mr-1" />
              <span>{newTicketsCount} phiếu mới chờ tiếp nhận</span>
            </div>
          </div>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Phiếu Đang Xử Lý</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-slate-800">{inProgressTickets}</span>
            <div className="flex items-center text-xs text-slate-500 font-medium mt-1">
              <span>{pendingTickets} phiếu chờ khách phản hồi</span>
            </div>
          </div>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Phiếu Khẩn Cấp / SLA</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-rose-600">{urgentTicketsCount}</span>
            <div className="flex items-center text-xs text-rose-600 font-medium mt-1">
              <AlertTriangle className="w-3.5 h-3.5 mr-1" />
              <span>
                {activeBreachedCount > 0
                  ? `${activeBreachedCount} phiếu đã quá hạn SLA`
                  : 'Cần theo dõi sát tiến độ SLA'}
              </span>
            </div>
          </div>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Phiếu Hoàn Thành</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-emerald-600">{resolvedTickets}</span>
            <div className="flex items-center text-xs text-emerald-600 font-medium mt-1">
              <span>Tỷ lệ hoàn thành: {resolutionRate}%</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Area Chart: Trend */}
        <Card
          title="Xu Hướng Tiếp Nhận & Giải Quyết (7 Ngày)"
          subtitle={
            isHistoricalWindow
              ? 'Thống kê thực tế theo 7 ngày hoạt động gần nhất của dữ liệu phiếu trên hệ thống'
              : 'Thống kê thời gian thực số lượng phiếu tạo mới và đã xử lý trong 7 ngày qua'
          }
          actions={
            <Badge variant="info" size="sm">
              <Layers className="w-3 h-3" />
              <span>Dữ liệu thực tế</span>
            </Badge>
          }
          className="lg:col-span-2"
        >
          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="colorCreated" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '8px',
                    border: 'none',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="created"
                  name="Tạo mới"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorCreated)"
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Đã xử lý"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorResolved)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Pie Chart: Categories */}
        <Card
          title="Phân Bổ Theo Danh Mục"
          subtitle="Tỷ lệ sự cố phát sinh theo lĩnh vực kỹ thuật"
        >
          {categoryData.length > 0 ? (
            <div className="h-72 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="45%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '11px',
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 w-full flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                <FolderTree className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700">
                Chưa có dữ liệu phân bổ danh mục
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Biểu đồ tỷ lệ danh mục kỹ thuật sẽ tự động cập nhật ngay khi có phiếu hỗ trợ mới trên hệ thống.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={Plus}
                onClick={() => navigate('/tickets/new')}
                className="mt-4"
              >
                Tạo phiếu đầu tiên
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Urgent Tickets Priority Table */}
      <Card
        title="Phiếu Cần Can Thiệp Khẩn Cấp / Sắp Vi Phạm SLA"
        subtitle="Danh sách các phiếu ưu tiên cao hoặc có nguy cơ trễ hạn cam kết"
        actions={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate('/tickets')}
            className="text-xs text-primary-600 font-semibold"
          >
            Xem tất cả
            <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Mã Phiếu</th>
                <th className="py-2.5 px-3">Tiêu Đề</th>
                <th className="py-2.5 px-3">Danh Mục</th>
                <th className="py-2.5 px-3">Độ Ưu Tiên</th>
                <th className="py-2.5 px-3">Người Phụ Trách</th>
                <th className="py-2.5 px-3">Thời Hạn SLA</th>
                <th className="py-2.5 px-3 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {urgentTickets.length > 0 ? (
                urgentTickets.map((tik) => (
                  <tr key={tik.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3 font-semibold text-primary-600">{tik.id}</td>
                    <td className="py-3 px-3 font-medium text-slate-800 max-w-xs truncate">{tik.title}</td>
                    <td className="py-3 px-3">{tik.category}</td>
                    <td className="py-3 px-3">
                      <Badge variant={tik.priority === 'URGENT' ? 'danger' : 'warning'} dot>
                        {tik.priority}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      {tik.assignee ? (
                        <span className="text-slate-800">{tik.assignee}</span>
                      ) : (
                        <span className="text-slate-400 italic">Chưa gán</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`font-semibold ${
                          tik.isBreached ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      >
                        {tik.slaRemaining || tik.slaResolution || 'Còn hạn'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/tickets/${tik.id}`)}
                      >
                        Chi tiết
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-slate-400 italic">
                    Không có phiếu khẩn cấp hoặc vi phạm SLA nào cần xử lý.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
