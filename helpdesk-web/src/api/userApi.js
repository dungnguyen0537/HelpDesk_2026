import axiosClient from './axiosClient';

export const userApi = {
  getUsers: async (params = { page: 0, size: 100 }) => {
    return await axiosClient.get('/users', { params });
  },

  getAgents: async () => {
    return await axiosClient.get('/users/agents');
  },

  createUser: async (userData) => {
    return await axiosClient.post('/users', userData);
  },

  updateUser: async (id, userData) => {
    return await axiosClient.post(`/users/${id}/update`, userData);
  },

  deleteUser: async (id) => {
    return await axiosClient.post(`/users/${id}/deactivate`, {});
  },
};
