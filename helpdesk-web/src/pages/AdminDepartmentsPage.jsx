import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  FolderTree,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Layers,
  Users,
  AlertCircle,
  AlertTriangle,
  X,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { useAdminStore } from '../store/adminStore';
import { useUserStore } from '../store/userStore';

export default function AdminDepartmentsPage() {
  const {
    departments,
    categories,
    addDepartment,
    updateDepartment,
    toggleDepartmentStatus,
    deleteDepartment,
    addCategory,
    updateCategory,
    toggleCategoryStatus,
    deleteCategory,
  } = useAdminStore();

  const users = useUserStore((state) => state.users);
  const fetchUsers = useUserStore((state) => state.fetchUsers);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const [activeTab, setActiveTab] = useState('DEPARTMENTS'); // 'DEPARTMENTS' | 'CATEGORIES'
  const [searchTerm, setSearchTerm] = useState('');

  // Toast feedback state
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

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [deptForm, setDeptForm] = useState({ code: '', name: '', manager: '', description: '' });
  const [catForm, setCatForm] = useState({
    code: '',
    name: '',
    departmentId: String(departments[0]?.id || 1),
    defaultPriority: 'MEDIUM',
    slaHours: '4 giờ',
    description: '',
  });

  // Edit Modal States
  const [editingDept, setEditingDept] = useState(null);
  const [editDeptForm, setEditDeptForm] = useState({
    code: '',
    name: '',
    manager: '',
    description: '',
  });
  const [editingCat, setEditingCat] = useState(null);
  const [editCatForm, setEditCatForm] = useState({
    code: '',
    name: '',
    departmentId: '1',
    defaultPriority: 'MEDIUM',
    slaHours: '4 giờ',
    description: '',
  });
  const [editError, setEditError] = useState('');

  // Delete Confirmation Modal State: { type: 'DEPARTMENT' | 'CATEGORY', item }
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Live member count per department computed from useUserStore.users
  const getMemberCountForDept = (dept) => {
    const deptNameNorm = (dept.name || '').trim().toLowerCase();
    return users.filter((u) => {
      const userDeptNorm = (u.department || '').trim().toLowerCase();
      if (userDeptNorm) {
        const matchedByName = departments.find(
          (dep) => (dep.name || '').trim().toLowerCase() === userDeptNorm
        );
        if (matchedByName) {
          return Number(matchedByName.id) === Number(dept.id);
        }
      }
      return u.departmentId != null && Number(u.departmentId) === Number(dept.id);
    }).length;
  };

  // Live category count per department computed from useAdminStore.categories
  const getCategoryCountForDept = (dept) => {
    const deptNameNorm = (dept.name || '').trim().toLowerCase();
    return categories.filter((c) => {
      if (c.departmentId != null) {
        return Number(c.departmentId) === Number(dept.id);
      }
      return (c.departmentName || '').trim().toLowerCase() === deptNameNorm;
    }).length;
  };

  const getResolvedDeptName = (cat) => {
    const found = departments.find((d) => Number(d.id) === Number(cat.departmentId));
    return found ? found.name : cat.departmentName || 'Chưa phân công phòng ban';
  };

  const handleOpenCreateModal = () => {
    setFormError('');
    if (activeTab === 'DEPARTMENTS') {
      setDeptForm({ code: '', name: '', manager: '', description: '' });
    } else {
      setCatForm({
        code: '',
        name: '',
        departmentId: String(departments[0]?.id || 1),
        defaultPriority: 'MEDIUM',
        slaHours: '4 giờ',
        description: '',
      });
    }
    setShowCreateModal(true);
  };

  const handleAddDept = (e) => {
    e.preventDefault();
    const code = deptForm.code.trim().toUpperCase();
    const name = deptForm.name.trim();
    if (!code || !name) {
      setFormError('Vui lòng nhập đầy đủ mã phòng ban và tên phòng ban.');
      return;
    }
    if (departments.some((d) => (d.code || '').trim().toUpperCase() === code)) {
      setFormError(`Mã phòng ban "${code}" đã tồn tại trên hệ thống.`);
      return;
    }
    addDepartment({
      code,
      name,
      manager: deptForm.manager.trim(),
      description: deptForm.description.trim(),
    });
    setDeptForm({ code: '', name: '', manager: '', description: '' });
    setFormError('');
    setShowCreateModal(false);
    showToast(`Đã khởi tạo phòng ban "${name}" (${code}) thành công.`);
  };

  const handleAddCat = (e) => {
    e.preventDefault();
    const code = catForm.code.trim().toUpperCase();
    const name = catForm.name.trim();
    if (!code || !name) {
      setFormError('Vui lòng nhập đầy đủ mã danh mục và tên nhóm sự cố.');
      return;
    }
    if (categories.some((c) => (c.code || '').trim().toUpperCase() === code)) {
      setFormError(`Mã danh mục "${code}" đã tồn tại trên hệ thống.`);
      return;
    }
    addCategory({
      ...catForm,
      code,
      name,
      slaHours: catForm.slaHours.trim() || '4 giờ',
      description: catForm.description.trim(),
    });
    setCatForm({
      code: '',
      name: '',
      departmentId: String(departments[0]?.id || 1),
      defaultPriority: 'MEDIUM',
      slaHours: '4 giờ',
      description: '',
    });
    setFormError('');
    setShowCreateModal(false);
    showToast(`Đã thêm danh mục sự cố "${name}" (${code}) thành công.`);
  };

  const handleOpenEditDept = (dept) => {
    setEditError('');
    setEditingDept(dept);
    setEditDeptForm({
      code: dept.code || '',
      name: dept.name || '',
      manager: dept.manager || '',
      description: dept.description || '',
    });
  };

  const handleUpdateDept = (e) => {
    e.preventDefault();
    if (!editingDept) return;
    const code = editDeptForm.code.trim().toUpperCase();
    const name = editDeptForm.name.trim();
    if (!code || !name) {
      setEditError('Mã phòng ban và tên phòng ban không được để trống.');
      return;
    }
    if (
      departments.some(
        (d) => d.id !== editingDept.id && (d.code || '').trim().toUpperCase() === code
      )
    ) {
      setEditError(`Mã phòng ban "${code}" đã được sử dụng bởi bộ phận khác.`);
      return;
    }

    updateDepartment(editingDept.id, {
      code,
      name,
      manager: editDeptForm.manager.trim() || 'Chưa phân công',
      description: editDeptForm.description.trim() || 'Chưa có mô tả',
    });

    // Keep linked categories' departmentName synchronized when department is renamed
    if (name !== editingDept.name) {
      categories
        .filter((c) => Number(c.departmentId) === Number(editingDept.id))
        .forEach((c) => {
          updateCategory(c.id, { departmentId: editingDept.id });
        });
    }

    setEditingDept(null);
    setEditError('');
    showToast(`Đã cập nhật thông tin phòng ban "${name}" thành công.`);
  };

  const handleOpenEditCat = (cat) => {
    setEditError('');
    setEditingCat(cat);
    setEditCatForm({
      code: cat.code || '',
      name: cat.name || '',
      departmentId: String(cat.departmentId || departments[0]?.id || 1),
      defaultPriority: cat.defaultPriority || 'MEDIUM',
      slaHours: cat.slaHours || '4 giờ',
      description: cat.description || '',
    });
  };

  const handleUpdateCat = (e) => {
    e.preventDefault();
    if (!editingCat) return;
    const code = editCatForm.code.trim().toUpperCase();
    const name = editCatForm.name.trim();
    if (!code || !name) {
      setEditError('Mã danh mục và tên nhóm sự cố không được để trống.');
      return;
    }
    if (
      categories.some(
        (c) => c.id !== editingCat.id && (c.code || '').trim().toUpperCase() === code
      )
    ) {
      setEditError(`Mã danh mục "${code}" đã được sử dụng bởi danh mục khác.`);
      return;
    }

    updateCategory(editingCat.id, {
      code,
      name,
      departmentId: Number(editCatForm.departmentId) || editingCat.departmentId,
      defaultPriority: editCatForm.defaultPriority || 'MEDIUM',
      slaHours: editCatForm.slaHours.trim() || '4 giờ',
      description: editCatForm.description.trim() || 'Chưa có mô tả chi tiết',
    });

    setEditingCat(null);
    setEditError('');
    showToast(`Đã cập nhật danh mục sự cố "${name}" thành công.`);
  };

  const handleToggleDeptStatus = (dept) => {
    toggleDepartmentStatus(dept.id);
    showToast(
      dept.isActive
        ? `Đã tạm ngưng hoạt động phòng ban "${dept.name}".`
        : `Đã kích hoạt lại phòng ban "${dept.name}".`
    );
  };

  const handleToggleCatStatus = (cat) => {
    toggleCategoryStatus(cat.id);
    showToast(
      cat.isActive
        ? `Đã ẩn danh mục sự cố "${cat.name}".`
        : `Đã kích hoạt lại danh mục sự cố "${cat.name}".`
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'DEPARTMENT') {
      deleteDepartment(deleteTarget.item.id);
      showToast(`Đã xóa phòng ban "${deleteTarget.item.name}" khỏi hệ thống.`);
    } else {
      deleteCategory(deleteTarget.item.id);
      showToast(`Đã xóa danh mục sự cố "${deleteTarget.item.name}" khỏi hệ thống.`);
    }
    setDeleteTarget(null);
  };

  const q = searchTerm.trim().toLowerCase();
  const filteredDepts = departments.filter(
    (d) =>
      !q ||
      (d.name || '').toLowerCase().includes(q) ||
      (d.code || '').toLowerCase().includes(q) ||
      (d.manager || '').toLowerCase().includes(q)
  );

  const filteredCats = categories.filter((c) => {
    const deptName = getResolvedDeptName(c).toLowerCase();
    return (
      !q ||
      (c.name || '').toLowerCase().includes(q) ||
      (c.code || '').toLowerCase().includes(q) ||
      deptName.includes(q)
    );
  });

  const activeDeptsCount = departments.filter((d) => d.isActive).length;
  const activeCatsCount = categories.filter((c) => c.isActive).length;
  const totalMappedMembers = departments.reduce((sum, d) => sum + getMemberCountForDept(d), 0);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Quản Lý Phòng Ban & Danh Mục Sự Cố
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Thiết lập cơ cấu bộ phận xử lý và phân loại nhóm yêu cầu kỹ thuật tiếp nhận trong toàn cơ quan
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          icon={Plus}
          onClick={handleOpenCreateModal}
        >
          {activeTab === 'DEPARTMENTS' ? 'Thêm Phòng Ban' : 'Thêm Danh Mục'}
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

      {/* Live Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Phòng Ban Vận Hành
            </span>
            <span className="text-xl font-bold text-slate-900 mt-1 block">
              {activeDeptsCount} / {departments.length}
            </span>
            <span className="text-[11px] text-emerald-600 font-medium">
              Đang kích hoạt tiếp nhận phiếu
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Danh Mục Sự Cố Kỹ Thuật
            </span>
            <span className="text-xl font-bold text-slate-900 mt-1 block">
              {activeCatsCount} / {categories.length}
            </span>
            <span className="text-[11px] text-slate-500 font-medium">
              Phân bổ tự động theo SLA mặc định
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Nhân Sự Thuộc Các Phòng Ban
            </span>
            <span className="text-xl font-bold text-slate-900 mt-1 block">
              {totalMappedMembers} nhân sự
            </span>
            <span className="text-[11px] text-blue-600 font-medium">
              Đồng bộ trực tiếp từ danh bạ người dùng
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex space-x-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab('DEPARTMENTS');
            setSearchTerm('');
          }}
          className={`pb-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center space-x-2 transition-colors cursor-pointer ${
            activeTab === 'DEPARTMENTS'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Danh Sách Phòng Ban ({departments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('CATEGORIES');
            setSearchTerm('');
          }}
          className={`pb-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center space-x-2 transition-colors cursor-pointer ${
            activeTab === 'CATEGORIES'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FolderTree className="w-4 h-4" />
          <span>Danh Mục Sự Cố & Phân Loại ({categories.length})</span>
        </button>
      </div>

      {/* Main Content Card */}
      <Card bodyClassName="p-0 overflow-hidden">
        {/* Search & Filter Header */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={
                activeTab === 'DEPARTMENTS'
                  ? 'Tìm kiếm theo tên phòng, mã code, trưởng bộ phận...'
                  : 'Tìm kiếm theo tên sự cố, mã danh mục, phòng ban...'
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            />
          </div>

          <span className="text-xs text-slate-400 font-medium">
            Hiển thị {activeTab === 'DEPARTMENTS' ? filteredDepts.length : filteredCats.length} kết quả
          </span>
        </div>

        {/* Tab 1: DEPARTMENTS TABLE */}
        {activeTab === 'DEPARTMENTS' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Mã Code</th>
                  <th className="py-3 px-4">Tên Phòng Ban</th>
                  <th className="py-3 px-4">Trưởng Bộ Phận</th>
                  <th className="py-3 px-4 text-center">Nhân Sự</th>
                  <th className="py-3 px-4 text-center">Danh Mục</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredDepts.length > 0 ? (
                  filteredDepts.map((d) => {
                    const liveMemberCount = getMemberCountForDept(d);
                    const liveCategoryCount = getCategoryCountForDept(d);
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{d.code}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{d.name}</div>
                          <div className="text-[11px] text-slate-400 max-w-sm truncate">{d.description}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">{d.manager}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary-50 text-primary-700">
                            {liveMemberCount} nhân viên
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-semibold text-slate-700">
                          {liveCategoryCount} nhóm
                        </td>
                        <td className="py-3 px-4">
                          {d.isActive ? (
                            <span className="inline-flex items-center text-emerald-600 font-semibold space-x-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Hoạt động</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-slate-400 font-semibold space-x-1">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Tạm ngưng</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end space-x-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditDept(d)}
                              className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1 rounded-lg text-primary-600 hover:bg-primary-50 transition-colors cursor-pointer"
                              title="Chỉnh sửa thông tin phòng ban"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleDeptStatus(d)}
                              className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                                d.isActive
                                  ? 'text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              {d.isActive ? 'Khóa' : 'Kích hoạt'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'DEPARTMENT', item: d })}
                              className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Xóa phòng ban"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-400 italic">
                      Không tìm thấy phòng ban nào khớp với từ khóa tìm kiếm.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: CATEGORIES TABLE */}
        {activeTab === 'CATEGORIES' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Mã Mục</th>
                  <th className="py-3 px-4">Tên Loại Sự Cố / Yêu Cầu</th>
                  <th className="py-3 px-4">Phòng Ban Tiếp Nhận</th>
                  <th className="py-3 px-4 text-center">Mức Ưu Tiên</th>
                  <th className="py-3 px-4 text-center">Cam Kết SLA</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredCats.length > 0 ? (
                  filteredCats.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.code}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-400 max-w-sm truncate">{c.description}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {getResolvedDeptName(c)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            c.defaultPriority === 'URGENT'
                              ? 'bg-rose-100 text-rose-800'
                              : c.defaultPriority === 'HIGH'
                              ? 'bg-amber-100 text-amber-800'
                              : c.defaultPriority === 'MEDIUM'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {c.defaultPriority}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-800">{c.slaHours}</td>
                      <td className="py-3 px-4">
                        {c.isActive ? (
                          <span className="inline-flex items-center text-emerald-600 font-semibold space-x-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Kích hoạt</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-semibold space-x-1">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Ẩn</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditCat(c)}
                            className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1 rounded-lg text-primary-600 hover:bg-primary-50 transition-colors cursor-pointer"
                            title="Chỉnh sửa danh mục sự cố"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleCatStatus(c)}
                            className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                              c.isActive
                                ? 'text-amber-700 hover:bg-amber-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            {c.isActive ? 'Khóa' : 'Mở lại'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ type: 'CATEGORY', item: c })}
                            className="inline-flex items-center space-x-1 text-xs font-semibold px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Xóa danh mục sự cố"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-slate-400 italic">
                      Không tìm thấy danh mục sự cố nào khớp với từ khóa tìm kiếm.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Modal: Create Department / Category */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-sm text-slate-900">
                {activeTab === 'DEPARTMENTS' ? 'Khởi Tạo Phòng Ban Mới' : 'Thêm Danh Mục Sự Cố Mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeTab === 'DEPARTMENTS' ? (
              <form noValidate onSubmit={handleAddDept} className="p-5 space-y-4">
                {formError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mã Phòng Ban (Code) *</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: NETWORK_SEC"
                    value={deptForm.code}
                    onChange={(e) => {
                      setDeptForm({ ...deptForm, code: e.target.value });
                      if (formError) setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs uppercase focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tên Phòng Ban *</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Phòng An Toàn Thông Tin & Mạng"
                    value={deptForm.name}
                    onChange={(e) => {
                      setDeptForm({ ...deptForm, name: e.target.value });
                      if (formError) setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Trưởng Phòng Phụ Trách</label>
                  <input
                    type="text"
                    placeholder="VD: Nguyễn Văn Nam"
                    value={deptForm.manager}
                    onChange={(e) => setDeptForm({ ...deptForm, manager: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mô Tả Chức Năng</label>
                  <textarea
                    rows={3}
                    placeholder="Mô tả phạm vi trách nhiệm kỹ thuật của phòng ban..."
                    value={deptForm.description}
                    onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowCreateModal(false)}>
                    Hủy
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Lưu Phòng Ban
                  </Button>
                </div>
              </form>
            ) : (
              <form noValidate onSubmit={handleAddCat} className="p-5 space-y-4">
                {formError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mã Danh Mục *</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: CAT_SECURITY"
                    value={catForm.code}
                    onChange={(e) => {
                      setCatForm({ ...catForm, code: e.target.value });
                      if (formError) setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs uppercase focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tên Nhóm Sự Cố *</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Nghi ngờ virus hoặc rò rỉ dữ liệu máy trạm"
                    value={catForm.name}
                    onChange={(e) => {
                      setCatForm({ ...catForm, name: e.target.value });
                      if (formError) setFormError('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Phòng Ban Phụ Trách</label>
                    <select
                      value={catForm.departmentId}
                      onChange={(e) => setCatForm({ ...catForm, departmentId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Mức Ưu Tiên Mặc Định</label>
                    <select
                      value={catForm.defaultPriority}
                      onChange={(e) => setCatForm({ ...catForm, defaultPriority: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                    >
                      <option value="LOW">LOW (Thấp)</option>
                      <option value="MEDIUM">MEDIUM (Bình thường)</option>
                      <option value="HIGH">HIGH (Ưu tiên cao)</option>
                      <option value="URGENT">URGENT (Khẩn cấp)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Thời Gian Giải Quyết SLA Dự Kiến</label>
                  <input
                    type="text"
                    placeholder="VD: 2 giờ"
                    value={catForm.slaHours}
                    onChange={(e) => setCatForm({ ...catForm, slaHours: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mô Tả Chi Tiết</label>
                  <textarea
                    rows={3}
                    placeholder="Mô tả tiêu chí nhận diện cho danh mục này..."
                    value={catForm.description}
                    onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowCreateModal(false)}>
                    Hủy
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Lưu Danh Mục
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Edit Department */}
      {editingDept && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Chỉnh Sửa Thông Tin Phòng Ban</h3>
                <span className="text-[11px] text-slate-500 font-semibold">{editingDept.code}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingDept(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleUpdateDept} className="p-5 space-y-4">
              {editError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mã Phòng Ban (Code) *</label>
                <input
                  type="text"
                  required
                  value={editDeptForm.code}
                  onChange={(e) => {
                    setEditDeptForm({ ...editDeptForm, code: e.target.value });
                    if (editError) setEditError('');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs uppercase focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Phòng Ban *</label>
                <input
                  type="text"
                  required
                  value={editDeptForm.name}
                  onChange={(e) => {
                    setEditDeptForm({ ...editDeptForm, name: e.target.value });
                    if (editError) setEditError('');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Trưởng Phòng Phụ Trách</label>
                <input
                  type="text"
                  value={editDeptForm.manager}
                  onChange={(e) => setEditDeptForm({ ...editDeptForm, manager: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô Tả Chức Năng</label>
                <textarea
                  rows={3}
                  value={editDeptForm.description}
                  onChange={(e) => setEditDeptForm({ ...editDeptForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingDept(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Cập Nhật Phòng Ban
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Category */}
      {editingCat && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Chỉnh Sửa Danh Mục Sự Cố</h3>
                <span className="text-[11px] text-slate-500 font-semibold">{editingCat.code}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleUpdateCat} className="p-5 space-y-4">
              {editError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mã Danh Mục *</label>
                <input
                  type="text"
                  required
                  value={editCatForm.code}
                  onChange={(e) => {
                    setEditCatForm({ ...editCatForm, code: e.target.value });
                    if (editError) setEditError('');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs uppercase focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Nhóm Sự Cố *</label>
                <input
                  type="text"
                  required
                  value={editCatForm.name}
                  onChange={(e) => {
                    setEditCatForm({ ...editCatForm, name: e.target.value });
                    if (editError) setEditError('');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phòng Ban Phụ Trách</label>
                  <select
                    value={editCatForm.departmentId}
                    onChange={(e) => setEditCatForm({ ...editCatForm, departmentId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mức Ưu Tiên Mặc Định</label>
                  <select
                    value={editCatForm.defaultPriority}
                    onChange={(e) => setEditCatForm({ ...editCatForm, defaultPriority: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  >
                    <option value="LOW">LOW (Thấp)</option>
                    <option value="MEDIUM">MEDIUM (Bình thường)</option>
                    <option value="HIGH">HIGH (Ưu tiên cao)</option>
                    <option value="URGENT">URGENT (Khẩn cấp)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Thời Gian Giải Quyết SLA Dự Kiến</label>
                <input
                  type="text"
                  value={editCatForm.slaHours}
                  onChange={(e) => setEditCatForm({ ...editCatForm, slaHours: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô Tả Chi Tiết</label>
                <textarea
                  rows={3}
                  value={editCatForm.description}
                  onChange={(e) => setEditCatForm({ ...editCatForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingCat(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Cập Nhật Danh Mục
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation (Department or Category) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-rose-50/70">
              <div className="flex items-center space-x-2 text-rose-700">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <h3 className="font-bold text-sm">
                  {deleteTarget.type === 'DEPARTMENT'
                    ? 'Xác Nhận Xóa Phòng Ban'
                    : 'Xác Nhận Xóa Danh Mục Sự Cố'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600">
              <p>
                Bạn có chắc chắn muốn xóa{' '}
                {deleteTarget.type === 'DEPARTMENT' ? 'phòng ban' : 'danh mục sự cố'}{' '}
                <span className="font-bold text-slate-900">
                  {deleteTarget.item.name} ({deleteTarget.item.code})
                </span>{' '}
                khỏi hệ thống quản trị không?
              </p>

              {deleteTarget.type === 'DEPARTMENT' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 space-y-1">
                  <div className="font-semibold">Thông tin liên kết hiện tại:</div>
                  <div>
                    Phòng ban này đang liên kết với{' '}
                    <span className="font-bold">{getMemberCountForDept(deleteTarget.item)} nhân sự</span> và{' '}
                    <span className="font-bold">{getCategoryCountForDept(deleteTarget.item)} danh mục sự cố</span>.
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                Thao tác này sẽ gỡ bỏ mục đã chọn khỏi danh sách cấu hình hiện hành.
              </p>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
                  Hủy bỏ
                </Button>
                <Button type="button" variant="danger" size="sm" onClick={handleConfirmDelete}>
                  Xác nhận xóa
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
