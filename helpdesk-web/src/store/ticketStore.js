import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useAdminStore } from './adminStore';
import { useAuthStore } from './authStore';
import { ticketApi } from '../api/ticketApi';
import { isBackendSession } from '../api/axiosClient';
import { publishCrossTabTicketEvent } from '../services/ticketRealtimeClient';
import { formatTicketCommentContent } from '../utils/formatters';

// 8 Realistic Seed Tickets for HelpDesk Management System
export const initialTickets = [
  {
    id: 'TIK-2026-0041',
    title: 'Mất kết nối Switch tầng 3 tòa nhà trung tâm',
    department: 'IT Operations & Mạng',
    category: 'Hạ tầng Mạng & Wifi',
    creator: 'Nguyễn Thu Trang (Marketing)',
    creatorEmail: 'trang.nt@doanhnghiep.vn',
    creatorUsername: 'customer',
    assignee: 'Lê Văn Cường',
    assignedTo: 'Lê Văn Cường (Senior Network)',
    status: 'IN_PROGRESS',
    priority: 'URGENT',
    createdAt: '2026-09-27T08:30:00Z',
    updatedAt: '2026-09-27T08:45:00Z',
    slaResolution: 'Còn 14 phút',
    slaRemaining: 'Còn 14 phút',
    slaNotice: 'Cam kết SLA: Phản hồi trong 15p - Hoàn thành trong 2h',
    isBreached: false,
    description:
      'Toàn bộ phòng Marketing tầng 3 mất mạng dây từ lúc 13h55. Đèn trên các cổng Switch nhấp nháy đỏ liên tục. Các máy trạm bị ngắt kết nối vào hệ thống ERP và không thể in tài liệu hợp đồng gấp gửi đối tác.',
    location: 'Tòa nhà trung tâm, Tầng 3',
    phone: '0912.345.678',
    attachments: [{ name: 'switch_error_light.jpg', size: '1.4 MB' }],
    comments: [
      {
        id: 1,
        author: 'Nguyễn Thu Trang',
        role: 'CUSTOMER',
        time: '14:00 (2 giờ trước)',
        createdAt: '2026-09-27T07:00:00Z',
        content:
          'Chào IT, hiện tại cả dãy phòng Marketing tầng 3 đều không thể truy cập mạng LAN nội bộ và máy in mạng.',
        isInternal: false,
      },
      {
        id: 2,
        author: 'Lê Văn Cường',
        role: 'AGENT',
        time: '14:15 (1 giờ 45 phút trước)',
        createdAt: '2026-09-27T07:15:00Z',
        content:
          'Ghi chú kỹ thuật: Đã kiểm tra cổng switch SW-FL03-01 có dấu hiệu loopback hoặc mất nguồn PoE.',
        isInternal: true,
      },
      {
        id: 3,
        author: 'Lê Văn Cường',
        role: 'AGENT',
        time: '14:20 (1 giờ 40 phút trước)',
        createdAt: '2026-09-27T07:20:00Z',
        content:
          'Chào chị Trang, đội kỹ thuật đang trực tiếp lên phòng máy tầng 3 kiểm tra thiết bị Switch. Dự kiến khắc phục trong 30 phút.',
        isInternal: false,
      },
    ],
    history: [
      { id: 1, time: '14:00', date: '27/09/2026', content: 'Tạo phiếu hỗ trợ bởi Nguyễn Thu Trang', type: 'create' },
      { id: 2, time: '14:05', date: '27/09/2026', content: 'Hệ thống gán tự động cho Lê Văn Cường', type: 'assign' },
      { id: 3, time: '14:15', date: '27/09/2026', content: 'Chuyển trạng thái sang IN_PROGRESS', type: 'status' },
    ],
  },
  {
    id: 'TIK-2026-0040',
    title: 'Yêu cầu cấp tài khoản phần mềm kế toán MISA',
    department: 'Phần mềm Kế toán / ERP',
    category: 'Cấp quyền & Reset Mật khẩu',
    creator: 'Trần Văn Mạnh (Kế toán)',
    creatorEmail: 'manh.tv@doanhnghiep.vn',
    creatorUsername: 'manh.tv',
    assignee: 'Phạm Thị Lan',
    assignedTo: 'Phạm Thị Lan (ERP Specialist)',
    status: 'RESOLVED',
    priority: 'MEDIUM',
    createdAt: '2026-09-26T14:15:00Z',
    updatedAt: '2026-09-26T16:30:00Z',
    slaResolution: 'Đạt SLA',
    slaRemaining: 'Đạt SLA',
    slaNotice: 'Đã xử lý đúng hạn cam kết SLA',
    isBreached: false,
    description:
      'Nhân viên mới cần cấp quyền vào phân hệ kho và bán hàng trên MISA SME 2026 để làm việc ca sáng.',
    location: 'Phòng Kế toán, Tầng 2',
    phone: '0908.123.456',
    attachments: [{ name: 'form_cap_quyen.pdf', size: '540 KB' }],
    comments: [
      {
        id: 1,
        author: 'Trần Văn Mạnh',
        role: 'CUSTOMER',
        time: 'Hôm qua',
        createdAt: '2026-09-26T14:15:00Z',
        content: 'Đã đính kèm phiếu đề xuất đã có chữ ký duyệt của Kế toán trưởng.',
        isInternal: false,
      },
      {
        id: 2,
        author: 'Phạm Thị Lan',
        role: 'AGENT',
        time: 'Hôm qua',
        createdAt: '2026-09-26T16:25:00Z',
        content:
          'Đã tạo tài khoản manh.tv và phân quyền nhóm Kế toán kho. Vui lòng kiểm tra email để nhận mật khẩu khởi tạo.',
        isInternal: false,
      },
    ],
    history: [
      { id: 1, time: '14:15', date: '26/09/2026', content: 'Tạo phiếu hỗ trợ bởi Trần Văn Mạnh', type: 'create' },
      { id: 2, time: '14:30', date: '26/09/2026', content: 'Phân công cho Phạm Thị Lan', type: 'assign' },
      { id: 3, time: '16:30', date: '26/09/2026', content: 'Chuyển trạng thái sang RESOLVED', type: 'status' },
    ],
  },
  {
    id: 'TIK-2026-0039',
    title: 'Lỗi phân quyền hệ thống thanh toán hóa đơn ERP',
    department: 'Phát triển Sản phẩm',
    category: 'Phần mềm & Hệ thống',
    creator: 'Đặng Tuấn Anh (Tài chính)',
    creatorEmail: 'anh.dt@company.com',
    assignee: 'Trần Thị Bích',
    assignedTo: 'Trần Thị Bích (System Admin)',
    status: 'ASSIGNED',
    priority: 'HIGH',
    createdAt: '2026-09-27T07:45:00Z',
    updatedAt: '2026-09-27T08:10:00Z',
    slaResolution: 'Còn 42 phút',
    slaRemaining: 'Còn 42 phút',
    slaNotice: 'Cam kết SLA: Phản hồi trong 30p - Hoàn thành trong 4h',
    isBreached: false,
    description:
      'Khi phê duyệt lệnh chuyển tiền thanh toán cho nhà cung cấp, hệ thống báo lỗi 403 Forbidden Access Violation.',
    location: 'Phòng Tài chính, Tầng 4',
    phone: '0977.888.999',
    attachments: [{ name: 'error_log_403.png', size: '820 KB' }],
    comments: [
      {
        id: 1,
        author: 'Đặng Tuấn Anh',
        role: 'CUSTOMER',
        time: '07:45 sáng nay',
        createdAt: '2026-09-27T07:45:00Z',
        content: 'Các lệnh chuyển tiền gấp cần duyệt trước 10h sáng.',
        isInternal: false,
      },
    ],
    history: [
      { id: 1, time: '07:45', date: '27/09/2026', content: 'Tạo phiếu hỗ trợ bởi Đặng Tuấn Anh', type: 'create' },
      { id: 2, time: '08:00', date: '27/09/2026', content: 'Phân công cho Trần Thị Bích', type: 'assign' },
    ],
  },
  {
    id: 'TIK-2026-0038',
    title: 'Không thể in tài liệu từ máy in tầng 2 qua Wifi',
    department: 'IT Operations & Mạng',
    category: 'Máy in & Thiết bị số',
    creator: 'Lê Mai Anh (Nhân sự)',
    creatorEmail: 'anh.lm@company.com',
    assignee: null,
    assignedTo: null,
    status: 'NEW',
    priority: 'MEDIUM',
    createdAt: '2026-09-27T09:10:00Z',
    updatedAt: '2026-09-27T09:10:00Z',
    slaResolution: 'Còn 1 giờ 15 phút',
    slaRemaining: 'Còn 1 giờ 15 phút',
    slaNotice: 'Cam kết SLA: Phản hồi trong 1h - Hoàn thành trong 8h',
    isBreached: false,
    description:
      'Máy in Canon LBP2900 trên mạng LAN văn phòng tầng 2 báo offline trên máy tính Windows mặc dù đèn nguồn vẫn sáng xanh.',
    location: 'Phòng Hành chính Nhân sự, Tầng 2',
    phone: '0933.444.555',
    attachments: [],
    comments: [],
    history: [
      { id: 1, time: '09:10', date: '27/09/2026', content: 'Tạo phiếu hỗ trợ bởi Lê Mai Anh', type: 'create' },
    ],
  },
  {
    id: 'TIK-2026-0035',
    title: 'Máy in hóa đơn xuất khẩu kẹt giấy không in được',
    department: 'Hành chính & Thiết bị VP',
    category: 'Máy in & Thiết bị số',
    creator: 'Hoàng Quốc Việt (Kho vận)',
    creatorEmail: 'viet.hq@company.com',
    assignee: null,
    assignedTo: null,
    status: 'NEW',
    priority: 'URGENT',
    createdAt: '2026-09-26T16:00:00Z',
    updatedAt: '2026-09-26T16:00:00Z',
    slaResolution: 'Quá hạn 2 giờ',
    slaRemaining: 'Quá hạn 2 giờ',
    slaNotice: 'Vi phạm SLA: Đã trễ hạn xử lý quy định',
    isBreached: true,
    description:
      'Máy in tem mã vạch Zebra ở kho hàng xuất khẩu bị kẹt trục lăn giấy, xe tải đang chờ lấy hàng xuất bến gấp.',
    location: 'Kho tổng Logistic, Khu B',
    phone: '0944.555.666',
    attachments: [{ name: 'zebra_printer_jam.jpg', size: '2.1 MB' }],
    comments: [],
    history: [
      { id: 1, time: '16:00', date: '26/09/2026', content: 'Tạo phiếu hỗ trợ bởi Hoàng Quốc Việt', type: 'create' },
    ],
  },
  {
    id: 'TIK-2026-0032',
    title: 'Màn hình máy tính Dell 24 inch tại bàn làm việc bị sọc ngang',
    department: 'IT Operations & Mạng',
    category: 'Phần cứng & Thiết bị',
    creator: 'Nguyễn Thu Trang (Marketing)',
    creatorEmail: 'trang.nt@doanhnghiep.vn',
    creatorUsername: 'customer',
    assignee: 'Trần Văn Bình',
    assignedTo: 'Trần Văn Bình (Kỹ Thuật Viên IT)',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    createdAt: '2026-09-27T06:15:00Z',
    updatedAt: '2026-09-27T06:45:00Z',
    slaResolution: 'Còn 35 phút',
    slaRemaining: 'Còn 35 phút',
    slaNotice: 'Cam kết SLA: Phản hồi trong 15p - Hoàn thành trong 2h',
    isBreached: false,
    description:
      'Màn hình Dell P2419H bị chớp nháy và xuất hiện các sọc ngang màu xanh lá cây khi mở các file đồ họa nặng.',
    location: 'Tòa nhà A, Tầng 3, Bàn Marketing 12',
    phone: '0912.345.678',
    attachments: [{ name: 'screen_glitch.png', size: '3.1 MB' }],
    comments: [
      {
        id: 1,
        author: 'Nguyễn Thu Trang',
        role: 'CUSTOMER',
        time: '06:15 sáng',
        createdAt: '2026-09-27T06:15:00Z',
        content: 'Đã thử cắm lại cáp HDMI nhưng vẫn bị hiện tượng tương tự.',
        isInternal: false,
      },
      {
        id: 2,
        author: 'Trần Văn Bình',
        role: 'AGENT',
        time: '06:40 sáng',
        createdAt: '2026-09-27T06:40:00Z',
        content: 'Kỹ thuật sẽ mang cáp DisplayPort và màn hình dự phòng lên thay thế kiểm tra.',
        isInternal: false,
      },
    ],
    history: [
      { id: 1, time: '06:15', date: '27/09/2026', content: 'Tạo phiếu hỗ trợ bởi Nguyễn Thu Trang', type: 'create' },
      { id: 2, time: '06:30', date: '27/09/2026', content: 'Phân công cho Trần Văn Bình', type: 'assign' },
      { id: 3, time: '06:45', date: '27/09/2026', content: 'Chuyển trạng thái sang IN_PROGRESS', type: 'status' },
    ],
  },
  {
    id: 'TIK-2026-0028',
    title: 'Xin cấp quyền truy cập thư mục Báo cáo Tài chính Q1/2026',
    department: 'Phần mềm Kế toán / ERP',
    category: 'Tài khoản & Phân quyền',
    creator: 'Đặng Tuấn Anh (Tài chính)',
    creatorEmail: 'anh.dt@company.com',
    assignee: 'Trần Văn Bình',
    assignedTo: 'Trần Văn Bình (Kỹ Thuật Viên IT)',
    status: 'RESOLVED',
    priority: 'MEDIUM',
    createdAt: '2026-09-25T09:00:00Z',
    updatedAt: '2026-09-25T16:30:00Z',
    slaResolution: 'Đạt SLA',
    slaRemaining: 'Đạt SLA',
    slaNotice: 'Đã xử lý đúng hạn cam kết SLA',
    isBreached: false,
    description:
      'Cần phân quyền Read/Write trên shared folder \\\\nas01\\Finance\\Reports\\2026 để tổng hợp báo cáo kiểm toán.',
    location: 'Tòa nhà A, Tầng 4',
    phone: '0977.888.999',
    attachments: [],
    comments: [
      {
        id: 1,
        author: 'Trần Văn Bình',
        role: 'AGENT',
        time: '2 ngày trước',
        createdAt: '2026-09-25T16:20:00Z',
        content: 'Đã thêm tài khoản vào Security Group Finance_Auditors trên Active Directory.',
        isInternal: false,
      },
    ],
    history: [
      { id: 1, time: '09:00', date: '25/09/2026', content: 'Tạo phiếu hỗ trợ bởi Đặng Tuấn Anh', type: 'create' },
      { id: 2, time: '16:30', date: '25/09/2026', content: 'Chuyển trạng thái sang RESOLVED', type: 'status' },
    ],
  },
  {
    id: 'TIK-2026-0021',
    title: 'Cài đặt phần mềm đọc file CAD và máy in văn phòng lầu 2',
    department: 'IT Operations & Mạng',
    category: 'Phần mềm & Hệ thống',
    creator: 'Trần Văn Mạnh (Kế toán)',
    creatorEmail: 'manh.tv@doanhnghiep.vn',
    creatorUsername: 'manh.tv',
    assignee: 'Trần Văn Bình',
    assignedTo: 'Trần Văn Bình (Kỹ Thuật Viên IT)',
    status: 'CLOSED',
    priority: 'LOW',
    createdAt: '2026-09-20T10:20:00Z',
    updatedAt: '2026-09-21T11:00:00Z',
    slaResolution: 'Đạt SLA',
    slaRemaining: 'Đạt SLA',
    slaNotice: 'Khách hàng đã đánh giá 5/5 sao',
    isBreached: false,
    description:
      'Hỗ trợ cài đặt phần mềm xem bản vẽ AutoCAD DWG TrueView và kết nối driver máy in đa chức năng.',
    location: 'Tòa nhà A, Tầng 2',
    phone: '0908.123.456',
    attachments: [],
    comments: [
      {
        id: 1,
        author: 'Trần Văn Bình',
        role: 'AGENT',
        time: 'Tuần trước',
        createdAt: '2026-09-21T10:45:00Z',
        content: 'Đã cài đặt xong phần mềm bản quyền miễn phí của Autodesk và in test thành công.',
        isInternal: false,
      },
    ],
    history: [
      { id: 1, time: '10:20', date: '20/09/2026', content: 'Tạo phiếu hỗ trợ bởi Trần Văn Mạnh', type: 'create' },
      { id: 2, time: '11:00', date: '21/09/2026', content: 'Chuyển trạng thái sang CLOSED', type: 'status' },
    ],
  },
];

// Helper to format current time for history
const getCurrentTimestamp = () => {
  const now = new Date();
  const time = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return { time, date, iso: now.toISOString() };
};

// Helper for Department resolution
const resolveDepartment = (dept) => {
  const map = {
    '1': 'IT Operations & Mạng',
    '2': 'Hành chính & Thiết bị VP',
    '3': 'Phần mềm Kế toán / ERP',
    '4': 'Phát triển Sản phẩm',
  };
  return map[dept] || dept || 'IT Operations & Mạng';
};

// Helper for Category resolution
const resolveCategory = (cat) => {
  const map = {
    '1': 'Phần cứng & Thiết bị',
    '2': 'Mạng LAN, Wi-Fi & VPN',
    '3': 'Phần mềm & Hệ thống',
    '4': 'Tài khoản & Phân quyền',
  };
  return map[cat] || cat || 'Hỗ trợ kỹ thuật';
};

// Priority Calculation Matrix according to University ITSM Specification (Section III.3)
// Impact: BROAD (Rộng), GROUP (Nhóm), PERSONAL (Cá nhân)
// Urgency: HIGH (Cao), MEDIUM (Trung bình), LOW (Thấp)
export const calculatePriorityMatrix = (impact = 'PERSONAL', urgency = 'MEDIUM') => {
  const imp = (impact || 'PERSONAL').toUpperCase();
  const urg = (urgency || 'MEDIUM').toUpperCase();

  if (imp === 'BROAD' || imp === 'WIDE' || imp === 'ALL') {
    if (urg === 'HIGH' || urg === 'URGENT') return 'URGENT'; // P1
    if (urg === 'MEDIUM') return 'HIGH'; // P2
    return 'MEDIUM'; // P3
  }
  if (imp === 'GROUP' || imp === 'ROOM') {
    if (urg === 'HIGH' || urg === 'URGENT') return 'HIGH'; // P2
    if (urg === 'MEDIUM') return 'MEDIUM'; // P3
    return 'LOW'; // P4
  }
  // PERSONAL / INDIVIDUAL
  if (urg === 'HIGH' || urg === 'URGENT') return 'MEDIUM'; // P3
  return 'LOW'; // P4
};

// Helper for Priority resolution
const resolvePriority = (p, impact, urgency) => {
  if (impact && urgency) {
    return calculatePriorityMatrix(impact, urgency);
  }
  const map = {
    '1': 'LOW',
    '2': 'MEDIUM',
    '3': 'HIGH',
    '4': 'URGENT',
    'P1': 'URGENT',
    'P2': 'HIGH',
    'P3': 'MEDIUM',
    'P4': 'LOW',
    'LOW': 'LOW',
    'MEDIUM': 'MEDIUM',
    'HIGH': 'HIGH',
    'URGENT': 'URGENT',
  };
  return map[p] || 'MEDIUM';
};

// SLA Calculation according to ITSM Specification
// P1: Phản hồi 15m, Giải quyết 4h
// P2: Phản hồi 30m, Giải quyết 8h làm việc
// P3: Phản hồi 2h làm việc, Giải quyết 3 ngày làm việc
// P4: Phản hồi 1 ngày làm việc, Giải quyết 5 ngày làm việc
const calculateSLA = (priority) => {
  switch (priority) {
    case 'URGENT': // P1
      return {
        priorityCode: 'P1',
        slaResolution: 'Còn 4 giờ',
        slaRemaining: 'Còn 4 giờ',
        slaNotice: 'Cam kết P1: Phản hồi trong 15p - Giải quyết trong 4h',
        firstResponseSLA: '15 phút',
        resolutionSLA: '4 giờ',
        eta: '15 - 30 phút',
      };
    case 'HIGH': // P2
      return {
        priorityCode: 'P2',
        slaResolution: 'Còn 8 giờ làm việc',
        slaRemaining: 'Còn 8 giờ làm việc',
        slaNotice: 'Cam kết P2: Phản hồi trong 30p - Giải quyết trong 8h làm việc',
        firstResponseSLA: '30 phút',
        resolutionSLA: '8 giờ làm việc',
        eta: '1 - 2 giờ',
      };
    case 'LOW': // P4
      return {
        priorityCode: 'P4',
        slaResolution: 'Còn 5 ngày làm việc',
        slaRemaining: 'Còn 5 ngày làm việc',
        slaNotice: 'Cam kết P4: Phản hồi trong 1 ngày - Giải quyết trong 5 ngày làm việc',
        firstResponseSLA: '1 ngày làm việc',
        resolutionSLA: '5 ngày làm việc',
        eta: 'Trong 5 ngày',
      };
    case 'MEDIUM': // P3
    default:
      return {
        priorityCode: 'P3',
        slaResolution: 'Còn 3 ngày làm việc',
        slaRemaining: 'Còn 3 ngày làm việc',
        slaNotice: 'Cam kết P3: Phản hồi trong 2h làm việc - Giải quyết trong 3 ngày làm việc',
        firstResponseSLA: '2 giờ làm việc',
        resolutionSLA: '3 ngày làm việc',
        eta: '2 - 4 giờ làm việc',
      };
  }
};

const PRIORITY_TO_BACKEND_ID = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
};

const mapBackendCommentToUi = (c) => ({
  id: c.id,
  backendId: c.id,
  author: c.user?.fullName || c.user?.username || 'Người dùng',
  authorId: c.user?.id ?? null,
  authorUsername: c.user?.username || '',
  role: c.user?.role || 'AGENT',
  time: c.createdAt
    ? new Date(c.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
  createdAt: c.createdAt || new Date().toISOString(),
  content: formatTicketCommentContent(c.content),
  isInternal: Boolean(c.isInternal),
  isOptimistic: false,
});

const upsertCommentDeduplicated = (existingComments = [], incoming) => {
  const safeList = Array.isArray(existingComments) ? [...existingComments] : [];
  if (!incoming) return safeList;

  // 1. Exact ID or backendId match
  const exactIdx = safeList.findIndex(
    (c) =>
      (incoming.backendId != null &&
        c.backendId != null &&
        String(c.backendId) === String(incoming.backendId)) ||
      String(c.id) === String(incoming.id)
  );
  if (exactIdx >= 0) {
    safeList[exactIdx] = {
      ...safeList[exactIdx],
      ...incoming,
      isOptimistic: false,
      attachments:
        incoming.attachments?.length
          ? incoming.attachments
          : safeList[exactIdx].attachments || [],
    };
    return safeList;
  }

  // 2. Match optimistic pending comment sent by this client
  const optIdx = safeList.findIndex(
    (c) =>
      c.isOptimistic &&
      c.content === incoming.content &&
      Boolean(c.isInternal) === Boolean(incoming.isInternal)
  );
  if (optIdx >= 0) {
    safeList[optIdx] = {
      ...safeList[optIdx],
      ...incoming,
      isOptimistic: false,
      attachments:
        incoming.attachments?.length
          ? incoming.attachments
          : safeList[optIdx].attachments || [],
    };
    return safeList;
  }

  safeList.push({
    ...incoming,
    attachments: Array.isArray(incoming.attachments) ? incoming.attachments : [],
  });
  return safeList;
};

const mapBackendTicketToUi = (bt) => {
  const priorityCode = bt.priority?.code || 'MEDIUM';
  const sla = calculateSLA(priorityCode);
  const isDone = bt.status === 'RESOLVED' || bt.status === 'CLOSED';
  const isCancelled = bt.status === 'CANCELLED';
  const isBreached = Boolean(bt.slaResolutionBreached || bt.slaResponseBreached);

  return {
    id: bt.ticketNumber || `TIK-${bt.id}`,
    backendId: bt.id,
    title: bt.title || 'Yêu cầu hỗ trợ',
    ticketType: 'INCIDENT',
    department: bt.department?.name || 'Phòng Hỗ trợ Kỹ thuật & Hạ tầng',
    departmentId: bt.department?.id || null,
    category: bt.category?.name || 'Hỗ trợ kỹ thuật',
    categoryId: bt.category?.id || null,
    creator: bt.creator?.fullName || bt.creator?.username || 'Người dùng',
    creatorId: bt.creator?.id || null,
    creatorEmail: bt.creator?.email || '',
    creatorUsername: bt.creator?.username || '',
    requester: bt.creator?.fullName || bt.creator?.username || 'Người dùng',
    assignee: bt.assignee?.fullName || null,
    assigneeId: bt.assignee?.id || null,
    assignedTo: bt.assignee?.fullName || null,
    status: bt.status === 'PENDING' ? 'WAITING_USER' : (bt.status || 'NEW'),
    priority: priorityCode,
    priorityCode: sla.priorityCode,
    createdAt: bt.createdAt || new Date().toISOString(),
    updatedAt: bt.updatedAt || bt.createdAt || new Date().toISOString(),
    slaResolution: isCancelled ? 'Đã hủy' : isDone ? 'Đạt SLA' : isBreached ? 'Quá hạn SLA' : sla.slaResolution,
    slaRemaining: isCancelled ? 'Đã hủy' : isDone ? 'Đạt SLA' : isBreached ? 'Quá hạn SLA' : sla.slaRemaining,
    slaNotice: sla.slaNotice,
    firstResponseSLA: sla.firstResponseSLA,
    resolutionSLA: sla.resolutionSLA,
    eta: sla.eta,
    isBreached,
    reopenCount: 0,
    resolutionReason: '',
    solutionText: '',
    rating: null,
    feedback: '',
    description: bt.description || '',
    location: 'Văn phòng làm việc',
    phone: bt.creator?.phoneNumber || '',
    attachments: [],
    comments: [],
    history: [
      {
        id: bt.id || Date.now(),
        time: bt.createdAt ? new Date(bt.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '',
        date: bt.createdAt ? new Date(bt.createdAt).toLocaleDateString('vi-VN') : '',
        content: `Phiếu được đồng bộ từ hệ thống (${bt.creator?.fullName || 'Người dùng'})`,
        type: 'create',
      },
    ],
  };
};

const ticketMutationChains = new Map();
const activeMutationCounts = new Map();
const lastMutationCompletedAt = new Map();

const getTicketMutationKeys = (ticket) => {
  const keys = [];
  if (ticket?.id) keys.push(`id:${ticket.id}`);
  if (ticket?.backendId != null) keys.push(`bid:${ticket.backendId}`);
  return keys;
};

const isTicketProtectedFromStaleGet = (ticket, requestStartedAt) => {
  const keys = getTicketMutationKeys(ticket);
  for (const key of keys) {
    if ((activeMutationCounts.get(key) || 0) > 0) return true;
    const completedAt = lastMutationCompletedAt.get(key) || 0;
    if (completedAt > 0 && (completedAt >= requestStartedAt || Date.now() - completedAt < 1800)) {
      return true;
    }
  }
  return false;
};

const enqueueTicketBackendMutation = (ticket, runMutation) => {
  const keys = getTicketMutationKeys(ticket);
  const primaryKey = keys[0] || `id:${Date.now()}`;
  keys.forEach((k) => {
    activeMutationCounts.set(k, (activeMutationCounts.get(k) || 0) + 1);
  });

  const previousChain = ticketMutationChains.get(primaryKey) || Promise.resolve();
  const nextPromise = previousChain
    .catch(() => {})
    .then(() => runMutation())
    .finally(() => {
      const doneAt = Date.now();
      keys.forEach((k) => {
        const remaining = Math.max(0, (activeMutationCounts.get(k) || 1) - 1);
        if (remaining === 0) {
          activeMutationCounts.delete(k);
        } else {
          activeMutationCounts.set(k, remaining);
        }
        lastMutationCompletedAt.set(k, doneAt);
      });
    });

  ticketMutationChains.set(primaryKey, nextPromise);
  return nextPromise;
};

const extractBackendErrorMessage = (err, fallbackMsg) => {
  const msg =
    err?.response?.data?.message ||
    err?.response?.data?.error ||
    (err?.response?.status === 403
      ? 'Thao tác bị từ chối theo quy định phân quyền vai trò (RBAC).'
      : null) ||
    err?.message;
  return msg && typeof msg === 'string' && !msg.includes('<!DOCTYPE') ? msg : fallbackMsg;
};

const isTicketAssignedToAgentUser = (ticket, currentUser) => {
  if (!ticket || !currentUser || currentUser.role !== 'AGENT') return false;
  const uid = currentUser.backendId ?? currentUser.id;
  if (
    ticket.assigneeId != null &&
    uid != null &&
    (!isBackendSession() || ticket.backendId != null) &&
    Number(ticket.assigneeId) === Number(uid)
  ) {
    return true;
  }
  const agentBaseName = String(currentUser.fullName || '').split('(')[0].toLowerCase().trim();
  const tAssigneeBase = String(ticket.assignee || ticket.assignedTo || '')
    .split('(')[0]
    .toLowerCase()
    .trim();
  return Boolean(agentBaseName && tAssigneeBase && agentBaseName === tAssigneeBase);
};

export const useTicketStore = create(
  persist(
    (set, get) => {
      const reconcileAuthoritativeTicket = (ticketId, rawBackendResponse) => {
        const bt = rawBackendResponse?.data || rawBackendResponse;
        if (!bt || (!bt.id && !bt.ticketNumber)) return null;
        const mapped = mapBackendTicketToUi(bt);
        set((state) => ({
          tickets: state.tickets.map((t) => {
            if (t.id !== ticketId && String(t.backendId) !== String(mapped.backendId)) return t;
            return {
              ...t,
              status: mapped.status,
              priority: mapped.priority,
              priorityCode: mapped.priorityCode,
              assignee: mapped.assignee,
              assigneeId: mapped.assigneeId,
              assignedTo: mapped.assignedTo,
              slaResolution: mapped.slaResolution,
              slaRemaining: mapped.slaRemaining,
              slaNotice: mapped.slaNotice,
              isBreached: mapped.isBreached,
              updatedAt: mapped.updatedAt,
            };
          }),
        }));
        return mapped;
      };

      const rollbackTicketFromServerOrSnapshot = async (ticketId, backendId, snapshot) => {
        if (backendId && isBackendSession()) {
          try {
            const fresh = await ticketApi.getTicketById(backendId);
            if (reconcileAuthoritativeTicket(ticketId, fresh)) return;
          } catch {
            // Fall back to snapshot restore below
          }
        }
        if (snapshot) {
          set((state) => ({
            tickets: state.tickets.map((t) => (t.id === ticketId ? snapshot : t)),
          }));
        }
      };

      return {
      tickets: initialTickets,
      isSyncing: false,

      // Sync tickets from Backend PostgreSQL when authenticated with a real JWT
      fetchTickets: async () => {
        if (!isBackendSession()) return;
        const requestStartedAt = Date.now();
        set({ isSyncing: true });
        try {
          const res = await ticketApi.getTickets({ page: 0, size: 100 });
          const pageData = res?.data || res;
          const items = Array.isArray(pageData?.content)
            ? pageData.content
            : Array.isArray(pageData)
            ? pageData
            : [];

          const mapped = items.map(mapBackendTicketToUi);
          set((state) => {
            const safePrev = Array.isArray(state.tickets) ? state.tickets : [];
            const existingById = new Map(safePrev.map((t) => [t.id, t]));
            const mergedBackend = mapped.map((mt) => {
              const prev = existingById.get(mt.id);
              if (!prev) return mt;
              const protectLocalMeta = isTicketProtectedFromStaleGet(prev, requestStartedAt);
              return {
                ...prev,
                ...mt,
                ...(protectLocalMeta
                  ? {
                      status: prev.status,
                      priority: prev.priority,
                      priorityCode: prev.priorityCode,
                      assignee: prev.assignee,
                      assigneeId: prev.assigneeId,
                      assignedTo: prev.assignedTo,
                      slaResolution: prev.slaResolution,
                      slaRemaining: prev.slaRemaining,
                      slaNotice: prev.slaNotice,
                      isBreached: prev.isBreached,
                      updatedAt: prev.updatedAt,
                    }
                  : {}),
                comments: prev.comments?.length ? prev.comments : mt.comments,
                attachments: prev.attachments?.length ? prev.attachments : mt.attachments,
                history: prev.history?.length ? prev.history : mt.history,
                rating: prev.rating ?? mt.rating,
                feedback: prev.feedback || mt.feedback,
                resolutionReason: prev.resolutionReason || mt.resolutionReason,
                solutionText: prev.solutionText || mt.solutionText,
                reopenCount: prev.reopenCount ?? mt.reopenCount ?? 0,
                isEscalatedToManager: Boolean(prev.isEscalatedToManager || mt.isEscalatedToManager),
                cancellationReason: prev.cancellationReason || mt.cancellationReason || '',
              };
            });

            // Trong phiên backend thật, chỉ giữ dữ liệu đồng bộ từ PostgreSQL (không trộn seed mock cũ)
            return { tickets: mergedBackend };
          });
        } catch (err) {
          console.warn('Could not fetch tickets from backend, using local store:', err?.message);
        } finally {
          set({ isSyncing: false });
        }
      },

      // Sync comments for a specific ticket from Backend PostgreSQL
      fetchTicketComments: async (ticketId) => {
        if (!isBackendSession()) return;
        const ticket = get().tickets.find(
          (t) => t.id === ticketId || (t.backendId && String(t.backendId) === String(ticketId))
        );
        if (!ticket?.backendId) return;

        try {
          const res = await ticketApi.getComments(ticket.backendId);
          const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
          const mappedComments = list.map(mapBackendCommentToUi);

          set((state) => ({
            tickets: state.tickets.map((t) => {
              if (t.id !== ticket.id) return t;
              const prevComments = Array.isArray(t.comments) ? t.comments : [];
              const mergedComments = mappedComments.map((mc) => {
                const prevMatch = prevComments.find(
                  (pc) =>
                    String(pc.backendId || pc.id) === String(mc.id) ||
                    (pc.isOptimistic && pc.content === mc.content) ||
                    (pc.attachments?.length && pc.content === mc.content)
                );
                return prevMatch?.attachments?.length
                  ? { ...mc, attachments: prevMatch.attachments }
                  : { ...mc, attachments: [] };
              });
              // Preserve any in-flight optimistic comments not yet echoed by GET /comments
              const unsyncedOptimistic = prevComments.filter(
                (pc) =>
                  pc.isOptimistic &&
                  !mergedComments.some(
                    (mc) =>
                      mc.content === pc.content && Boolean(mc.isInternal) === Boolean(pc.isInternal)
                  )
              );
              const nextComments = [...mergedComments, ...unsyncedOptimistic];
              const sameFingerprint =
                prevComments.length === nextComments.length &&
                prevComments.every(
                  (pc, i) =>
                    String(pc.backendId || pc.id) ===
                      String(nextComments[i].backendId || nextComments[i].id) &&
                    pc.content === nextComments[i].content
                );
              if (sameFingerprint) return t;
              return { ...t, comments: nextComments };
            }),
          }));
        } catch (err) {
          console.warn('Could not fetch ticket comments from backend:', err?.message);
        }
      },

      // Silent single-ticket delta sync (updates state ONLY if ticket metadata or comments changed)
      syncSingleTicketRealtime: async (ticketId) => {
        if (!isBackendSession()) return;
        const ticket = get().tickets.find(
          (t) => t.id === ticketId || (t.backendId && String(t.backendId) === String(ticketId))
        );
        if (!ticket?.backendId) return;
        const requestStartedAt = Date.now();

        try {
          const [ticketRes, commentsRes] = await Promise.all([
            ticketApi.getTicketById(ticket.backendId).catch(() => null),
            ticketApi.getComments(ticket.backendId).catch(() => null),
          ]);

          const bt = ticketRes?.data || ticketRes;
          const mappedTicket = bt && (bt.id || bt.ticketNumber) ? mapBackendTicketToUi(bt) : null;
          const rawComments = Array.isArray(commentsRes?.data)
            ? commentsRes.data
            : Array.isArray(commentsRes)
            ? commentsRes
            : null;
          const mappedComments = rawComments ? rawComments.map(mapBackendCommentToUi) : null;

          if (!mappedTicket && !mappedComments) return;

          set((state) => {
            let changed = false;
            const nextTickets = state.tickets.map((t) => {
              if (t.id !== ticket.id) return t;

              let nextComments = Array.isArray(t.comments) ? t.comments : [];
              if (mappedComments) {
                const merged = mappedComments.map((mc) => {
                  const prevMatch = nextComments.find(
                    (pc) =>
                      String(pc.backendId || pc.id) === String(mc.id) ||
                      (pc.isOptimistic && pc.content === mc.content) ||
                      (pc.attachments?.length && pc.content === mc.content)
                  );
                  return prevMatch?.attachments?.length
                    ? { ...mc, attachments: prevMatch.attachments }
                    : { ...mc, attachments: [] };
                });
                const unsyncedOptimistic = nextComments.filter(
                  (pc) =>
                    pc.isOptimistic &&
                    !merged.some(
                      (mc) =>
                        mc.content === pc.content && Boolean(mc.isInternal) === Boolean(pc.isInternal)
                    )
                );
                const candidate = [...merged, ...unsyncedOptimistic];
                const commentsEqual =
                  nextComments.length === candidate.length &&
                  nextComments.every(
                    (pc, i) =>
                      String(pc.backendId || pc.id) ===
                        String(candidate[i].backendId || candidate[i].id) &&
                      pc.content === candidate[i].content
                  );
                if (!commentsEqual) {
                  nextComments = candidate;
                  changed = true;
                }
              }

              // Do NOT overwrite optimistic or newly committed ticket metadata with a stale pre-mutation GET
              if (mappedTicket && !isTicketProtectedFromStaleGet(t, requestStartedAt)) {
                const metaChanged =
                  t.status !== mappedTicket.status ||
                  t.priority !== mappedTicket.priority ||
                  (t.assignee || null) !== (mappedTicket.assignee || null) ||
                  Boolean(t.isBreached) !== Boolean(mappedTicket.isBreached);
                if (metaChanged) {
                  changed = true;
                  return {
                    ...t,
                    status: mappedTicket.status,
                    priority: mappedTicket.priority,
                    priorityCode: mappedTicket.priorityCode,
                    assignee: mappedTicket.assignee,
                    assigneeId: mappedTicket.assigneeId,
                    assignedTo: mappedTicket.assignedTo,
                    slaResolution: mappedTicket.slaResolution,
                    slaRemaining: mappedTicket.slaRemaining,
                    slaNotice: mappedTicket.slaNotice,
                    isBreached: mappedTicket.isBreached,
                    updatedAt: mappedTicket.updatedAt,
                    comments: nextComments,
                  };
                }
              }

              if (changed) {
                return { ...t, comments: nextComments };
              }
              return t;
            });

            return changed ? { tickets: nextTickets } : state;
          });
        } catch {
          // Silent background delta check
        }
      },

      // Apply incoming WebSocket, SSE, or BroadcastChannel realtime event immediately
      applyRealtimeEvent: (ticketId, event) => {
        if (!event) return;
        set((state) => ({
          tickets: state.tickets.map((t) => {
            const matches =
              t.id === ticketId ||
              (event.ticketNumber && t.id === event.ticketNumber) ||
              (t.backendId && event.ticketId && String(t.backendId) === String(event.ticketId));
            if (!matches) return t;

            if (event.eventType === 'COMMENT_ADDED' && event.comment) {
              const incoming = mapBackendCommentToUi(event.comment);
              return {
                ...t,
                comments: upsertCommentDeduplicated(t.comments, incoming),
                updatedAt: incoming.createdAt || t.updatedAt,
              };
            }

            if (event.eventType === 'LOCAL_COMMENT_ADDED' && event.comment) {
              return {
                ...t,
                status: event.nextStatus || t.status,
                comments: upsertCommentDeduplicated(t.comments, event.comment),
                updatedAt: event.comment.createdAt || t.updatedAt,
              };
            }

            if (event.eventType === 'TICKET_UPDATED' && event.ticket) {
              const mapped = mapBackendTicketToUi(event.ticket);
              return {
                ...t,
                status: mapped.status,
                priority: mapped.priority,
                priorityCode: mapped.priorityCode,
                assignee: mapped.assignee,
                assigneeId: mapped.assigneeId,
                assignedTo: mapped.assignedTo,
                slaResolution: mapped.slaResolution,
                slaRemaining: mapped.slaRemaining,
                slaNotice: mapped.slaNotice,
                isBreached: mapped.isBreached,
                updatedAt: mapped.updatedAt,
              };
            }

            if (event.eventType === 'LOCAL_TICKET_UPDATED' && event.patch) {
              return {
                ...t,
                ...event.patch,
              };
            }

            return t;
          }),
        }));
      },

      // Create ticket with real Backend PostgreSQL sync (falls back to local store if offline/mock)
      createTicketAsync: async (ticketData) => {
        const priorityIdMap = { '1': 'LOW', '2': 'MEDIUM', '3': 'HIGH', '4': 'URGENT' };
        const explicitPriority =
          ticketData.priority || (ticketData.priorityId ? priorityIdMap[String(ticketData.priorityId)] : null);
        const impact = ticketData.impact || 'PERSONAL';
        const urgency = ticketData.urgency || explicitPriority || 'MEDIUM';
        const resolvedPrio = ticketData.isClassroomEmergency
          ? 'URGENT'
          : explicitPriority
          ? resolvePriority(explicitPriority)
          : resolvePriority(null, impact, urgency);

        if (isBackendSession()) {
          try {
            const payload = {
              title: ticketData.title || 'Yêu cầu hỗ trợ kỹ thuật',
              description: ticketData.description || 'Không có mô tả',
              categoryId: Number(ticketData.categoryId || ticketData.category) || 1,
              priorityId: Number(ticketData.priorityId) || PRIORITY_TO_BACKEND_ID[resolvedPrio] || 2,
              departmentId: Number(ticketData.departmentId) || 1,
            };
            const res = await ticketApi.createTicket(payload);
            const bt = res?.data || res;
            if (bt && (bt.id || bt.ticketNumber)) {
              const uiTicket = {
                ...mapBackendTicketToUi(bt),
                location: ticketData.location || 'Văn phòng làm việc',
                phone: ticketData.phone || bt.creator?.phoneNumber || '',
                attachments: ticketData.attachments || [],
              };
              set((state) => ({
                tickets: [uiTicket, ...state.tickets.filter((t) => t.id !== uiTicket.id)],
              }));
              useAdminStore.getState().addNotification({
                ticketId: uiTicket.id,
                title: `Phiếu mới ${uiTicket.id}: ${uiTicket.title}`,
                type: 'new_ticket',
              });
              return uiTicket;
            }
          } catch (err) {
            if (err?.response) {
              throw new Error(err.response.data?.message || 'Không thể lưu phiếu lên máy chủ. Vui lòng thử lại.');
            }
            console.warn('Backend unreachable, falling back to local store:', err?.message);
          }
        }

        return get().createTicket(ticketData);
      },

      // Create a new ticket
      createTicket: (ticketData) => {
        const { time, date, iso } = getCurrentTimestamp();
        const priorityIdMap = {
          '1': 'LOW',
          '2': 'MEDIUM',
          '3': 'HIGH',
          '4': 'URGENT',
        };
        const explicitPriority =
          ticketData.priority || (ticketData.priorityId ? priorityIdMap[String(ticketData.priorityId)] : null);
        const impact = ticketData.impact || 'PERSONAL';
        const urgency = ticketData.urgency || explicitPriority || 'MEDIUM';
        const priority = ticketData.isClassroomEmergency
          ? 'URGENT' // Classroom Emergency elevated immediately to P1
          : explicitPriority
          ? resolvePriority(explicitPriority)
          : resolvePriority(null, impact, urgency);
        const sla = calculateSLA(priority);

        // Generate Ticket ID: HD-2026-XXXX
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        const generatedId = `HD-2026-00${randomNum}`;

        const newTicket = {
          id: generatedId,
          title: ticketData.title || 'Yêu cầu hỗ trợ kỹ thuật',
          ticketType: ticketData.ticketType || 'INCIDENT', // INCIDENT (Sự cố), SERVICE_REQUEST, QUESTION
          impact: impact,
          urgencyLevel: urgency,
          isClassroomEmergency: Boolean(ticketData.isClassroomEmergency),
          department: resolveDepartment(ticketData.department || ticketData.departmentId),
          category: resolveCategory(ticketData.category || ticketData.categoryId),
          creator: ticketData.creator || 'Người dùng hệ thống',
          creatorId: ticketData.creatorId ?? null,
          creatorEmail: ticketData.creatorEmail || '',
          creatorUsername: ticketData.creatorUsername || '',
          requester: ticketData.requester || ticketData.creator || 'Người dùng hệ thống',
          assignee: null,
          assignedTo: null,
          status: 'NEW',
          priority: priority,
          priorityCode: sla.priorityCode,
          createdAt: iso,
          updatedAt: iso,
          slaResolution: sla.slaResolution,
          slaRemaining: sla.slaRemaining,
          slaNotice: sla.slaNotice,
          firstResponseSLA: sla.firstResponseSLA,
          resolutionSLA: sla.resolutionSLA,
          eta: sla.eta,
          isBreached: false,
          reopenCount: 0,
          resolutionReason: '',
          solutionText: '',
          rating: null,
          feedback: '',
          description: ticketData.description || '',
          location: ticketData.location || 'Văn phòng làm việc',
          phone: ticketData.phone || '0912.345.678',
          attachments: ticketData.attachments || [],
          comments: [],
          history: [
            {
              id: Date.now(),
              time,
              date,
              content: `Tạo phiếu hỗ trợ bởi ${ticketData.creator || 'Người dùng'}`,
              type: 'create',
            },
          ],
        };

        set((state) => ({
          tickets: [newTicket, ...state.tickets],
        }));

        useAdminStore.getState().addNotification({
          ticketId: newTicket.id,
          title: `Phiếu mới ${newTicket.id}: ${newTicket.title}`,
          type: 'new_ticket',
        });

        return newTicket;
      },

      // Update ticket status (strictly blocks MANAGER/ADMIN; only assigned AGENT transitions IN_PROGRESS / WAITING_USER / RESOLVED)
      updateTicketStatus: (ticketId, newStatus) => {
        const currentUser = useAuthStore.getState()?.user;
        const currentRole = currentUser?.role;
        const target = get().tickets.find((t) => t.id === ticketId);

        if (currentRole === 'MANAGER' || currentRole === 'ADMIN') {
          return Promise.resolve({
            ok: false,
            error:
              'Quản lý và Quản trị viên không được bấm Tiếp nhận / Giải quyết phiếu — chỉ Kỹ thuật viên (AGENT) đang được gán mới được chuyển trạng thái xử lý.',
          });
        }

        if (currentRole === 'AGENT') {
          if (!['IN_PROGRESS', 'WAITING_USER', 'PENDING', 'RESOLVED'].includes(newStatus)) {
            return Promise.resolve({
              ok: false,
              error:
                'Kỹ thuật viên chỉ được chuyển trạng thái sang Đang xử lý (IN_PROGRESS), Chờ người dùng (PENDING) hoặc Đã giải quyết (RESOLVED).',
            });
          }
          if (!isTicketAssignedToAgentUser(target, currentUser)) {
            return Promise.resolve({
              ok: false,
              error:
                'Chỉ Kỹ thuật viên (AGENT) đang được phân công trực tiếp mới có quyền chuyển trạng thái phiếu này.',
            });
          }
        }

        const { time, date, iso } = getCurrentTimestamp();
        const targetHasAssignee = Boolean((target?.assignee || target?.assignedTo || '').trim());
        const requiresAssignee = [
          'ASSIGNED',
          'IN_PROGRESS',
          'WAITING_USER',
          'PENDING',
          'RESOLVED',
          'CLOSED',
        ].includes(newStatus);

        if (requiresAssignee && !targetHasAssignee) {
          return Promise.resolve({
            ok: false,
            error: 'Bắt buộc phải phân công người phụ trách trước khi tiếp nhận xử lý.',
          });
        }

        const snapshot = target ? { ...target } : null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            const isResolved = newStatus === 'RESOLVED' || newStatus === 'CLOSED';
            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `Chuyển trạng thái sang ${newStatus}`,
                type: 'status',
              },
            ];

            return {
              ...ticket,
              status: newStatus,
              updatedAt: iso,
              slaResolution: isResolved ? 'Đạt SLA' : ticket.slaResolution,
              slaRemaining: isResolved ? 'Đạt SLA' : ticket.slaRemaining,
              isBreached: isResolved ? false : ticket.isBreached,
              history: updatedHistory,
            };
          }),
        }));

        publishCrossTabTicketEvent({
          eventType: 'LOCAL_TICKET_UPDATED',
          ticketId,
          backendId: target?.backendId || null,
          patch: { status: newStatus, updatedAt: iso },
        });

        if (target?.backendId && isBackendSession()) {
          const backendStatus = newStatus === 'WAITING_USER' ? 'PENDING' : newStatus;
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.updateTicketStatus(target.backendId, backendStatus);
              const mapped = reconcileAuthoritativeTicket(ticketId, res);
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(
                  err,
                  'Không thể cập nhật trạng thái phiếu lên máy chủ. Vui lòng thử lại.'
                ),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Cancel ticket by creator before agent acceptance (FR03 / UC03 in Baocao_DA)
      cancelTicket: (ticketId, reason) => {
        const { time, date, iso } = getCurrentTimestamp();
        const target = get().tickets.find((t) => t.id === ticketId);
        const snapshot = target ? { ...target } : null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            // Only allow cancellation if not yet accepted/in-progress
            if (ticket.status !== 'NEW' && ticket.status !== 'ASSIGNED') {
              return ticket;
            }

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `Người dùng đã hủy yêu cầu hỗ trợ. Lý do: ${reason || 'Không còn nhu cầu hỗ trợ'}`,
                type: 'status',
              },
            ];

            return {
              ...ticket,
              status: 'CANCELLED',
              cancellationReason: reason || 'Người dùng đã hủy yêu cầu',
              updatedAt: iso,
              slaResolution: 'Đã hủy',
              slaRemaining: 'Đã hủy',
              isBreached: false,
              history: updatedHistory,
            };
          }),
        }));

        publishCrossTabTicketEvent({
          eventType: 'LOCAL_TICKET_UPDATED',
          ticketId,
          backendId: target?.backendId || null,
          patch: {
            status: 'CANCELLED',
            cancellationReason: reason || 'Người dùng đã hủy yêu cầu',
            updatedAt: iso,
          },
        });

        if (target?.backendId && isBackendSession()) {
          const cancelNote = [
            'Người dùng đã hủy ticket',
            `Lý do: ${(reason || 'Người dùng hủy phiếu').trim()}`,
          ].join('\n');
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.updateTicketStatus(
                target.backendId,
                'CANCELLED',
                cancelNote
              );
              const mapped = reconcileAuthoritativeTicket(ticketId, res);
              await get().fetchTicketComments(ticketId);
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(err, 'Không thể hủy phiếu trên máy chủ.'),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Assign technician (ONLY MANAGER can assign/unassign, and ONLY to AGENT accounts)
      assignTicket: (ticketId, assigneeName, assigneeId = null) => {
        const currentRole = useAuthStore.getState()?.user?.role;
        if (currentRole !== 'MANAGER') {
          return Promise.resolve({
            ok: false,
            error: 'Chỉ duy nhất Quản lý (MANAGER) mới có quyền phân công phiếu hỗ trợ.',
          });
        }
        const { time, date, iso } = getCurrentTimestamp();
        const cleanAssignee = (assigneeName || '').trim();
        const target = get().tickets.find((t) => t.id === ticketId);

        if (target && (target.status === 'CLOSED' || target.status === 'CANCELLED')) {
          return Promise.resolve({
            ok: false,
            error: 'Không thể thay đổi phân công cho phiếu đã đóng hoặc đã hủy.',
          });
        }

        if (!cleanAssignee && target?.status === 'RESOLVED') {
          return Promise.resolve({
            ok: false,
            error:
              'Phiếu đã giải quyết đang chờ người dùng nghiệm thu, chỉ có thể chuyển giao sang Kỹ thuật viên khác.',
          });
        }

        if (target?.backendId && isBackendSession() && cleanAssignee && !assigneeId) {
          return Promise.resolve({
            ok: false,
            error: 'Chưa tải được mã định danh nhân sự phụ trách từ máy chủ. Vui lòng thử lại.',
          });
        }

        const snapshot = target ? { ...target } : null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            if (!cleanAssignee) {
              const revertToNew = ['ASSIGNED', 'IN_PROGRESS', 'WAITING_USER'].includes(ticket.status);
              return {
                ...ticket,
                assignee: null,
                assigneeId: null,
                assignedTo: null,
                status: revertToNew ? 'NEW' : ticket.status,
                updatedAt: iso,
                history: [
                  ...(ticket.history || []),
                  {
                    id: Date.now(),
                    time,
                    date,
                    content: 'Hủy phân công kỹ thuật viên phụ trách',
                    type: 'assign',
                  },
                ],
              };
            }

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `Phân công kỹ thuật viên phụ trách: ${cleanAssignee}`,
                type: 'assign',
              },
            ];

            // Auto-advance status to ASSIGNED if previously NEW
            const nextStatus = ticket.status === 'NEW' ? 'ASSIGNED' : ticket.status;

            return {
              ...ticket,
              assignee: cleanAssignee,
              assigneeId: assigneeId || ticket.assigneeId || null,
              assignedTo: cleanAssignee,
              status: nextStatus,
              updatedAt: iso,
              history: updatedHistory,
            };
          }),
        }));

        publishCrossTabTicketEvent({
          eventType: 'LOCAL_TICKET_UPDATED',
          ticketId,
          backendId: target?.backendId || null,
          patch: cleanAssignee
            ? {
                assignee: cleanAssignee,
                assigneeId: assigneeId || target?.assigneeId || null,
                assignedTo: cleanAssignee,
                status: target?.status === 'NEW' ? 'ASSIGNED' : target?.status,
                updatedAt: iso,
              }
            : {
                assignee: null,
                assigneeId: null,
                assignedTo: null,
                status: ['ASSIGNED', 'IN_PROGRESS', 'WAITING_USER'].includes(target?.status)
                  ? 'NEW'
                  : target?.status,
                updatedAt: iso,
              },
        });

        if (cleanAssignee) {
          useAdminStore.getState().addNotification({
            ticketId,
            title: `Phiếu ${ticketId} đã được phân công cho ${cleanAssignee}`,
            type: 'assigned',
          });
        }

        if (target?.backendId && isBackendSession()) {
          const payloadAssigneeId = cleanAssignee && assigneeId ? Number(assigneeId) : null;
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.assignTicket(target.backendId, payloadAssigneeId);
              const mapped = reconcileAuthoritativeTicket(ticketId, res);
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(
                  err,
                  'Không thể lưu phân công người phụ trách lên máy chủ. Vui lòng thử lại.'
                ),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Update ticket priority & recalculate SLA (UC 2.6.5)
      updateTicketPriority: (ticketId, newPriority) => {
        const currentRole = useAuthStore.getState()?.user?.role;
        if (currentRole === 'CUSTOMER' || currentRole === 'AGENT') {
          return Promise.resolve({
            ok: false,
            error: 'Chỉ Quản lý hoặc Quản trị viên mới có quyền điều chỉnh mức độ ưu tiên.',
          });
        }
        const { time, date, iso } = getCurrentTimestamp();
        const resolved = resolvePriority(newPriority);
        const sla = calculateSLA(resolved);
        const target = get().tickets.find((t) => t.id === ticketId);
        const snapshot = target ? { ...target } : null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;
            if (ticket.priority === resolved) return ticket;

            const isDone = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
            const isCancelled = ticket.status === 'CANCELLED';

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `Cập nhật mức độ ưu tiên từ ${ticket.priority} sang ${resolved} (${sla.priorityCode})`,
                type: 'status',
              },
            ];

            return {
              ...ticket,
              priority: resolved,
              priorityCode: sla.priorityCode,
              slaResolution: isCancelled ? 'Đã hủy' : isDone ? 'Đạt SLA' : sla.slaResolution,
              slaRemaining: isCancelled ? 'Đã hủy' : isDone ? 'Đạt SLA' : sla.slaRemaining,
              slaNotice: sla.slaNotice,
              firstResponseSLA: sla.firstResponseSLA,
              resolutionSLA: sla.resolutionSLA,
              updatedAt: iso,
              history: updatedHistory,
            };
          }),
        }));

        if (target?.backendId && isBackendSession() && target.priority !== resolved) {
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.updateTicketPriority(target.backendId, resolved);
              const mapped = reconcileAuthoritativeTicket(ticketId, res);
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(err, 'Không thể cập nhật mức độ ưu tiên lên máy chủ.'),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Add comment to a ticket (supports UC05 / FR05 file & image attachments)
      addComment: (ticketId, comment) => {
        const { time, date, iso } = getCurrentTimestamp();
        const safeAttachments = Array.isArray(comment.attachments) ? comment.attachments : [];
        const safeContent =
          (comment.content && comment.content.trim()) ||
          (safeAttachments.length > 0
            ? `Đính kèm tệp tin: ${safeAttachments.map((f) => f.name).join(', ')}`
            : '');

        const localCommentId = Date.now();
        let createdCommentSnapshot = null;
        let computedNextStatus = null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            const isCustomer = comment.role === 'CUSTOMER';
            // Auto resume clock: If ticket was WAITING_USER and customer replies, switch back to IN_PROGRESS
            const nextStatus =
              ticket.status === 'WAITING_USER' && isCustomer ? 'IN_PROGRESS' : ticket.status;
            computedNextStatus = nextStatus;

            const newComment = {
              id: localCommentId,
              author: comment.author || 'Bạn (Quản Trị / Kỹ Thuật)',
              authorId: comment.authorId ?? null,
              authorUsername: comment.authorUsername || '',
              role: comment.role || 'AGENT',
              time,
              createdAt: iso,
              content: safeContent,
              isInternal: Boolean(comment.isInternal),
              attachments: safeAttachments,
              isOptimistic: Boolean(ticket.backendId && isBackendSession()),
            };
            createdCommentSnapshot = newComment;

            const attachmentNote =
              safeAttachments.length > 0 ? ` (đính kèm ${safeAttachments.length} tệp)` : '';

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `${comment.isInternal ? 'Thêm ghi chú nội bộ' : 'Thêm phản hồi'}${attachmentNote} bởi ${newComment.author}${
                  ticket.status === 'WAITING_USER' && isCustomer ? ' (Đã mở lại đồng hồ xử lý -> Đang xử lý)' : ''
                }`,
                type: 'comment',
                isInternal: Boolean(comment.isInternal),
              },
            ];

            return {
              ...ticket,
              status: nextStatus,
              updatedAt: iso,
              comments: [...(ticket.comments || []), newComment],
              history: updatedHistory,
            };
          }),
        }));
        if (!comment.isInternal) {
          useAdminStore.getState().addNotification({
            ticketId,
            title: `Phiếu ${ticketId} có phản hồi mới từ ${comment.author || 'Hệ thống'}`,
            type: 'comment',
          });
        }

        const target = get().tickets.find((t) => t.id === ticketId);
        if (createdCommentSnapshot) {
          publishCrossTabTicketEvent({
            eventType: 'LOCAL_COMMENT_ADDED',
            ticketId,
            backendId: target?.backendId || null,
            comment: createdCommentSnapshot,
            nextStatus: computedNextStatus,
          });
        }
        if (target?.backendId && isBackendSession() && safeContent) {
          ticketApi
            .addComment(target.backendId, {
              content: safeContent,
              isInternal: Boolean(comment.isInternal),
            })
            .then((res) => {
              const saved = res?.data || res;
              if (!saved?.id && !saved?.createdAt) return;
              const mappedSaved = mapBackendCommentToUi(saved);
              set((state) => ({
                tickets: state.tickets.map((t) => {
                  if (t.id !== ticketId) return t;
                  return {
                    ...t,
                    comments: upsertCommentDeduplicated(t.comments, mappedSaved),
                  };
                }),
              }));
            })
            .catch(() => {});
        }
      },

      // Resolve ticket with mandatory cause, solution, and strictly assigned AGENT only
      resolveTicket: (ticketId, resolutionReason, solutionText) => {
        const currentUser = useAuthStore.getState()?.user;
        const { time, date, iso } = getCurrentTimestamp();
        const target = get().tickets.find((t) => t.id === ticketId);
        if (!currentUser || currentUser.role !== 'AGENT' || !isTicketAssignedToAgentUser(target, currentUser)) {
          return Promise.resolve({
            ok: false,
            error:
              'Quản lý và Quản trị viên không được giải quyết phiếu — chỉ Kỹ thuật viên (AGENT) đang được gán mới được đánh dấu Đã giải quyết.',
          });
        }
        const targetHasAssignee = Boolean((target?.assignee || target?.assignedTo || '').trim());
        if (!targetHasAssignee) {
          return Promise.resolve({
            ok: false,
            error: 'Bắt buộc phải phân công người phụ trách trước khi đánh dấu giải quyết.',
          });
        }

        const snapshot = target ? { ...target } : null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `Đánh dấu đã giải quyết. Nguyên nhân: ${resolutionReason || 'Đã kiểm tra'}. Giải pháp: ${solutionText || 'Đã khắc phục'}`,
                type: 'status',
              },
            ];

            return {
              ...ticket,
              status: 'RESOLVED',
              resolutionReason: resolutionReason || ticket.resolutionReason,
              solutionText: solutionText || ticket.solutionText,
              updatedAt: iso,
              slaResolution: 'Đạt SLA',
              slaRemaining: 'Đạt SLA',
              isBreached: false,
              history: updatedHistory,
            };
          }),
        }));

        publishCrossTabTicketEvent({
          eventType: 'LOCAL_TICKET_UPDATED',
          ticketId,
          backendId: target?.backendId || null,
          patch: {
            status: 'RESOLVED',
            resolutionReason: resolutionReason || target?.resolutionReason || '',
            solutionText: solutionText || target?.solutionText || '',
            updatedAt: iso,
          },
        });

        if (target?.backendId && isBackendSession()) {
          const note = [
            'Đã hỗ trợ xử lý thành công',
            `Nguyên nhân: ${(resolutionReason || 'Đã kiểm tra').trim()}`,
            `Giải pháp: ${(solutionText || 'Đã khắc phục').trim()}`,
          ].join('\n');
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.updateTicketStatus(target.backendId, 'RESOLVED', note);
              const mapped = reconcileAuthoritativeTicket(ticketId, res);
              await get().fetchTicketComments(ticketId);
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(err, 'Không thể lưu kết quả xử lý lên máy chủ.'),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Customer Reopen Ticket (Max 2 times, on 3rd escalate to Manager)
      reopenTicket: (ticketId, reason) => {
        const { time, date, iso } = getCurrentTimestamp();
        const target = get().tickets.find((t) => t.id === ticketId);
        const snapshot = target ? { ...target } : null;
        const nextReopenCount = (target?.reopenCount || 0) + 1;
        const willEscalate = nextReopenCount >= 3;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            const currentReopenCount = (ticket.reopenCount || 0) + 1;
            const isEscalated = currentReopenCount >= 3;

            const contentLog = isEscalated
              ? `Khách hàng mở lại lần ${currentReopenCount}. Vượt giới hạn 2 lần! Hệ thống tự động chuyển lên Quản lý can thiệp. Lý do: ${reason}`
              : `Khách hàng mở lại phiếu lần ${currentReopenCount}/2. Lý do: ${reason}`;

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: contentLog,
                type: 'status',
              },
            ];

            return {
              ...ticket,
              status: 'IN_PROGRESS',
              reopenCount: currentReopenCount,
              priority: isEscalated ? 'URGENT' : ticket.priority,
              priorityCode: isEscalated ? 'P1' : ticket.priorityCode,
              isEscalatedToManager: isEscalated,
              updatedAt: iso,
              slaResolution: 'Đã tính lại hạn xử lý',
              slaRemaining: 'Đang theo dõi',
              history: updatedHistory,
            };
          }),
        }));

        if (willEscalate) {
          useAdminStore.getState().addNotification({
            ticketId,
            title: `Cảnh báo P1: Phiếu ${ticketId} mở lại lần ${nextReopenCount}, yêu cầu Quản lý can thiệp`,
            type: 'sla_warning',
          });
        }

        publishCrossTabTicketEvent({
          eventType: 'LOCAL_TICKET_UPDATED',
          ticketId,
          backendId: target?.backendId || null,
          patch: {
            status: 'IN_PROGRESS',
            reopenCount: nextReopenCount,
            isEscalatedToManager: willEscalate,
            updatedAt: iso,
          },
        });

        if (target?.backendId && isBackendSession()) {
          const reopenNote = [
            'Người dùng đã mở lại ticket',
            `Lý do: ${(reason || 'Cần kiểm tra bổ sung').trim()}`,
          ].join('\n');
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.updateTicketStatus(
                target.backendId,
                'IN_PROGRESS',
                reopenNote
              );
              let mapped = reconcileAuthoritativeTicket(ticketId, res);
              await get().fetchTicketComments(ticketId);
              if (willEscalate) {
                try {
                  const savedUser = JSON.parse(localStorage.getItem('helpdesk_user') || 'null');
                  if (savedUser?.role === 'ADMIN' || savedUser?.role === 'MANAGER') {
                    const prioRes = await ticketApi.updateTicketPriority(target.backendId, 'URGENT');
                    mapped = reconcileAuthoritativeTicket(ticketId, prioRes) || mapped;
                  }
                } catch {
                  // Ignore parse error; backend updateStatus escalates CUSTOMER 3rd reopen automatically
                }
              }
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(err, 'Không thể mở lại phiếu trên máy chủ.'),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Rate ticket and submit CSAT feedback
      rateTicket: (ticketId, rating, feedback) => {
        const { time, date, iso } = getCurrentTimestamp();
        const target = get().tickets.find((t) => t.id === ticketId);
        const snapshot = target ? { ...target } : null;

        set((state) => ({
          tickets: state.tickets.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;

            const updatedHistory = [
              ...(ticket.history || []),
              {
                id: Date.now(),
                time,
                date,
                content: `Khách hàng đánh giá chất lượng ${rating} sao: "${feedback || 'Không có nhận xét'}"`,
                type: 'rating',
              },
            ];

            return {
              ...ticket,
              status: 'CLOSED',
              rating: rating,
              feedback: feedback || '',
              updatedAt: iso,
              history: updatedHistory,
            };
          }),
        }));

        publishCrossTabTicketEvent({
          eventType: 'LOCAL_TICKET_UPDATED',
          ticketId,
          backendId: target?.backendId || null,
          patch: {
            status: 'CLOSED',
            rating,
            feedback: feedback || '',
            updatedAt: iso,
          },
        });

        if (target?.backendId && isBackendSession()) {
          const closeNote = [
            'Người dùng đã đóng ticket',
            `Đánh giá: ${rating}/5 sao — ${(feedback || 'Hài lòng').trim()}`,
          ].join('\n');
          return enqueueTicketBackendMutation(target, async () => {
            try {
              const res = await ticketApi.updateTicketStatus(
                target.backendId,
                'CLOSED',
                closeNote
              );
              const mapped = reconcileAuthoritativeTicket(ticketId, res);
              await get().fetchTicketComments(ticketId);
              return { ok: true, ticket: mapped };
            } catch (err) {
              await rollbackTicketFromServerOrSnapshot(ticketId, target.backendId, snapshot);
              return {
                ok: false,
                error: extractBackendErrorMessage(err, 'Không thể đóng phiếu trên máy chủ.'),
              };
            }
          });
        }

        return Promise.resolve({ ok: true });
      },

      // Reset tickets back to initial seed
      resetTickets: () => {
        set({ tickets: initialTickets });
      },

      // Filter tickets selector helper
      filterTickets: (filters = {}) => {
        const { tickets } = get();
        const { search = '', status = 'ALL', priority = 'ALL', department = 'ALL', tab = 'ALL' } = filters;

        return tickets.filter((ticket) => {
          // Search
          const matchesSearch =
            !search ||
            (ticket.id || '').toLowerCase().includes(search.toLowerCase()) ||
            (ticket.title || '').toLowerCase().includes(search.toLowerCase()) ||
            (ticket.creator && ticket.creator.toLowerCase().includes(search.toLowerCase())) ||
            (ticket.assignee && ticket.assignee.toLowerCase().includes(search.toLowerCase()));

          // Tab
          const matchesTab =
            tab === 'ALL'
              ? true
              : tab === 'UNASSIGNED'
              ? !ticket.assignee
              : tab === 'BREACHED'
              ? ticket.isBreached
              : tab === 'RESOLVED'
              ? ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
              : tab === 'ACTIVE'
              ? ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED'
              : true;

          // Status & Priority & Dept
          const matchesStatus = status === 'ALL' || ticket.status === status;
          const matchesPriority = priority === 'ALL' || ticket.priority === priority;
          const matchesDept = department === 'ALL' || ticket.department === department;

          return matchesSearch && matchesTab && matchesStatus && matchesPriority && matchesDept;
        });
      },
      };
    },
    {
      name: 'helpdesk_tickets_store',
    }
  )
);

// Cross-tab sync: keep tickets updated across tabs in the same browser automatically
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'helpdesk_tickets_store' || e.key === null) {
      useTicketStore.persist.rehydrate();
    }
  });
}
