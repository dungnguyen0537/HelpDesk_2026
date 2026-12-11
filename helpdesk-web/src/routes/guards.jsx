import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Phân quyền chặt chẽ: Nếu role không nằm trong allowedRoles
  if (allowedRoles && (!user || !allowedRoles.includes(user.role))) {
    // Khách hàng / User tuyệt đối không được vào trang quản trị,
    // nhưng nếu mở đúng link chi tiết phiếu hoặc hồ sơ thì chuyển về đúng route của Portal
    if (user?.role === 'CUSTOMER') {
      const search = location.search || '';
      if (location.pathname.startsWith('/tickets/') && location.pathname !== '/tickets/new') {
        return <Navigate to={`/portal${location.pathname}${search}`} replace />;
      }
      if (location.pathname === '/knowledge-base') {
        return <Navigate to={`/portal/faq${search}`} replace />;
      }
      if (location.pathname === '/profile') {
        return <Navigate to={`/portal/profile${search}`} replace />;
      }
      return <Navigate to="/portal" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export function PublicRoute({ children }) {
  const { isAuthenticated, user } = useAuthStore();

  if (isAuthenticated) {
    if (user?.role === 'CUSTOMER') {
      return <Navigate to="/portal" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
