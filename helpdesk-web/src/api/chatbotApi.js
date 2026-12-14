import axiosClient from './axiosClient';

export const chatbotApi = {
  getLiveContext: (query = '') =>
    axiosClient.get('/chatbot/context', {
      params: query ? { q: query } : {},
      timeout: 4500,
    }),

  getConfig: () =>
    axiosClient.get('/chatbot/config', {
      timeout: 4500,
    }),

  updateConfig: (payload) =>
    axiosClient.post('/chatbot/config', payload),

  resetConfig: () =>
    axiosClient.post('/chatbot/config/reset', {}),

  logChatTurn: (payload) =>
    axiosClient.post('/chatbot/sessions/log', payload, {
      timeout: 4500,
    }),

  getAdminSessions: () =>
    axiosClient.get('/chatbot/sessions'),

  deleteSession: (id) =>
    axiosClient.post(`/chatbot/sessions/${id}/delete`, {}),

  clearAllSessions: () =>
    axiosClient.post('/chatbot/sessions/clear', {}),

  getKnowledgeBase: (query = '') =>
    axiosClient.get('/chatbot/knowledge-base', {
      params: query ? { q: query } : {},
      timeout: 4500,
    }),

  createKnowledgeArticle: (payload) =>
    axiosClient.post('/chatbot/knowledge-base', payload),

  updateKnowledgeArticle: (id, payload) =>
    axiosClient.post(`/chatbot/knowledge-base/${id}/update`, payload),

  deleteKnowledgeArticle: (id) =>
    axiosClient.post(`/chatbot/knowledge-base/${id}/delete`, {}),
};
