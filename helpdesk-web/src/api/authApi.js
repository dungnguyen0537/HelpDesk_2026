import axiosClient from './axiosClient';

export const authApi = {
  login: async (credentials) => {
    // Backend LoginRequest expects { username, password } (accepts username or email)
    return await axiosClient.post('/auth/login', {
      username: credentials.username || credentials.usernameOrEmail,
      password: credentials.password,
    });
  },

  register: async (userData) => {
    // userData: { username, email, password, fullName, phoneNumber, departmentId }
    return await axiosClient.post('/auth/register', userData);
  },

  getCurrentUser: async () => {
    return await axiosClient.get('/auth/me');
  },

  changePassword: async (oldPassword, newPassword) => {
    return await axiosClient.post('/auth/change-password', { oldPassword, newPassword });
  },

  logout: async () => {
    return await axiosClient.post('/auth/logout');
  },
};
