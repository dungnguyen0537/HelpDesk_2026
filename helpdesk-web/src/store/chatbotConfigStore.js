import { create } from 'zustand';
import { chatbotApi } from '../api/chatbotApi';
import { isBackendSession } from '../api/axiosClient';

const STORAGE_KEY = 'helpdesk_chatbot_admin_config_v1';
const BROADCAST_CHANNEL_NAME = 'helpdesk_chatbot_config_sync';

export const DEFAULT_CHATBOT_CONFIG = {
  enabled: true,
  hiddenWhenDisabled: false,
  allowReadDatabase: true,
  allowReadSlaCatalog: true,
  allowReadKnowledgeBase: true,
  allowExternalSearch: true,
  allowDeepReasoning: true,
  requireProblemVerification: true,
  saveChatHistory: true,

  allowCustomerRole: true,
  allowAgentRole: true,
  allowManagerRole: true,
  allowAdminRole: true,

  showQuickSuggestions: true,
  defaultSuggestionsMode: 'collapsed',
  showCreateTicketShortcut: true,
  allowMarkdownLinks: true,

  preferredModel: 'gemini-3.5-flash-lite',
  responseStyle: 'CONCISE',
  temperature: 0.2,
  maxOutputTokens: 1200,

  botName: 'Trợ Lý Kỹ Thuật AI HelpDesk',
  botSubtitle: 'Tra cứu tri thức, xác minh & suy luận kỹ thuật theo phân quyền',
  welcomeMessage:
    'Xin chào **{fullName}**. Tôi là **{botName}**.\nBạn hãy nhập câu hỏi cần hỗ trợ (tra cứu mã phiếu, hướng dẫn xử lý sự cố kỹ thuật hoặc quy định hệ thống).',
  maintenanceMessage:
    'Trợ lý ảo AI hiện đang tạm ngưng hoạt động theo cấu hình của Quản trị viên. Vui lòng tạo phiếu yêu cầu hỗ trợ hoặc liên hệ Hotline nội bộ 8888 để được kỹ thuật viên phục vụ trực tiếp.',
  customSystemInstructions: '',
  updatedBy: 'system',
  updatedAt: null,
};

export function normalizeChatbotConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_CHATBOT_CONFIG,
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_CHATBOT_CONFIG.enabled,
    hiddenWhenDisabled:
      src.hiddenWhenDisabled !== undefined
        ? Boolean(src.hiddenWhenDisabled)
        : DEFAULT_CHATBOT_CONFIG.hiddenWhenDisabled,
    allowReadDatabase:
      src.allowReadDatabase !== undefined
        ? Boolean(src.allowReadDatabase)
        : DEFAULT_CHATBOT_CONFIG.allowReadDatabase,
    allowReadSlaCatalog:
      src.allowReadSlaCatalog !== undefined
        ? Boolean(src.allowReadSlaCatalog)
        : DEFAULT_CHATBOT_CONFIG.allowReadSlaCatalog,
    allowReadKnowledgeBase:
      src.allowReadKnowledgeBase !== undefined
        ? Boolean(src.allowReadKnowledgeBase)
        : DEFAULT_CHATBOT_CONFIG.allowReadKnowledgeBase,
    allowExternalSearch:
      src.allowExternalSearch !== undefined
        ? Boolean(src.allowExternalSearch)
        : DEFAULT_CHATBOT_CONFIG.allowExternalSearch,
    allowDeepReasoning:
      src.allowDeepReasoning !== undefined
        ? Boolean(src.allowDeepReasoning)
        : DEFAULT_CHATBOT_CONFIG.allowDeepReasoning,
    requireProblemVerification:
      src.requireProblemVerification !== undefined
        ? Boolean(src.requireProblemVerification)
        : DEFAULT_CHATBOT_CONFIG.requireProblemVerification,
    saveChatHistory:
      src.saveChatHistory !== undefined
        ? Boolean(src.saveChatHistory)
        : DEFAULT_CHATBOT_CONFIG.saveChatHistory,
    allowCustomerRole:
      src.allowCustomerRole !== undefined
        ? Boolean(src.allowCustomerRole)
        : DEFAULT_CHATBOT_CONFIG.allowCustomerRole,
    allowAgentRole:
      src.allowAgentRole !== undefined
        ? Boolean(src.allowAgentRole)
        : DEFAULT_CHATBOT_CONFIG.allowAgentRole,
    allowManagerRole:
      src.allowManagerRole !== undefined
        ? Boolean(src.allowManagerRole)
        : DEFAULT_CHATBOT_CONFIG.allowManagerRole,
    allowAdminRole:
      src.allowAdminRole !== undefined
        ? Boolean(src.allowAdminRole)
        : DEFAULT_CHATBOT_CONFIG.allowAdminRole,
    showQuickSuggestions:
      src.showQuickSuggestions !== undefined
        ? Boolean(src.showQuickSuggestions)
        : DEFAULT_CHATBOT_CONFIG.showQuickSuggestions,
    defaultSuggestionsMode: ['expanded', 'collapsed', 'hidden'].includes(src.defaultSuggestionsMode)
      ? src.defaultSuggestionsMode
      : DEFAULT_CHATBOT_CONFIG.defaultSuggestionsMode,
    showCreateTicketShortcut:
      src.showCreateTicketShortcut !== undefined
        ? Boolean(src.showCreateTicketShortcut)
        : DEFAULT_CHATBOT_CONFIG.showCreateTicketShortcut,
    allowMarkdownLinks:
      src.allowMarkdownLinks !== undefined
        ? Boolean(src.allowMarkdownLinks)
        : DEFAULT_CHATBOT_CONFIG.allowMarkdownLinks,
    preferredModel: [
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.7-flash',
      'LOCAL_RAG_ONLY',
    ].includes(src.preferredModel)
      ? src.preferredModel
      : DEFAULT_CHATBOT_CONFIG.preferredModel,
    responseStyle: ['CONCISE', 'DETAILED'].includes(src.responseStyle)
      ? src.responseStyle
      : DEFAULT_CHATBOT_CONFIG.responseStyle,
    temperature: Number.isFinite(Number(src.temperature))
      ? Math.max(0, Math.min(0.8, Number(src.temperature)))
      : DEFAULT_CHATBOT_CONFIG.temperature,
    maxOutputTokens: Number.isFinite(Number(src.maxOutputTokens))
      ? Math.max(256, Math.min(4096, Math.round(Number(src.maxOutputTokens))))
      : DEFAULT_CHATBOT_CONFIG.maxOutputTokens,
    botName:
      typeof src.botName === 'string' && src.botName.trim()
        ? src.botName.trim()
        : DEFAULT_CHATBOT_CONFIG.botName,
    botSubtitle:
      typeof src.botSubtitle === 'string' && src.botSubtitle.trim()
        ? src.botSubtitle.trim()
        : DEFAULT_CHATBOT_CONFIG.botSubtitle,
    welcomeMessage:
      typeof src.welcomeMessage === 'string' && src.welcomeMessage.trim()
        ? src.welcomeMessage.trim()
        : DEFAULT_CHATBOT_CONFIG.welcomeMessage,
    maintenanceMessage:
      typeof src.maintenanceMessage === 'string' && src.maintenanceMessage.trim()
        ? src.maintenanceMessage.trim()
        : DEFAULT_CHATBOT_CONFIG.maintenanceMessage,
    customSystemInstructions:
      typeof src.customSystemInstructions === 'string'
        ? src.customSystemInstructions
        : DEFAULT_CHATBOT_CONFIG.customSystemInstructions,
    updatedBy: src.updatedBy || DEFAULT_CHATBOT_CONFIG.updatedBy,
    updatedAt: src.updatedAt || null,
  };
}

export function isRoleAllowedForChatbot(config, role = 'CUSTOMER') {
  const cfg = config || DEFAULT_CHATBOT_CONFIG;
  switch (role) {
    case 'ADMIN':
      return Boolean(cfg.allowAdminRole);
    case 'MANAGER':
      return Boolean(cfg.allowManagerRole);
    case 'AGENT':
      return Boolean(cfg.allowAgentRole);
    case 'CUSTOMER':
    default:
      return Boolean(cfg.allowCustomerRole);
  }
}

function loadCachedConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHATBOT_CONFIG };
    return normalizeChatbotConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CHATBOT_CONFIG };
  }
}

function persistCachedConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

let broadcastChannel = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  }
} catch {
  broadcastChannel = null;
}

export const useChatbotConfigStore = create((set, get) => ({
  config: loadCachedConfig(),
  configVersion: 1,
  isLoadingConfig: false,
  isSavingConfig: false,
  hasLoadedFromBackend: false,

  adminStats: {
    totalSessions: 0,
    totalMessages: 0,
    totalPublishedArticles: 0,
    recentSessions: [],
  },
  isLoadingSessions: false,

  applyExternalConfigSync: (incoming) => {
    if (!incoming) return;
    const normalized = normalizeChatbotConfig(incoming);
    persistCachedConfig(normalized);
    set((state) => ({
      config: normalized,
      configVersion: state.configVersion + 1,
    }));
  },

  fetchConfig: async () => {
    if (!isBackendSession()) {
      return get().config;
    }
    set({ isLoadingConfig: true });
    try {
      const res = await chatbotApi.getConfig();
      const payload = res?.data || res;
      if (payload) {
        const normalized = normalizeChatbotConfig(payload);
        persistCachedConfig(normalized);
        set((state) => ({
          config: normalized,
          configVersion: state.configVersion + 1,
          hasLoadedFromBackend: true,
        }));
        return normalized;
      }
      return get().config;
    } catch {
      return get().config;
    } finally {
      set({ isLoadingConfig: false });
    }
  },

  saveConfig: async (partialOrFullConfig) => {
    const merged = normalizeChatbotConfig({
      ...get().config,
      ...(partialOrFullConfig || {}),
    });

    set({ isSavingConfig: true });
    try {
      let savedConfig = merged;
      if (isBackendSession()) {
        const res = await chatbotApi.updateConfig(merged);
        const payload = res?.data || res;
        if (payload) {
          savedConfig = normalizeChatbotConfig(payload);
        }
      } else {
        savedConfig = {
          ...merged,
          updatedAt: new Date().toISOString(),
        };
      }

      persistCachedConfig(savedConfig);
      set((state) => ({
        config: savedConfig,
        configVersion: state.configVersion + 1,
        hasLoadedFromBackend: true,
      }));

      try {
        broadcastChannel?.postMessage({ type: 'CHATBOT_CONFIG_UPDATED', config: savedConfig });
      } catch {
        // Ignore broadcast error
      }

      return { success: true, config: savedConfig };
    } catch (error) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        'Không thể lưu cấu hình Chatbot AI lên máy chủ.';
      return { success: false, message: msg };
    } finally {
      set({ isSavingConfig: false });
    }
  },

  resetConfig: async () => {
    set({ isSavingConfig: true });
    try {
      let resetCfg = normalizeChatbotConfig({
        ...DEFAULT_CHATBOT_CONFIG,
        updatedAt: new Date().toISOString(),
      });
      if (isBackendSession()) {
        const res = await chatbotApi.resetConfig();
        const payload = res?.data || res;
        if (payload) {
          resetCfg = normalizeChatbotConfig(payload);
        }
      }
      persistCachedConfig(resetCfg);
      set((state) => ({
        config: resetCfg,
        configVersion: state.configVersion + 1,
        hasLoadedFromBackend: true,
      }));
      try {
        broadcastChannel?.postMessage({ type: 'CHATBOT_CONFIG_UPDATED', config: resetCfg });
      } catch {
        // Ignore broadcast error
      }
      return { success: true, config: resetCfg };
    } catch (error) {
      return {
        success: false,
        message:
          error?.response?.data?.message ||
          error?.message ||
          'Không thể khôi phục cấu hình mặc định.',
      };
    } finally {
      set({ isSavingConfig: false });
    }
  },

  fetchAdminSessions: async () => {
    if (!isBackendSession()) {
      return get().adminStats;
    }
    set({ isLoadingSessions: true });
    try {
      const res = await chatbotApi.getAdminSessions();
      const data = res?.data || res;
      if (data) {
        const nextStats = {
          totalSessions: Number(data.totalSessions) || 0,
          totalMessages: Number(data.totalMessages) || 0,
          totalPublishedArticles: Number(data.totalPublishedArticles) || 0,
          recentSessions: Array.isArray(data.recentSessions) ? data.recentSessions : [],
        };
        set({ adminStats: nextStats });
        return nextStats;
      }
      return get().adminStats;
    } catch {
      return get().adminStats;
    } finally {
      set({ isLoadingSessions: false });
    }
  },

  deleteAdminSession: async (sessionId) => {
    if (!sessionId) return { success: false };
    try {
      if (isBackendSession()) {
        await chatbotApi.deleteSession(sessionId);
      }
      set((state) => {
        const target = state.adminStats.recentSessions.find((s) => s.id === sessionId);
        const removedMsgCount = target?.messageCount || 0;
        const filtered = state.adminStats.recentSessions.filter((s) => s.id !== sessionId);
        return {
          adminStats: {
            ...state.adminStats,
            totalSessions: Math.max(0, state.adminStats.totalSessions - 1),
            totalMessages: Math.max(0, state.adminStats.totalMessages - removedMsgCount),
            recentSessions: filtered,
          },
        };
      });
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error?.response?.data?.message || 'Không thể xóa phiên hội thoại.',
      };
    }
  },

  clearAllAdminSessions: async () => {
    try {
      if (isBackendSession()) {
        await chatbotApi.clearAllSessions();
      }
      set((state) => ({
        adminStats: {
          ...state.adminStats,
          totalSessions: 0,
          totalMessages: 0,
          recentSessions: [],
        },
      }));
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error?.response?.data?.message || 'Không thể xóa toàn bộ nhật ký hội thoại.',
      };
    }
  },
}));

if (broadcastChannel) {
  broadcastChannel.onmessage = (event) => {
    if (event?.data?.type === 'CHATBOT_CONFIG_UPDATED' && event.data.config) {
      useChatbotConfigStore.getState().applyExternalConfigSync(event.data.config);
    }
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue);
        useChatbotConfigStore.getState().applyExternalConfigSync(parsed);
      } catch {
        // Ignore parse error
      }
    }
  });
}
