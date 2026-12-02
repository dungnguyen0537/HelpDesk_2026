import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '/api';

export function isBackendSession() {
  const token = localStorage.getItem('helpdesk_token');
  return Boolean(token && !token.startsWith('jwt-token-helpdesk-'));
}

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Request Interceptor: Inject JWT token into Authorization header
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('helpdesk_token');
    if (token && !token.startsWith('jwt-token-helpdesk-')) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Handle global errors, token expiration (401)
axiosClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    if (error.response) {
      const { status } = error.response;
      // Only force logout on 401 when using a real backend JWT session
      if (status === 401 && isBackendSession()) {
        localStorage.removeItem('helpdesk_token');
        localStorage.removeItem('helpdesk_user');
        if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
