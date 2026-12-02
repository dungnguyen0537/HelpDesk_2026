import { create } from 'zustand';

function safeParseUser(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    localStorage.removeItem('helpdesk_user');
    return null;
  }
}

export const useAuthStore = create((set) => {
  const storedUser = safeParseUser(localStorage.getItem('helpdesk_user'));
  const storedToken = localStorage.getItem('helpdesk_token');

  return {
    user: storedUser,
    token: storedToken || null,
    isAuthenticated: Boolean(storedToken && storedUser),
    isLoading: false,
    error: null,

    login: (user, token) => {
      localStorage.setItem('helpdesk_user', JSON.stringify(user));
      localStorage.setItem('helpdesk_token', token);
      set({ user, token, isAuthenticated: true, error: null });
    },

    logout: () => {
      localStorage.removeItem('helpdesk_user');
      localStorage.removeItem('helpdesk_token');
      set({ user: null, token: null, isAuthenticated: false });
    },

    setUser: (user) => {
      localStorage.setItem('helpdesk_user', JSON.stringify(user));
      set({ user });
    },

    setError: (error) => set({ error }),
  };
});
