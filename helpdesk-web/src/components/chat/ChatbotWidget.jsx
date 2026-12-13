import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Send,
  User,
  RotateCcw,
  PlusCircle,
  Minimize2,
  Maximize2,
  Loader2,
  Headphones,
  LifeBuoy,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Eye,
} from 'lucide-react';
import { sendChatMessage, prefetchChatbotContext } from '../../services/geminiService';
import { useAuthStore } from '../../store/authStore';
import { useKnowledgeStore } from '../../store/knowledgeStore';
import { useTicketStore } from '../../store/ticketStore';
import { isBackendSession } from '../../api/axiosClient';

const SUGGESTIONS_STORAGE_KEY = 'helpdesk_chatbot_suggestions_mode';

export default function ChatbotWidget() {
  const { user } = useAuthStore();
  const syncKnowledgeFromBackend = useKnowledgeStore((s) => s.syncFromBackend);
  const fetchTickets = useTicketStore((s) => s.fetchTickets);
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // 'expanded' | 'collapsed' | 'hidden'
  const [suggestionsMode, setSuggestionsMode] = useState(() => {
    try {
      const saved = localStorage.getItem(SUGGESTIONS_STORAGE_KEY);
      if (saved === 'expanded' || saved === 'collapsed' || saved === 'hidden') {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return 'collapsed';
  });

  const updateSuggestionsMode = (nextMode) => {
    setSuggestionsMode(nextMode);
    try {
      localStorage.setItem(SUGGESTIONS_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage error
    }
  };

  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'AGENT';

  const buildGreeting = (currentUser) =>
    `Xin chào **${currentUser?.fullName || 'bạn'}**. Tôi là **Trợ Lý Kỹ Thuật HelpDesk**.\nBạn hãy nhập câu hỏi cần hỗ trợ (tra cứu mã phiếu, hướng dẫn xử lý sự cố kỹ thuật hoặc quy định hệ thống).`;

  const [messages, setMessages] = useState(() => [
    {
      id: 1,
      sender: 'bot',
      isGreeting: true,
      text: buildGreeting(user),
      time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef(null);

  // Sync & prefetch live PostgreSQL Knowledge Base & Tickets in background when chat opens
  useEffect(() => {
    if (isOpen && !isMinimized) {
      prefetchChatbotContext();
      if (isBackendSession()) {
        syncKnowledgeFromBackend();
        fetchTickets();
      }
    }
  }, [isOpen, isMinimized, syncKnowledgeFromBackend, fetchTickets]);

  // Refresh greeting when logged-in user switches account/role
  useEffect(() => {
    setMessages([
      {
        id: Date.now(),
        sender: 'bot',
        isGreeting: true,
        text: buildGreeting(user),
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, [user?.username, user?.role]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized, isLoading]);

  const suggestions = isStaff
    ? [
        user?.role === 'AGENT'
          ? 'Danh sách phiếu được giao cho tôi'
          : 'Thống kê phiếu đang mở & quá hạn SLA',
        'Hướng dẫn cấu hình VPN FortiClient',
        'Xử lý máy in văn phòng báo Offline',
        'Phân quyền 4 vai trò trong hệ thống',
        'Quy định cam kết thời gian SLA',
      ]
    : [
        'Trạng thái ticket của tôi',
        'Hướng dẫn kết nối VPN FortiClient',
        'Máy in văn phòng báo Offline',
        'Mở khóa tài khoản do sai mật khẩu',
        'Quy định cam kết thời gian SLA',
      ];

  const handleSend = async (textToSend) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || isLoading) return;

    setInputMessage('');

    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const userMsg = {
      id: Date.now(),
      sender: 'user',
      text: query,
      time: nowTime,
    };
    const streamingBotId = Date.now() + 1;

    const historyBeforeSend = messages;
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    let streamedStarted = false;

    try {
      const botReply = await sendChatMessage(historyBeforeSend, query, {
        onStreamChunk: (partialText) => {
          if (!partialText) return;
          if (!streamedStarted) {
            streamedStarted = true;
            setMessages((prev) => [
              ...prev,
              {
                id: streamingBotId,
                sender: 'bot',
                text: partialText,
                isStreaming: true,
                time: new Date().toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === streamingBotId ? { ...m, text: partialText } : m))
            );
          }
        },
      });

      const finalTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });

      if (streamedStarted) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingBotId
              ? { ...m, text: botReply, isStreaming: false, time: finalTime }
              : m
          )
        );
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: streamingBotId,
            sender: 'bot',
            text: botReply,
            isStreaming: false,
            time: finalTime,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== streamingBotId),
        {
          id: Date.now() + 2,
          sender: 'bot',
          text: 'Hệ thống hỗ trợ tự động tạm thời gián đoạn. Vui lòng liên hệ Hotline nội bộ 8888 hoặc tạo phiếu yêu cầu mới.',
          time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: Date.now(),
        sender: 'bot',
        isGreeting: true,
        text: buildGreeting(user),
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleCreateTicketRedirect = () => {
    setIsOpen(false);
    if (user?.role === 'CUSTOMER' || user?.role === 'AGENT') {
      navigate('/portal/create-ticket');
    } else {
      navigate('/tickets/new');
    }
  };

  const handleMessageClick = (e) => {
    const linkEl = e.target.closest('a[data-internal-href]');
    if (!linkEl) return;
    e.preventDefault();
    const targetPath = linkEl.getAttribute('data-internal-href');
    if (targetPath && targetPath.startsWith('/') && !targetPath.startsWith('//')) {
      navigate(targetPath);
    }
  };

  // Zero-XSS line renderer supporting **bold**, `code`, bullet lists, and internal SPA links [label](/path)
  const formatSafeInlineHtml = (rawLine, isUserBubble = false) => {
    const escaped = String(rawLine || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const codeTokens = [];
    const linkTokens = [];

    let working = escaped.replace(/`([^`]+)`/g, (_, codeBody) => {
      const idx = codeTokens.length;
      const cls = isUserBubble
        ? 'px-1 py-0.5 rounded bg-primary-700/70 font-mono text-[11px] text-white'
        : 'px-1 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-800';
      codeTokens.push(`<code class="${cls}">${codeBody}</code>`);
      return `\u0000CODE_${idx}\u0000`;
    });

    working = working.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (full, label, rawUrl) => {
      const trimmedUrl = rawUrl.trim();
      if (
        !trimmedUrl.startsWith('/') ||
        trimmedUrl.startsWith('//') ||
        /&(?:quot|#39|lt|gt);/i.test(trimmedUrl)
      ) {
        return label;
      }
      const formattedLabel = label.replace(/\*\*([^*]+)\*\*/g, (_, b) => `<strong>${b}</strong>`);
      const linkCls = isUserBubble
        ? 'underline font-semibold text-white'
        : 'underline font-semibold text-primary-600 hover:text-primary-700';
      const idx = linkTokens.length;
      linkTokens.push(
        `<a href="${trimmedUrl}" data-internal-href="${trimmedUrl}" class="${linkCls}">${formattedLabel}</a>`
      );
      return `\u0000LINK_${idx}\u0000`;
    });

    working = working.replace(/\*\*([^*]+)\*\*/g, (_, b) => `<strong>${b}</strong>`);

    working = working.replace(/\u0000LINK_(\d+)\u0000/g, (_, idx) => linkTokens[Number(idx)] || '');
    working = working.replace(/\u0000CODE_(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
    return working;
  };

  const renderFormattedText = (content, isUserBubble = false) => {
    if (typeof content !== 'string') return null;
    const lines = content.split('\n');
    const elements = [];
    let inCodeBlock = false;
    let codeLines = [];

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        if (inCodeBlock) {
          elements.push(
            <pre
              key={`code-${idx}`}
              className={`my-1.5 p-2 rounded-lg font-mono text-[11px] overflow-x-auto ${
                isUserBubble
                  ? 'bg-primary-700/70 text-white'
                  : 'bg-slate-900 text-slate-100 border border-slate-800'
              }`}
            >
              {codeLines.join('\n')}
            </pre>
          );
          codeLines = [];
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
        }
        return;
      }

      if (inCodeBlock) {
        codeLines.push(line);
        return;
      }

      const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        elements.push(
          <p
            key={idx}
            className={`text-xs font-bold mt-2 mb-1 ${
              isUserBubble ? 'text-white' : 'text-slate-900'
            }`}
            dangerouslySetInnerHTML={{
              __html: formatSafeInlineHtml(headingMatch[1], isUserBubble),
            }}
          />
        );
        return;
      }

      if (line.startsWith('* ') || line.startsWith('- ')) {
        elements.push(
          <li
            key={idx}
            className="ml-4 list-disc text-xs leading-relaxed mb-0.5"
            dangerouslySetInnerHTML={{
              __html: formatSafeInlineHtml(line.substring(2), isUserBubble),
            }}
          />
        );
        return;
      }

      const numberedMatch = line.match(/^(\d+)\.\s+(.+)$/);
      if (numberedMatch) {
        elements.push(
          <div key={idx} className="flex items-start gap-1.5 text-xs leading-relaxed mb-1 ml-1">
            <span className="font-semibold flex-shrink-0">{numberedMatch[1]}.</span>
            <span
              dangerouslySetInnerHTML={{
                __html: formatSafeInlineHtml(numberedMatch[2], isUserBubble),
              }}
            />
          </div>
        );
        return;
      }

      elements.push(
        <p
          key={idx}
          className="text-xs leading-relaxed mb-1 min-h-[0.5rem]"
          dangerouslySetInnerHTML={{
            __html: formatSafeInlineHtml(line, isUserBubble),
          }}
        />
      );
    });

    if (inCodeBlock && codeLines.length > 0) {
      elements.push(
        <pre
          key="code-unclosed"
          className="my-1.5 p-2 rounded-lg font-mono text-[11px] overflow-x-auto bg-slate-900 text-slate-100"
        >
          {codeLines.join('\n')}
        </pre>
      );
    }

    return elements;
  };

  const hasStreamingMessage = messages.some((m) => m.isStreaming);

  return (
    <div className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-50 font-sans">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          className="group relative flex items-center space-x-2.5 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full bg-slate-900 text-white shadow-xl hover:bg-slate-800 transition-all duration-200 cursor-pointer border border-slate-700 hover:shadow-2xl"
        >
          <div className="relative">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-800 flex items-center justify-center text-primary-400">
              <Headphones className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-slate-900"></span>
          </div>

          <div className="text-left hidden xs:block sm:block">
            <span className="block text-xs font-semibold leading-tight text-white">
              Trợ Lý AI HelpDesk
            </span>
            <span className="block text-[10px] text-slate-400 leading-none mt-0.5">
              Hỗ trợ trực tuyến
            </span>
          </div>
        </button>
      )}

      {/* Main Chat Window */}
      {isOpen && (
        <div
          className={`bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col transition-all duration-200 overflow-hidden ${
            isMinimized
              ? 'w-72 sm:w-80 h-14'
              : 'fixed inset-x-2 bottom-20 top-auto sm:static sm:inset-auto w-auto sm:w-[430px] h-[78vh] sm:h-[590px] max-h-[84vh] z-50'
          }`}
        >
          {/* Header */}
          <div className="bg-slate-900 text-white p-3.5 flex items-center justify-between border-b border-slate-800 flex-shrink-0">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-primary-400 relative">
                <LifeBuoy className="w-4 h-4" />
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 border border-slate-900 rounded-full"></span>
              </div>
              <div>
                <h3 className="font-semibold text-xs text-white tracking-tight">
                  Trợ Lý Kỹ Thuật AI HelpDesk
                </h3>
                <p className="text-[10px] text-slate-400">
                  Tra cứu tri thức, xác minh & suy luận kỹ thuật theo phân quyền
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1 text-slate-400">
              {!isMinimized && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="p-1 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
                  title="Làm mới hội thoại"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
                title={isMinimized ? 'Mở rộng' : 'Thu nhỏ'}
              >
                {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Message history */}
              <div
                onClick={handleMessageClick}
                className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/60"
              >
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex items-start space-x-2.5 ${
                      msg.sender === 'user' ? 'flex-row-reverse space-x-reverse' : ''
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-xs ${
                        msg.sender === 'user'
                          ? 'bg-primary-600 text-white'
                          : 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      {msg.sender === 'user' ? (
                        <User className="w-3.5 h-3.5" />
                      ) : (
                        <Headphones className="w-3.5 h-3.5" />
                      )}
                    </div>

                    <div
                      data-testid={msg.sender === 'bot' ? 'chatbot-bot-bubble' : 'chatbot-user-bubble'}
                      className={`max-w-[84%] rounded-xl px-3.5 py-2.5 text-xs shadow-2xs ${
                        msg.sender === 'user'
                          ? 'bg-primary-600 text-white rounded-tr-none'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                      }`}
                    >
                      {renderFormattedText(msg.text, msg.sender === 'user')}
                      <span
                        className={`block text-[10px] mt-1 text-right ${
                          msg.sender === 'user' ? 'text-primary-200' : 'text-slate-400'
                        }`}
                      >
                        {msg.isStreaming ? 'Đang trả lời...' : msg.time}
                      </span>
                    </div>
                  </div>
                ))}

                {isLoading && !hasStreamingMessage && (
                  <div className="flex items-start space-x-2.5">
                    <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center flex-shrink-0">
                      <Headphones className="w-3.5 h-3.5" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl rounded-tl-none px-3.5 py-2.5 shadow-2xs">
                      <div className="flex items-center space-x-1.5 text-slate-500 text-[11px]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-600" />
                        <span>Đang phân tích & tra cứu...</span>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Collapsible & Hideable Quick Prompt Suggestions */}
              {suggestionsMode !== 'hidden' && (
                <div
                  data-testid="chatbot-quick-prompts"
                  className="px-3.5 py-1.5 bg-slate-100 border-t border-slate-200 flex-shrink-0"
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      data-testid="toggle-quick-prompts"
                      onClick={() =>
                        updateSuggestionsMode(
                          suggestionsMode === 'expanded' ? 'collapsed' : 'expanded'
                        )
                      }
                      className="inline-flex items-center space-x-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 uppercase tracking-wider cursor-pointer py-0.5"
                      title={
                        suggestionsMode === 'expanded'
                          ? 'Thu gọn danh sách gợi ý'
                          : 'Mở danh sách câu hỏi gợi ý nhanh'
                      }
                    >
                      {suggestionsMode === 'expanded' ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>Truy vấn dữ liệu & tri thức nhanh</span>
                      <span className="normal-case font-medium text-primary-600 ml-1">
                        ({suggestionsMode === 'expanded' ? 'Thu gọn' : 'Mở'})
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="hide-quick-prompts"
                      onClick={() => updateSuggestionsMode('hidden')}
                      className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-500 hover:text-rose-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                      title="Ẩn thanh gợi ý nhanh"
                    >
                      <EyeOff className="w-3 h-3" />
                      <span>Ẩn</span>
                    </button>
                  </div>

                  {suggestionsMode === 'expanded' && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5 pb-0.5">
                      {suggestions.map((s, idx) => (
                        <button
                          type="button"
                          key={idx}
                          onClick={() => handleSend(s)}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-white hover:bg-primary-50 text-slate-700 hover:text-primary-700 border border-slate-200 transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Shortcut Banner to Create Ticket + Restore Suggestions if Hidden */}
              <div className="px-3.5 py-2 bg-primary-50/80 border-t border-primary-100 flex items-center justify-between text-xs flex-shrink-0 gap-2">
                <div className="flex items-center space-x-2 min-w-0">
                  <span className="text-slate-600 truncate">
                    Cần kỹ thuật viên hỗ trợ trực tiếp?
                  </span>
                  {suggestionsMode === 'hidden' && (
                    <button
                      type="button"
                      data-testid="restore-quick-prompts"
                      onClick={() => updateSuggestionsMode('expanded')}
                      className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 hover:text-primary-600 hover:border-primary-300 transition-colors flex-shrink-0 cursor-pointer"
                      title="Hiện lại câu hỏi gợi ý nhanh"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Hiện gợi ý</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleCreateTicketRedirect}
                  className="font-semibold text-primary-600 hover:text-primary-700 hover:underline inline-flex items-center space-x-1 text-xs flex-shrink-0 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Tạo Phiếu Yêu Cầu</span>
                </button>
              </div>

              {/* Input Bar */}
              <div className="p-3 bg-white border-t border-slate-200 flex-shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="flex items-center space-x-2"
                >
                  <input
                    type="text"
                    placeholder="Hỏi mã phiếu (TIK-...), sự cố kỹ thuật, SLA..."
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    disabled={isLoading}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 disabled:bg-slate-50"
                  />

                  <button
                    type="submit"
                    disabled={!inputMessage.trim() || isLoading}
                    className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white transition-all shadow-sm flex-shrink-0 cursor-pointer"
                    title="Gửi"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
