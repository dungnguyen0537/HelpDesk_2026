import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const INITIAL_DEPARTMENTS = [
  {
    id: 1,
    code: 'IT_OPS',
    name: 'IT Operations & Hạ Tầng Mạng',
    manager: 'Lê Văn Cường',
    membersCount: 8,
    categoriesCount: 3,
    description: 'Chịu trách nhiệm máy chủ, hệ thống mạng LAN/Wifi, máy in và bảo trì máy trạm người dùng.',
    isActive: true,
  },
  {
    id: 2,
    code: 'ERP_DEV',
    name: 'Phát Triển Phần Mềm & ERP',
    manager: 'Trần Thị Bích',
    membersCount: 12,
    categoriesCount: 1,
    description: 'Phát triển và bảo trì phần mềm nội bộ, hệ thống kế toán MISA, ERP SAP và cơ sở dữ liệu.',
    isActive: true,
  },
  {
    id: 3,
    code: 'ADMIN_HR',
    name: 'Hành Chính & Nhân Sự (HR)',
    manager: 'Phạm Thị Lan',
    membersCount: 5,
    categoriesCount: 1,
    description: 'Tiếp nhận yêu cầu thẻ xe, trang thiết bị văn phòng phẩm, chế độ phúc lợi và tài sản hành chính.',
    isActive: true,
  },
  {
    id: 4,
    code: 'FIN_ACC',
    name: 'Kế Toán & Tài Chính',
    manager: 'Đặng Tuấn Anh',
    membersCount: 6,
    categoriesCount: 0,
    description: 'Thanh toán hóa đơn, đối soát chi phí, hoàn ứng và hồ sơ chứng từ công tác.',
    isActive: true,
  },
];

export const INITIAL_CATEGORIES = [
  {
    id: 1,
    code: 'CAT_NET',
    name: 'Mạng LAN, Wi-Fi & VPN',
    departmentId: 1,
    departmentName: 'IT Operations & Hạ Tầng Mạng',
    defaultPriority: 'HIGH',
    slaHours: '2 giờ',
    description: 'Mất kết nối mạng dây, chập chờn wifi, lỗi chứng thư số VPN FortiClient.',
    isActive: true,
  },
  {
    id: 2,
    code: 'CAT_HW',
    name: 'Phần Cứng & Thiết Bị Văn Phòng',
    departmentId: 1,
    departmentName: 'IT Operations & Hạ Tầng Mạng',
    defaultPriority: 'MEDIUM',
    slaHours: '4 giờ',
    description: 'Máy tính bàn không lên nguồn, màn hình sọc, máy in kẹt giấy hoặc hết mực.',
    isActive: true,
  },
  {
    id: 3,
    code: 'CAT_AUTH',
    name: 'Tài Khoản & Reset Mật Khẩu',
    departmentId: 1,
    departmentName: 'IT Operations & Hạ Tầng Mạng',
    defaultPriority: 'URGENT',
    slaHours: '1 giờ',
    description: 'Khóa tài khoản Windows AD, quên mật khẩu email Outlook, cấp tài khoản cho nhân sự mới.',
    isActive: true,
  },
  {
    id: 4,
    code: 'CAT_ERP',
    name: 'Lỗi Phần Mềm ERP & Kế Toán',
    departmentId: 2,
    departmentName: 'Phát Triển Phần Mềm & ERP',
    defaultPriority: 'HIGH',
    slaHours: '3 giờ',
    description: 'Lỗi xuất hóa đơn điện tử, sai số liệu báo cáo tài chính, phân quyền sai phân hệ.',
    isActive: true,
  },
  {
    id: 5,
    code: 'CAT_ASSET',
    name: 'Bàn Giao & Mượn Thiết Bị',
    departmentId: 3,
    departmentName: 'Hành Chính & Nhân Sự (HR)',
    defaultPriority: 'LOW',
    slaHours: '8 giờ',
    description: 'Đăng ký mượn máy chiếu cuộc họp, cấp bàn ghế mới, đăng ký thẻ từ ra vào tòa nhà.',
    isActive: true,
  },
];

export const INITIAL_SLA_POLICIES = [
  {
    id: 1,
    name: 'Chính Sách Khẩn Cấp P1 (Urgent Outage)',
    priority: 'URGENT',
    priorityColor: 'bg-rose-50 text-rose-700 border-rose-200',
    firstResponseMinutes: 15,
    resolutionMinutes: 120,
    escalationThreshold: '15% thời gian còn lại (18 phút)',
    applicableCategory: 'Toàn bộ sự cố sập mạng, lỗi máy chủ, hỏng thiết bị lõi',
    targetCompliance: '99.5%',
    actualCompliance: '98.8%',
    isActive: true,
  },
  {
    id: 2,
    name: 'Chính Sách Ưu Tiên Cao P2 (High Critical)',
    priority: 'HIGH',
    priorityColor: 'bg-amber-50 text-amber-700 border-amber-200',
    firstResponseMinutes: 30,
    resolutionMinutes: 240,
    escalationThreshold: '20% thời gian còn lại (48 phút)',
    applicableCategory: 'Lỗi phần mềm ERP kế toán, hỏng máy trạm nhân viên chủ chốt',
    targetCompliance: '98.0%',
    actualCompliance: '99.1%',
    isActive: true,
  },
  {
    id: 3,
    name: 'Chính Sách Bình Thường P3 (Standard Medium)',
    priority: 'MEDIUM',
    priorityColor: 'bg-blue-50 text-blue-700 border-blue-200',
    firstResponseMinutes: 60,
    resolutionMinutes: 480,
    escalationThreshold: '25% thời gian còn lại (2 giờ)',
    applicableCategory: 'Phần mềm chạy chậm, xin cấp quyền truy cập tài liệu dùng chung',
    targetCompliance: '95.0%',
    actualCompliance: '97.4%',
    isActive: true,
  },
  {
    id: 4,
    name: 'Chính Sách Tiêu Chuẩn P4 (Low Support)',
    priority: 'LOW',
    priorityColor: 'bg-slate-50 text-slate-700 border-slate-200',
    firstResponseMinutes: 120,
    resolutionMinutes: 1440,
    escalationThreshold: '30% thời gian còn lại (7.2 giờ)',
    applicableCategory: 'Cài đặt phần mềm mới, mượn thiết bị máy chiếu, khảo sát ý kiến',
    targetCompliance: '95.0%',
    actualCompliance: '98.9%',
    isActive: true,
  },
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 1,
    ticketId: 'TIK-2026-0041',
    title: 'Phiếu TIK-2026-0041 có bình luận mới',
    type: 'comment',
    isRead: false,
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  },
  {
    id: 2,
    ticketId: 'TIK-2026-0039',
    title: 'Cảnh báo: TIK-2026-0039 sắp vi phạm SLA',
    type: 'sla_warning',
    isRead: false,
    createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
  },
];

const PRIORITY_COLOR_MAP = {
  URGENT: 'bg-rose-50 text-rose-700 border-rose-200',
  HIGH: 'bg-amber-50 text-amber-700 border-amber-200',
  MEDIUM: 'bg-blue-50 text-blue-700 border-blue-200',
  LOW: 'bg-slate-50 text-slate-700 border-slate-200',
};

export const useAdminStore = create(
  persist(
    (set, get) => ({
      departments: INITIAL_DEPARTMENTS,
      categories: INITIAL_CATEGORIES,
      slaPolicies: INITIAL_SLA_POLICIES,
      notifications: INITIAL_NOTIFICATIONS,

      // Departments CRUD
      addDepartment: (deptData = {}) => {
        const newDept = {
          id: Date.now(),
          code: String(deptData.code || '').trim().toUpperCase(),
          name: String(deptData.name || '').trim(),
          manager: String(deptData.manager || '').trim() || 'Chưa phân công',
          membersCount: 1,
          categoriesCount: 0,
          description: String(deptData.description || '').trim() || 'Chưa có mô tả',
          isActive: true,
        };
        set((state) => ({ departments: [newDept, ...state.departments] }));
        return newDept;
      },

      updateDepartment: (id, fields = {}) => {
        set((state) => {
          let updatedDeptName = null;
          let prevDeptName = null;

          const departments = state.departments.map((d) => {
            if (String(d.id) !== String(id)) return d;
            prevDeptName = d.name;
            const nextName =
              fields.name !== undefined ? String(fields.name || '').trim() || d.name : d.name;
            updatedDeptName = nextName;
            return {
              ...d,
              ...fields,
              code:
                fields.code !== undefined
                  ? String(fields.code || '').trim().toUpperCase() || d.code
                  : d.code,
              name: nextName,
              manager:
                fields.manager !== undefined
                  ? String(fields.manager || '').trim() || d.manager
                  : d.manager,
              description:
                fields.description !== undefined
                  ? String(fields.description || '').trim()
                  : d.description,
            };
          });

          const categories =
            updatedDeptName !== null
              ? state.categories.map((c) =>
                  String(c.departmentId) === String(id) ||
                  (c.departmentId == null && prevDeptName && c.departmentName === prevDeptName)
                    ? { ...c, departmentName: updatedDeptName }
                    : c
                )
              : state.categories;

          return { departments, categories };
        });
      },

      toggleDepartmentStatus: (id) => {
        set((state) => ({
          departments: state.departments.map((d) =>
            String(d.id) === String(id) ? { ...d, isActive: !d.isActive } : d
          ),
        }));
      },

      deleteDepartment: (id) => {
        set((state) => ({
          departments: state.departments.filter((d) => String(d.id) !== String(id)),
        }));
      },

      // Categories CRUD
      addCategory: (catData = {}) => {
        const deptObj = get().departments.find(
          (d) => String(d.id) === String(catData.departmentId)
        );
        const resolvedDeptId = deptObj ? deptObj.id : Number(catData.departmentId) || 1;
        const newCat = {
          id: Date.now(),
          code: String(catData.code || '').trim().toUpperCase(),
          name: String(catData.name || '').trim(),
          departmentId: resolvedDeptId,
          departmentName: deptObj ? deptObj.name : catData.departmentName || 'IT Operations & Hạ Tầng Mạng',
          defaultPriority: catData.defaultPriority || 'MEDIUM',
          slaHours: String(catData.slaHours || '4 giờ').trim() || '4 giờ',
          description: String(catData.description || '').trim() || 'Chưa có mô tả chi tiết',
          isActive: true,
        };
        set((state) => ({ categories: [newCat, ...state.categories] }));
        return newCat;
      },

      updateCategory: (id, fields = {}) => {
        set((state) => {
          const deptObj =
            fields.departmentId !== undefined
              ? state.departments.find((d) => String(d.id) === String(fields.departmentId))
              : null;

          return {
            categories: state.categories.map((c) => {
              if (String(c.id) !== String(id)) return c;
              const nextDeptId =
                fields.departmentId !== undefined
                  ? deptObj
                    ? deptObj.id
                    : Number(fields.departmentId) || c.departmentId
                  : c.departmentId;
              const fallbackDept = state.departments.find(
                (d) => String(d.id) === String(nextDeptId)
              );

              return {
                ...c,
                ...fields,
                code:
                  fields.code !== undefined
                    ? String(fields.code || '').trim().toUpperCase() || c.code
                    : c.code,
                name:
                  fields.name !== undefined ? String(fields.name || '').trim() || c.name : c.name,
                departmentId: nextDeptId,
                departmentName: deptObj
                  ? deptObj.name
                  : fallbackDept
                  ? fallbackDept.name
                  : c.departmentName,
                slaHours:
                  fields.slaHours !== undefined
                    ? String(fields.slaHours || '').trim() || c.slaHours
                    : c.slaHours,
                description:
                  fields.description !== undefined
                    ? String(fields.description || '').trim()
                    : c.description,
              };
            }),
          };
        });
      },

      toggleCategoryStatus: (id) => {
        set((state) => ({
          categories: state.categories.map((c) =>
            String(c.id) === String(id) ? { ...c, isActive: !c.isActive } : c
          ),
        }));
      },

      deleteCategory: (id) => {
        set((state) => ({
          categories: state.categories.filter((c) => String(c.id) !== String(id)),
        }));
      },

      // SLA Policies CRUD
      addSlaPolicy: (policyData = {}) => {
        const priority = policyData.priority || 'MEDIUM';
        const newPolicy = {
          id: Date.now(),
          name: String(policyData.name || '').trim(),
          priority,
          priorityColor: PRIORITY_COLOR_MAP[priority] || PRIORITY_COLOR_MAP.MEDIUM,
          firstResponseMinutes: Number(policyData.firstResponseMinutes) || 30,
          resolutionMinutes: Number(policyData.resolutionMinutes) || 240,
          escalationThreshold:
            String(policyData.escalationThreshold || '').trim() || '15% thời gian còn lại',
          applicableCategory:
            String(policyData.applicableCategory || '').trim() || 'Tất cả các loại sự cố',
          targetCompliance: '98.0%',
          actualCompliance: '100%',
          isActive: true,
        };
        set((state) => ({ slaPolicies: [...state.slaPolicies, newPolicy] }));
        return newPolicy;
      },

      updateSlaPolicy: (id, fields = {}) => {
        set((state) => ({
          slaPolicies: state.slaPolicies.map((p) => {
            if (String(p.id) !== String(id)) return p;
            const nextPriority = fields.priority || p.priority;
            return {
              ...p,
              ...fields,
              name:
                fields.name !== undefined ? String(fields.name || '').trim() || p.name : p.name,
              priority: nextPriority,
              priorityColor:
                fields.priorityColor ||
                (fields.priority ? PRIORITY_COLOR_MAP[nextPriority] : null) ||
                p.priorityColor,
              firstResponseMinutes:
                fields.firstResponseMinutes !== undefined
                  ? Number(fields.firstResponseMinutes) || p.firstResponseMinutes
                  : p.firstResponseMinutes,
              resolutionMinutes:
                fields.resolutionMinutes !== undefined
                  ? Number(fields.resolutionMinutes) || p.resolutionMinutes
                  : p.resolutionMinutes,
            };
          }),
        }));
      },

      toggleSlaPolicyStatus: (id) => {
        set((state) => ({
          slaPolicies: state.slaPolicies.map((p) =>
            String(p.id) === String(id) ? { ...p, isActive: !p.isActive } : p
          ),
        }));
      },

      // Notifications (UC16)
      addNotification: (notif = {}) => {
        const item = {
          id: Date.now() + Math.floor(Math.random() * 1000),
          ticketId: notif.ticketId || null,
          title: String(notif.title || '').trim(),
          type: notif.type || 'info',
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          notifications: [item, ...state.notifications].slice(0, 30),
        }));
      },

      markNotificationAsRead: (id) => {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            String(n.id) === String(id) ? { ...n, isRead: true } : n
          ),
        }));
      },

      markAllNotificationsAsRead: () => {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
        }));
      },
    }),
    {
      name: 'helpdesk_admin_store',
    }
  )
);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'helpdesk_admin_store' || e.key === null) {
      useAdminStore.persist.rehydrate();
    }
  });
}
