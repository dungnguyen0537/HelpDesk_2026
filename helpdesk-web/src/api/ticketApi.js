import axiosClient from './axiosClient';

export const ticketApi = {
  getTickets: async (params) => {
    return await axiosClient.get('/tickets', { params });
  },

  getTicketById: async (id) => {
    return await axiosClient.get(`/tickets/${id}`);
  },

  createTicket: async (ticketData) => {
    return await axiosClient.post('/tickets', ticketData);
  },

  updateTicketStatus: async (id, status, solutionNote) => {
    return await axiosClient.patch(`/tickets/${id}/status`, { status, solutionNote });
  },

  assignTicket: async (id, assigneeId, note) => {
    return await axiosClient.patch(`/tickets/${id}/assign`, { assigneeId, note });
  },

  updateTicketPriority: async (id, priorityCode) => {
    return await axiosClient.patch(`/tickets/${id}/priority`, { priorityCode });
  },

  getAgents: async () => {
    return await axiosClient.get('/users/agents');
  },

  getComments: async (id) => {
    return await axiosClient.get(`/tickets/${id}/comments`);
  },

  addComment: async (id, commentData) => {
    return await axiosClient.post(`/tickets/${id}/comments`, commentData);
  },

  getStats: async () => {
    return await axiosClient.get('/tickets/stats');
  },
};
