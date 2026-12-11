import { create } from 'zustand';

function getStorage() {
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

function safeParseUser(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    getStorage()?.removeItem('helpdesk_user');
    return null;
  }
}

export const useAuthStore = create((set) => {
  const storage = getStorage();
  const storedUser = safeParseUser(storage?.getItem('helpdesk_user'));
  const storedToken = storage?.getItem('helpdesk_token') || null;

  return {
    user: storedUser,
    token: storedToken,
    isAuthenticated: Boolean(storedToken && storedUser),
    isLoading: false,
    error: null,

    login: (user, token) => {
      const s = getStorage();
      s?.setItem('helpdesk_user', JSON.stringify(user));
      s?.setItem('helpdesk_token', token);
      set({ user, token, isAuthenticated: Boolean(token && user), error: null });
    },

    logout: () => {
      const s = getStorage();
      s?.removeItem('helpdesk_user');
      s?.removeItem('helpdesk_token');
      set({ user: null, token: null, isAuthenticated: false });
    },

    setUser: (user) => {
      const s = getStorage();
      if (user) {
        s?.setItem('helpdesk_user', JSON.stringify(user));
      } else {
        s?.removeItem('helpdesk_user');
      }
      set((state) => ({
        user,
        isAuthenticated: Boolean(state.token && user),
      }));
    },

    setError: (error) => set({ error }),
  };
});

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'helpdesk_user' || e.key === 'helpdesk_token' || e.key === null) {
      const s = getStorage();
      const user = safeParseUser(s?.getItem('helpdesk_user'));
      const token = s?.getItem('helpdesk_token') || null;
      useAuthStore.setState({
        user,
        token,
        isAuthenticated: Boolean(token && user),
        error: null,
      });
    }
  });
}
