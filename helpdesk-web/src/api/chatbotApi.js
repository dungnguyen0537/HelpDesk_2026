import axiosClient from './axiosClient';

export const chatbotApi = {
  getLiveContext: (query = '') =>
    axiosClient.get('/chatbot/context', {
      params: query ? { q: query } : {},
      timeout: 4500,
    }),

  getKnowledgeBase: (query = '') =>
    axiosClient.get('/chatbot/knowledge-base', {
      params: query ? { q: query } : {},
      timeout: 4500,
    }),

  createKnowledgeArticle: (payload) =>
    axiosClient.post('/chatbot/knowledge-base', payload),

  updateKnowledgeArticle: (id, payload) =>
    axiosClient.put(`/chatbot/knowledge-base/${id}`, payload),

  deleteKnowledgeArticle: (id) =>
    axiosClient.delete(`/chatbot/knowledge-base/${id}`),
};
