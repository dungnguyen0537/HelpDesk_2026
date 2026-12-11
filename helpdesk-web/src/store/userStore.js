import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { userApi } from '../api/userApi';
import { isBackendSession } from '../api/axiosClient';

// Danh sách tài khoản nội bộ doanh nghiệp ban đầu chuẩn hóa
export const INITIAL_USERS = [
  {
    id: 1,
    employeeId: 'EMP-0001',
    fullName: 'Nguyễn Quang Dũng',
    username: 'admin',
    email: 'admin@doanhnghiep.vn',
    password: 'password123',
    role: 'ADMIN',
    department: 'IT Operations & Hạ Tầng Mạng',
    departmentId: 1,
    phone: '0901.234.567',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-01-15T08:00:00Z',
    lastLoginAt: '2026-10-13T08:30:00Z',
  },
  {
    id: 2,
    employeeId: 'EMP-0012',
    fullName: 'Lê Thị Cúc',
    username: 'manager',
    email: 'cuc.lt@doanhnghiep.vn',
    password: 'password123',
    role: 'MANAGER',
    department: 'IT Operations & Hạ Tầng Mạng',
    departmentId: 1,
    phone: '0902.345.678',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-02-01T08:00:00Z',
    lastLoginAt: '2026-10-12T14:15:00Z',
  },
  {
    id: 3,
    employeeId: 'EMP-0045',
    fullName: 'Lê Văn Cường',
    username: 'cuong.lv',
    email: 'cuong.lv@doanhnghiep.vn',
    password: 'password123',
    role: 'AGENT',
    department: 'IT Operations & Hạ Tầng Mạng',
    departmentId: 1,
    phone: '0903.456.789',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-02-10T08:00:00Z',
    lastLoginAt: '2026-10-13T07:45:00Z',
  },
  {
    id: 4,
    employeeId: 'EMP-0046',
    fullName: 'Trần Văn Bình',
    username: 'agent',
    email: 'binh.tv@doanhnghiep.vn',
    password: 'password123',
    role: 'AGENT',
    department: 'IT Operations & Hạ Tầng Mạng',
    departmentId: 1,
    phone: '0904.567.890',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-02-15T08:00:00Z',
    lastLoginAt: '2026-10-13T09:10:00Z',
  },
  {
    id: 5,
    employeeId: 'EMP-0088',
    fullName: 'Trần Thị Bích',
    username: 'bich.tt',
    email: 'bich.tt@doanhnghiep.vn',
    password: 'password123',
    role: 'AGENT',
    department: 'Phát Triển Phần Mềm & ERP',
    departmentId: 2,
    phone: '0905.678.901',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-03-01T08:00:00Z',
    lastLoginAt: '2026-10-11T16:20:00Z',
  },
  {
    id: 6,
    employeeId: 'EMP-0120',
    fullName: 'Nguyễn Thu Trang',
    username: 'customer',
    email: 'trang.nt@doanhnghiep.vn',
    password: 'password123',
    role: 'CUSTOMER',
    department: 'Marketing & Phát Triển Thị Trường',
    departmentId: 5,
    phone: '0912.345.678',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-03-15T08:00:00Z',
    lastLoginAt: '2026-10-13T10:00:00Z',
  },
  {
    id: 7,
    employeeId: 'EMP-0155',
    fullName: 'Trần Văn Mạnh',
    username: 'manh.tv',
    email: 'manh.tv@doanhnghiep.vn',
    password: 'password123',
    role: 'CUSTOMER',
    department: 'Kế Toán & Tài Chính',
    departmentId: 4,
    phone: '0908.123.456',
    avatar: '',
    isActive: true,
    approvalStatus: 'APPROVED',
    createdAt: '2026-04-01T08:00:00Z',
    lastLoginAt: '2026-10-10T11:30:00Z',
  },
  {
    id: 8,
    employeeId: 'EMP-0199',
    fullName: 'Hoàng Văn Khóa',
    username: 'khoa.hv',
    email: 'khoa.hv@doanhnghiep.vn',
    password: 'password123',
    role: 'CUSTOMER',
    department: 'Hành Chính & Nhân Sự (HR)',
    departmentId: 3,
    phone: '0977.112.233',
    avatar: '',
    isActive: false, // Tài khoản đã khóa
    approvalStatus: 'APPROVED',
    createdAt: '2026-04-10T08:00:00Z',
    lastLoginAt: '2026-08-20T09:00:00Z',
  },
  {
    id: 9,
    employeeId: 'EMP-0250',
    fullName: 'Đặng Tuấn Anh',
    username: 'anh.dt',
    email: 'anh.dt@doanhnghiep.vn',
    password: 'password123',
    role: 'CUSTOMER',
    department: 'Phát Triển Phần Mềm & ERP',
    departmentId: 2,
    phone: '0988.223.344',
    avatar: '',
    isActive: false, // Chưa kích hoạt
    approvalStatus: 'PENDING', // Đang chờ Admin/Manager duyệt
    createdAt: '2026-10-17T15:20:00Z',
    lastLoginAt: null,
  },
];

function mapBackendUsers(items, existingUsers = []) {
  return items.map((u) => {
    const uUsernameLower = String(u.username || '').trim().toLowerCase();
    const uEmailLower = String(u.email || '').trim().toLowerCase();
    const prev = existingUsers.find(
      (x) =>
        (x.backendId != null && String(x.backendId) === String(u.id)) ||
        (uUsernameLower && String(x.username || '').trim().toLowerCase() === uUsernameLower) ||
        (uEmailLower && String(x.email || '').trim().toLowerCase() === uEmailLower)
    );
    const isActive = Boolean(u.isActive);
    const approvalStatus = isActive
      ? 'APPROVED'
      : prev?.approvalStatus === 'APPROVED' ||
        prev?.approvalStatus === 'REJECTED' ||
        Boolean(u.lastLoginAt) ||
        Boolean(prev?.lastLoginAt) ||
        (u.role && u.role !== 'CUSTOMER')
      ? prev?.approvalStatus === 'REJECTED'
        ? 'REJECTED'
        : 'APPROVED'
      : 'PENDING';

    return {
      ...(prev || {}),
      id: u.id,
      backendId: u.id,
      employeeId: prev?.employeeId || `EMP-${String(u.id).padStart(4, '0')}`,
      fullName: u.fullName || u.username || prev?.fullName || '',
      username: u.username || prev?.username || '',
      email: u.email || prev?.email || '',
      role: u.role || prev?.role || 'CUSTOMER',
      department: u.departmentName || prev?.department || 'IT Operations & Hạ Tầng Mạng',
      departmentId: u.departmentId || prev?.departmentId || 1,
      phone: u.phoneNumber ?? prev?.phone ?? '',
      avatar: u.avatarUrl ?? prev?.avatar ?? '',
      isActive,
      approvalStatus,
      createdAt: u.createdAt || prev?.createdAt || new Date().toISOString(),
      lastLoginAt: u.lastLoginAt || prev?.lastLoginAt || null,
    };
  });
}

export const useUserStore = create(
  persist(
    (set, get) => ({
      users: INITIAL_USERS,

      // Xác thực đăng nhập thời gian thực
      authenticate: (usernameOrEmail, password) => {
        const { users } = get();
        const input = String(usernameOrEmail || '').trim().toLowerCase();

        if (!input) {
          return {
            success: false,
            message: 'Tài khoản hoặc email không tồn tại trong hệ thống doanh nghiệp.',
          };
        }

        const foundUser = users.find(
          (u) =>
            (u.username || '').toLowerCase() === input ||
            (u.email || '').toLowerCase() === input ||
            (u.employeeId && String(u.employeeId).toLowerCase() === input)
        );

        if (!foundUser) {
          return {
            success: false,
            message: 'Tài khoản hoặc email không tồn tại trong hệ thống doanh nghiệp.',
          };
        }

        if (foundUser.password !== password) {
          return {
            success: false,
            message: 'Mật khẩu không chính xác. Vui lòng kiểm tra lại.',
          };
        }

        // Kiểm tra trạng thái duyệt tài khoản
        if (foundUser.approvalStatus === 'PENDING') {
          return {
            success: false,
            message:
              'Tài khoản của bạn đang ở trạng thái CHỜ DUYỆT. Theo quy định bảo mật nội bộ, Quản trị viên (Admin) hoặc Trưởng bộ phận (Manager) cần phê duyệt trước khi bạn có thể đăng nhập.',
          };
        }

        if (foundUser.approvalStatus === 'REJECTED') {
          return {
            success: false,
            message:
              'Yêu cầu đăng ký tài khoản của bạn đã bị từ chối phê duyệt. Vui lòng liên hệ ban quản trị để được hỗ trợ.',
          };
        }

        if (!foundUser.isActive) {
          return {
            success: false,
            message: 'Tài khoản này hiện đang bị tạm khóa. Vui lòng liên hệ Quản trị viên IT.',
          };
        }

        // Cập nhật thời điểm đăng nhập gần nhất
        const nowIso = new Date().toISOString();
        set((state) => ({
          users: state.users.map((u) =>
            String(u.id) === String(foundUser.id) ? { ...u, lastLoginAt: nowIso } : u
          ),
        }));

        const safeUser = { ...foundUser, lastLoginAt: nowIso };
        delete safeUser.password;

        const token = `jwt-token-helpdesk-${safeUser.id}-${Date.now()}`;

        return {
          success: true,
          user: safeUser,
          token,
          message: 'Đăng nhập thành công.',
        };
      },

      // Tạo tài khoản nhân sự mới hoặc Đăng ký
      addUser: (userData = {}) => {
        const { users } = get();
        const emailLower = String(userData.email || '').trim().toLowerCase();
        const usernameLower = String(userData.username || '').trim().toLowerCase();
        const cleanFullName = String(userData.fullName || '').trim();

        // Kiểm tra trùng lặp email hoặc username
        if (emailLower && users.some((u) => (u.email || '').toLowerCase() === emailLower)) {
          return { success: false, message: 'Email này đã được sử dụng trong hệ thống.' };
        }
        if (usernameLower && users.some((u) => (u.username || '').toLowerCase() === usernameLower)) {
          return { success: false, message: 'Tên đăng nhập này đã tồn tại.' };
        }

        const numericIds = users.map((u) => Number(u.id)).filter((n) => Number.isFinite(n));
        const newId = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1;
        const employeeId = userData.employeeId || `EMP-${String(newId).padStart(4, '0')}`;

        // Quy tắc: Nếu tự đăng ký (isSelfRegister: true) -> Chờ duyệt (PENDING), chưa kích hoạt (isActive: false)
        // Nếu do Admin/Manager tạo trực tiếp từ bảng quản trị -> Đã duyệt (APPROVED), kích hoạt ngay
        const isSelf = !!userData.isSelfRegister;
        const approvalStatus = isSelf ? 'PENDING' : 'APPROVED';
        const isActive = isSelf ? false : (userData.isActive !== undefined ? userData.isActive : true);

        const newUser = {
          id: newId,
          backendId: userData.backendId || null,
          employeeId,
          fullName: cleanFullName,
          username: usernameLower,
          email: emailLower,
          password: userData.password || 'password123',
          role: userData.role || 'CUSTOMER',
          department: userData.department || 'Phòng Ban Chung',
          departmentId: userData.departmentId || 1,
          phone: userData.phone || userData.phoneNumber || '',
          avatar: '',
          isActive,
          approvalStatus,
          createdAt: new Date().toISOString(),
          lastLoginAt: null,
        };

        set((state) => ({
          users: [newUser, ...state.users],
        }));

        // Sync Admin-created users to Backend PostgreSQL
        if (!isSelf && isBackendSession()) {
          userApi
            .createUser({
              username: usernameLower,
              email: emailLower,
              password: userData.password || 'password123',
              fullName: cleanFullName,
              phoneNumber: userData.phone || userData.phoneNumber || '',
              role: userData.role || 'CUSTOMER',
              departmentId: Number(userData.departmentId) || 1,
            })
            .then((res) => {
              const createdBackendId = res?.data?.id || res?.id;
              if (createdBackendId) {
                set((state) => ({
                  users: state.users.map((u) =>
                    String(u.id) === String(newId) ? { ...u, backendId: createdBackendId } : u
                  ),
                }));
              }
            })
            .catch(() => {});
        }

        const safeUser = { ...newUser };
        delete safeUser.password;

        return {
          success: true,
          user: safeUser,
          message: isSelf
            ? 'Đăng ký thành công! Tài khoản đang chờ Quản trị viên (Admin) hoặc Trưởng bộ phận duyệt.'
            : 'Tạo tài khoản thành công.',
        };
      },

      // Phê duyệt tài khoản tự đăng ký (Admin hoặc Manager thực hiện)
      approveUser: (userId, approvedBy = 'Quản trị viên') => {
        const target = get().users.find((u) => String(u.id) === String(userId));
        set((state) => ({
          users: state.users.map((u) => {
            if (String(u.id) === String(userId)) {
              return {
                ...u,
                approvalStatus: 'APPROVED',
                isActive: true,
                approvedBy,
                approvedAt: new Date().toISOString(),
              };
            }
            return u;
          }),
        }));
        const backendTargetId =
          target?.backendId ??
          (typeof userId === 'number' || /^\d+$/.test(String(userId)) ? Number(userId) : null);
        if (isBackendSession() && backendTargetId != null) {
          userApi.updateUser(backendTargetId, { isActive: true }).catch(() => {});
        }
        return { success: true, message: 'Đã phê duyệt và kích hoạt tài khoản thành công.' };
      },

      // Đồng bộ danh sách nhân sự hỗ trợ đang hoạt động (dành cho AGENT / MANAGER / ADMIN)
      fetchAgents: async () => {
        if (!isBackendSession()) return [];
        try {
          const res = await userApi.getAgents();
          const rawData = res?.data || res;
          const items = Array.isArray(rawData?.content)
            ? rawData.content
            : Array.isArray(rawData)
            ? rawData
            : [];
          if (items.length > 0) {
            set((state) => {
              const mapped = mapBackendUsers(items, state.users);
              const mappedBackendIds = new Set(mapped.map((m) => String(m.backendId)));
              const mappedUsernames = new Set(
                mapped.map((m) => (m.username || '').toLowerCase()).filter(Boolean)
              );
              const remaining = state.users.filter(
                (u) =>
                  !(u.backendId != null && mappedBackendIds.has(String(u.backendId))) &&
                  !mappedUsernames.has((u.username || '').toLowerCase())
              );
              return { users: [...mapped, ...remaining] };
            });
          }
          return items;
        } catch (err) {
          console.warn('Could not fetch active agents from backend:', err?.message);
          return [];
        }
      },

      // Đồng bộ danh sách người dùng từ Backend PostgreSQL (Admin/Manager; fallback /users/agents khi 403 cho Agent)
      fetchUsers: async () => {
        if (!isBackendSession()) return;
        try {
          const res = await userApi.getUsers({ page: 0, size: 100 });
          const pageData = res?.data || res;
          const items = Array.isArray(pageData?.content)
            ? pageData.content
            : Array.isArray(pageData)
            ? pageData
            : [];
          if (items.length > 0) {
            set((state) => {
              const mapped = mapBackendUsers(items, state.users);
              const backendUsernames = new Set(
                mapped.map((m) => (m.username || '').toLowerCase()).filter(Boolean)
              );
              const localOnly = state.users.filter(
                (u) => !u.backendId && !backendUsernames.has((u.username || '').toLowerCase())
              );
              return { users: [...mapped, ...localOnly] };
            });
          }
        } catch (err) {
          if (err?.response?.status === 403) {
            await get().fetchAgents();
            return;
          }
          console.warn('Could not fetch users from backend:', err?.message);
        }
      },

      // Từ chối phê duyệt tài khoản tự đăng ký
      rejectUser: (userId, reason = 'Không đúng thông tin nhân sự') => {
        set((state) => ({
          users: state.users.map((u) => {
            if (String(u.id) === String(userId)) {
              return {
                ...u,
                approvalStatus: 'REJECTED',
                isActive: false,
                rejectionReason: reason,
                rejectedAt: new Date().toISOString(),
              };
            }
            return u;
          }),
        }));
        return { success: true, message: 'Đã từ chối phê duyệt tài khoản.' };
      },

      // Cập nhật thông tin tài khoản
      updateUser: (userId, updateData = {}) => {
        const target = get().users.find((u) => String(u.id) === String(userId));
        const cleanEmail =
          updateData.email !== undefined
            ? String(updateData.email || '').trim().toLowerCase()
            : undefined;
        set((state) => ({
          users: state.users.map((u) => {
            if (String(u.id) !== String(userId)) return u;
            return {
              ...u,
              ...updateData,
              fullName:
                updateData.fullName !== undefined
                  ? String(updateData.fullName || '').trim()
                  : u.fullName,
              email: cleanEmail || u.email,
              department: updateData.department || u.department,
              role: updateData.role || u.role,
              phone:
                updateData.phone !== undefined
                  ? String(updateData.phone || '').trim()
                  : updateData.phoneNumber !== undefined
                  ? String(updateData.phoneNumber || '').trim()
                  : u.phone,
            };
          }),
        }));
        if (isBackendSession() && target?.backendId) {
          userApi
            .updateUser(target.backendId, {
              fullName:
                updateData.fullName !== undefined
                  ? String(updateData.fullName || '').trim() || undefined
                  : undefined,
              email: cleanEmail || undefined,
              phoneNumber: updateData.phone ?? updateData.phoneNumber,
              role: updateData.role,
              isActive: updateData.isActive,
              departmentId: updateData.departmentId ? Number(updateData.departmentId) : undefined,
            })
            .catch(() => {});
        }
        return { success: true, message: 'Cập nhật tài khoản thành công.' };
      },

      // Khóa hoặc mở khóa tài khoản
      toggleUserStatus: (userId) => {
        const target = get().users.find((u) => String(u.id) === String(userId));
        let newStatus = false;
        set((state) => ({
          users: state.users.map((u) => {
            if (String(u.id) === String(userId)) {
              newStatus = !u.isActive;
              return {
                ...u,
                isActive: newStatus,
                approvalStatus: newStatus ? 'APPROVED' : u.approvalStatus || 'APPROVED',
              };
            }
            return u;
          }),
        }));
        if (isBackendSession() && target?.backendId) {
          userApi.updateUser(target.backendId, { isActive: newStatus }).catch(() => {});
        }
        return {
          success: true,
          newStatus,
          message: newStatus ? 'Đã kích hoạt tài khoản.' : 'Đã khóa tài khoản.',
        };
      },

      // Xóa tài khoản (UC11)
      deleteUser: (userId) => {
        const target = get().users.find((u) => String(u.id) === String(userId));
        set((state) => ({
          users: state.users.filter((u) => String(u.id) !== String(userId)),
        }));
        if (isBackendSession() && target?.backendId) {
          userApi.deleteUser(target.backendId).catch(() => {});
        }
        return { success: true, message: 'Đã xóa tài khoản khỏi hệ thống.' };
      },

      // Đặt lại mật khẩu (Admin/Manager thao tác)
      resetPassword: (userId, newPassword = 'password123') => {
        set((state) => ({
          users: state.users.map((u) =>
            String(u.id) === String(userId) ? { ...u, password: newPassword } : u
          ),
        }));
        return { success: true, message: `Mật khẩu đã được đặt lại thành: ${newPassword}` };
      },

      // Người dùng tự đổi mật khẩu
      changePassword: (userId, currentPassword, newPassword) => {
        const { users } = get();
        const found = users.find((u) => String(u.id) === String(userId));
        if (!found) {
          return { success: false, message: 'Tài khoản không tồn tại.' };
        }
        if (found.password !== currentPassword) {
          return { success: false, message: 'Mật khẩu hiện tại không đúng.' };
        }
        if (!newPassword || newPassword.length < 6) {
          return { success: false, message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
        }

        set((state) => ({
          users: state.users.map((u) =>
            String(u.id) === String(userId) ? { ...u, password: newPassword } : u
          ),
        }));
        return { success: true, message: 'Đổi mật khẩu thành công.' };
      },

      // Khôi phục danh sách ban đầu
      resetUsers: () => {
        set({ users: INITIAL_USERS });
      },
    }),
    {
      name: 'helpdesk_users_store',
    }
  )
);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'helpdesk_users_store' || e.key === null) {
      useUserStore.persist.rehydrate();
    }
  });
}
