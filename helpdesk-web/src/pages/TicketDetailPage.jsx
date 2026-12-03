import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Send,
  Lock,
  User,
  Paperclip,
  CheckCircle,
  AlertTriangle,
  History,
  ShieldAlert,
  RotateCcw,
  ExternalLink,
  Eye,
  X,
  Download,
  FileText,
  Star,
} from 'lucide-react';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import { useTicketStore } from '../store/ticketStore';
import { useAuthStore } from '../store/authStore';
import { useUserStore } from '../store/userStore';
import { TICKET_STATUS, TICKET_PRIORITY } from '../utils/constants';
import { formatDate } from '../utils/formatters';

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const {
    tickets,
    isSyncing,
    fetchTickets,
    fetchTicketComments,
    updateTicketStatus,
    updateTicketPriority,
    assignTicket,
    addComment,
    resolveTicket,
    cancelTicket,
    reopenTicket,
    rateTicket,
  } = useTicketStore();

  useEffect(() => {
    fetchTickets().then(() => {
      if (id) fetchTicketComments(id);
    });
  }, [id, fetchTickets, fetchTicketComments]);
  const { user } = useAuthStore();
  const allUsers = useUserStore((state) => state.users);

  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'AGENT';

  // Dynamic list of active technicians and managers from userStore
  const dynamicTechnicians = allUsers
    .filter((u) => u.isActive && (u.role === 'AGENT' || u.role === 'MANAGER' || u.role === 'ADMIN'))
    .map((u) => ({
      id: u.backendId || u.id,
      value: u.fullName,
      label: `${u.fullName} (${u.role === 'ADMIN' ? 'Admin' : u.role === 'MANAGER' ? 'Quản Lý' : 'Kỹ Thuật'})`,
    }));

  const [activeCommentTab, setActiveCommentTab] = useState('PUBLIC'); // 'PUBLIC' or 'INTERNAL'
  const [commentText, setCommentText] = useState('');
  const [previewModal, setPreviewModal] = useState(null); // { url, name }
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveForm, setResolveForm] = useState({
    reason: '',
    solution: '',
  });

  // Customer Modals State
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingFeedback, setRatingFeedback] = useState('');

  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Find ticket from store by ticketNumber/id OR numeric backendId
  const ticket = tickets.find((t) => t.id === id || (t.backendId && String(t.backendId) === String(id)));

  // Enforce strict ownership check for CUSTOMER role (UC 2.6.3 Step 2.3)
  const isTicketOwner = (() => {
    if (!ticket || !user) return false;
    if (isStaff) return true;
    if (ticket.creatorId && user.id && Number(ticket.creatorId) === Number(user.id)) return true;
    const userEmail = (user.email || '').toLowerCase().trim();
    const userName = (user.fullName || '').toLowerCase().trim();
    const userUsername = (user.username || '').toLowerCase().trim();
    const tEmail = (ticket.creatorEmail || '').toLowerCase().trim();
    const tCreatorBase = (ticket.creator || '').split('(')[0].toLowerCase().trim();
    const tRequesterBase = (ticket.requester || '').split('(')[0].toLowerCase().trim();
    const tUsername = (ticket.creatorUsername || '').toLowerCase().trim();

    if (userEmail && tEmail && tEmail === userEmail) return true;
    if (userUsername && tUsername && tUsername === userUsername) return true;
    if (userName && tCreatorBase && tCreatorBase === userName) return true;
    if (userName && tRequesterBase && tRequesterBase === userName) return true;
    return false;
  })();

  if (!ticket && isSyncing) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-600">Đang tải thông tin phiếu hỗ trợ...</p>
      </div>
    );
  }

  if (!ticket || !isTicketOwner) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-800">
          {!ticket ? 'Không tìm thấy phiếu hỗ trợ' : 'Bạn không có quyền xem phiếu này'}
        </h2>
        <p className="text-xs text-slate-500">
          {!ticket
            ? 'Mã phiếu yêu cầu không tồn tại trong hệ thống.'
            : 'Người dùng chỉ được phép xem và trao đổi trên các phiếu do chính mình tạo.'}
        </p>
        <Button variant="primary" onClick={() => navigate(isStaff ? '/tickets' : '/portal/my-tickets')}>
          Quay lại danh sách phiếu
        </Button>
      </div>
    );
  }

  const statusInfo = TICKET_STATUS[ticket.status] || {
    label: ticket.status,
    color: 'bg-slate-100 text-slate-700 border-slate-300',
  };

  const priorityInfo = TICKET_PRIORITY[ticket.priority] || {
    label: ticket.priority,
    color: 'text-slate-600 bg-slate-50 border-slate-200',
  };

  const handleStatusChange = (newStatus) => {
    if (newStatus === 'RESOLVED') {
      setShowResolveModal(true);
      return;
    }
    updateTicketStatus(ticket.id, newStatus);
  };

  const handleSubmitResolution = (e) => {
    e.preventDefault();
    if (!resolveForm.reason.trim() || !resolveForm.solution.trim()) return;

    resolveTicket(ticket.id, resolveForm.reason.trim(), resolveForm.solution.trim());
    setShowResolveModal(false);
    setResolveForm({ reason: '', solution: '' });
  };

  const handleAssigneeChange = (newAssignee) => {
    const matchedTech = dynamicTechnicians.find((tech) => tech.value === newAssignee);
    assignTicket(ticket.id, newAssignee, matchedTech?.id || null);
  };

  const handleSendComment = (e) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || trimmed.length > 1000) return;
    if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') return;

    const authorName = user ? `${user.fullName}` : 'Bạn (Quản Trị / Kỹ Thuật)';
    const authorRole = user?.role || 'AGENT';

    addComment(ticket.id, {
      author: authorName,
      role: authorRole,
      content: trimmed,
      isInternal: isStaff && activeCommentTab === 'INTERNAL',
    });

    setCommentText('');
  };

  const visibleComments = (ticket.comments || []).filter((cmt) => {
    if (activeCommentTab === 'INTERNAL') return true; // Show all or internal
    return !cmt.isInternal; // Public view hides internal comments
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => navigate(isStaff ? '/tickets' : '/portal/my-tickets')}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-bold text-primary-600">{ticket.id}</span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${priorityInfo.color}`}
              >
                {priorityInfo.label}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${statusInfo.color}`}
              >
                {statusInfo.label}
              </span>
            </div>
            <h1 className="text-lg md:text-xl font-bold text-slate-900 mt-0.5">
              {ticket.title}
            </h1>
          </div>
        </div>

        {/* Quick Resolution Controls according to ITSM specs & Role */}
        <div className="flex flex-wrap items-center gap-2">
          {isStaff ? (
            <>
              {ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED' && ticket.status !== 'CANCELLED' ? (
                <>
                  {ticket.status !== 'WAITING_USER' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStatusChange('WAITING_USER')}
                      className="text-purple-700 hover:bg-purple-50 border-purple-300"
                      title="Tạm dừng tính giờ SLA trong lúc đợi người dùng cung cấp thông tin"
                    >
                      <Clock className="w-4 h-4 mr-1 text-purple-600" />
                      Chờ người dùng (Dừng SLA)
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStatusChange('IN_PROGRESS')}
                      className="text-blue-700 hover:bg-blue-50 border-blue-300"
                    >
                      <RotateCcw className="w-4 h-4 mr-1 text-blue-600" />
                      Tiếp tục xử lý (Chạy SLA)
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleStatusChange('RESOLVED')}
                    className="text-emerald-700 hover:bg-emerald-50 border-emerald-300"
                  >
                    <CheckCircle className="w-4 h-4 mr-1 text-emerald-600" />
                    Đánh dấu đã giải quyết
                  </Button>
                </>
              ) : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStatusChange('IN_PROGRESS')}
                  className="text-amber-700 hover:bg-amber-50 border-amber-300"
                >
                  <RotateCcw className="w-4 h-4 mr-1 text-amber-600" />
                  Mở lại phiếu (Đang xử lý)
                </Button>
              ) : null}

              {(ticket.status === 'NEW' || ticket.status === 'ASSIGNED') && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleStatusChange('IN_PROGRESS')}
                >
                  <ShieldAlert className="w-4 h-4 mr-1" />
                  Tiếp nhận xử lý
                </Button>
              )}
            </>
          ) : (
            /* Customer Actions */
            <>
              {ticket.status === 'WAITING_USER' && (
                <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center space-x-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Kỹ thuật viên đang đợi phản hồi từ bạn</span>
                </span>
              )}

              {ticket.status === 'RESOLVED' && (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setRatingScore(5);
                      setRatingFeedback('');
                      setShowRatingModal(true);
                    }}
                  >
                    <CheckCircle className="w-4 h-4 mr-1.5" />
                    Xác nhận khắc phục & Đóng phiếu
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setReopenReason('');
                      setShowReopenModal(true);
                    }}
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                  >
                    <RotateCcw className="w-4 h-4 mr-1.5" />
                    Chưa ổn, mở lại phiếu
                  </Button>
                </>
              )}

              {(ticket.status === 'NEW' || ticket.status === 'ASSIGNED') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelReason('');
                    setShowCancelModal(true);
                  }}
                  className="text-rose-600 border-rose-200 hover:bg-rose-50"
                >
                  <X className="w-4 h-4 mr-1.5" />
                  Hủy yêu cầu hỗ trợ
                </Button>
              )}

              {ticket.status === 'CLOSED' && (
                <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Phiếu đã đóng hoàn tất
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main Grid: Left 70% conversation, Right 30% metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Description & Comments */}
        <div className="lg:col-span-2 space-y-6">
          {/* Waiting User Action Banner (ITSM Step 5) */}
          {ticket.status === 'WAITING_USER' && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4.5 space-y-2 text-amber-900 shadow-2xs">
              <div className="flex items-center space-x-2 font-bold text-xs uppercase tracking-wider text-amber-800">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Kỹ Thuật Viên Đang Đợi Thông Tin Phản Hồi Từ Bạn</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Kỹ thuật viên đã tiếp nhận và yêu cầu bạn cung cấp thêm thông tin hoặc kiểm tra lại thiết bị. Vui lòng nhập nội dung trả lời vào khung phản hồi phía dưới. Khi bạn gửi phản hồi, hệ thống sẽ tự động kích hoạt lại trạng thái <strong>Đang xử lý</strong>.
              </p>
            </div>
          )}

          {/* Cancellation Notice if cancelled (Baocao_DA UC03 / UC06) */}
          {ticket.status === 'CANCELLED' && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4.5 space-y-1.5 text-rose-800">
              <div className="flex items-center space-x-2 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Phiếu Yêu Cầu Đã Bị Hủy Bởi Người Dùng (FR03 / UC03)</span>
              </div>
              <p className="text-xs text-rose-700">
                Lý do hủy: <strong>{ticket.cancellationReason || 'Người dùng đã hủy trước khi kỹ thuật viên tiếp nhận.'}</strong>
              </p>
            </div>
          )}

          {/* Resolution Summary Card if resolved */}
          {(ticket.resolutionReason || ticket.solutionText) && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4.5 space-y-2">
              <div className="flex items-center space-x-2 text-emerald-800 font-bold text-xs uppercase tracking-wider">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>Ghi Nhận Kết Quả Xử Lý & Giải Pháp (ITSM Step 6)</span>
              </div>
              <div className="text-xs space-y-1 text-slate-700 pt-1">
                <div>
                  <strong className="text-slate-900">Nguyên nhân sự cố:</strong> {ticket.resolutionReason}
                </div>
                <div>
                  <strong className="text-slate-900">Giải pháp khắc phục:</strong> {ticket.solutionText}
                </div>
              </div>
            </div>
          )}

          {/* Issue Content Card */}
          <Card title="Nội dung sự cố ban đầu">
            <p className="text-xs md:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {ticket.description || 'Không có mô tả chi tiết cho sự cố này.'}
            </p>

            {ticket.attachments && ticket.attachments.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-700 block mb-2.5">
                  Tệp & Hình ảnh đính kèm ({ticket.attachments.length}):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {ticket.attachments.map((file, idx) => {
                    const isImg = file.isImage || (file.dataUrl && file.dataUrl.startsWith('data:image')) || (file.name && /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name));
                    return (
                      <div
                        key={idx}
                        className="flex items-center space-x-2.5 p-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 transition-all text-xs group"
                      >
                        {isImg && file.dataUrl ? (
                          <div
                            onClick={() => setPreviewModal({ url: file.dataUrl, name: file.name })}
                            className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 cursor-pointer flex-shrink-0 group/img"
                            title="Bấm để xem ảnh phóng to"
                          >
                            <img
                              src={file.dataUrl}
                              alt={file.name}
                              className="w-full h-full object-cover group-hover/img:scale-105 transition-transform"
                            />
                            <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity text-white">
                              <Eye className="w-3.5 h-3.5" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-primary-100/70 flex items-center justify-center flex-shrink-0 text-primary-600">
                            <FileText className="w-5 h-5" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-slate-800 block truncate" title={file.name}>
                            {file.name}
                          </span>
                          <span className="text-[10px] text-slate-400 block">{file.size || 'Tệp đính kèm'}</span>
                          {file.dataUrl && (
                            <a
                              href={file.dataUrl}
                              download={file.name}
                              className="text-[10px] text-primary-600 hover:underline font-medium inline-flex items-center space-x-0.5 mt-0.5"
                            >
                              <Download className="w-2.5 h-2.5 mr-0.5" />
                              <span>Tải về</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* Comment Stream */}
          <Card bodyClassName="p-0">
            {/* Tabs for comment mode */}
            {isStaff ? (
              <div className="border-b border-slate-200 px-5 pt-3 flex space-x-4">
                <button
                  type="button"
                  onClick={() => setActiveCommentTab('PUBLIC')}
                  className={`pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeCommentTab === 'PUBLIC'
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Trao đổi công khai (Khách hàng thấy)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCommentTab('INTERNAL')}
                  className={`pb-3 text-xs font-semibold border-b-2 flex items-center space-x-1.5 transition-colors cursor-pointer ${
                    activeCommentTab === 'INTERNAL'
                      ? 'border-amber-600 text-amber-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Ghi chú nội bộ (Chỉ Kỹ thuật)</span>
                </button>
              </div>
            ) : (
              <div className="border-b border-slate-200 px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Nội Dung Trao Đổi & Phản Hồi</span>
                <span className="text-[11px] text-slate-500">Trao đổi trực tiếp với kỹ thuật viên</span>
              </div>
            )}

            {/* Conversation Feed */}
            <div className="p-5 space-y-4 max-h-[450px] overflow-y-auto">
              {visibleComments.length > 0 ? (
                visibleComments.map((cmt) => (
                  <div
                    key={cmt.id}
                    className={`p-3.5 rounded-xl border ${
                      cmt.isInternal
                        ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-700">
                          {cmt.author ? cmt.author.charAt(0) : 'U'}
                        </div>
                        <span className="text-xs font-bold text-slate-900">{cmt.author}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-semibold">
                          {cmt.role}
                        </span>
                        {cmt.isInternal && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200 text-amber-800 font-semibold flex items-center space-x-1">
                            <Lock className="w-2.5 h-2.5 mr-0.5" />
                            Nội bộ
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">{cmt.time}</span>
                    </div>
                    <p className="text-xs leading-relaxed whitespace-pre-line">{cmt.content}</p>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-slate-400 text-xs italic">
                  Chưa có trao đổi nào. Hãy nhập nội dung bên dưới để gửi phản hồi đầu tiên.
                </div>
              )}
            </div>

            {/* Reply Input Form (Hidden when ticket is CLOSED or CANCELLED per UC 2.6.4 Step 2.3) */}
            {ticket.status === 'CLOSED' || ticket.status === 'CANCELLED' ? (
              <div className="p-4 border-t border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
                Phiếu đã {ticket.status === 'CLOSED' ? 'đóng hoàn tất' : 'bị hủy'} — không thể gửi thêm trao đổi mới.
              </div>
            ) : (
              <form onSubmit={handleSendComment} className="p-4 border-t border-slate-200 bg-slate-50/50">
                <textarea
                  rows={3}
                  maxLength={1000}
                  placeholder={
                    isStaff
                      ? activeCommentTab === 'INTERNAL'
                        ? 'Nhập ghi chú kỹ thuật bảo mật (chỉ nhân viên IT đọc được)...'
                        : 'Gửi phản hồi cho khách hàng...'
                      : 'Nhập nội dung phản hồi hoặc trả lời cho kỹ thuật viên...'
                  }
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
                />
                <div className="flex items-center justify-between mt-2.5">
                  <span className="text-[11px] text-slate-400">
                    {isStaff
                      ? activeCommentTab === 'INTERNAL'
                        ? 'Ghi chú nội bộ (Khách hàng không nhìn thấy nội dung này)'
                        : 'Tin nhắn công khai gửi đến khách hàng'
                      : 'Tin nhắn này sẽ được gửi trực tiếp đến kỹ thuật viên phụ trách'}{' '}
                    ({commentText.length}/1000)
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    variant={isStaff && activeCommentTab === 'INTERNAL' ? 'secondary' : 'primary'}
                    disabled={!commentText.trim()}
                  >
                    <Send className="w-3.5 h-3.5 mr-1" />
                    Gửi phản hồi
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        {/* Right Column: Ticket Meta & SLA Policy */}
        <div className="space-y-6">
          {/* Metadata Card */}
          <Card title={isStaff ? 'Thông Tin Quản Trị' : 'Thông Tin Phiếu Yêu Cầu'}>
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="text-slate-500 block mb-1">Trạng thái phiếu:</label>
                {isStaff ? (
                  <select
                    value={ticket.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  >
                    <option value="NEW">Mới tạo (NEW)</option>
                    <option value="ASSIGNED">Đã gán (ASSIGNED)</option>
                    <option value="IN_PROGRESS">Đang xử lý (IN_PROGRESS)</option>
                    <option value="WAITING_USER">Chờ khách (WAITING_USER)</option>
                    <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
                    <option value="CLOSED">Đóng phiếu (CLOSED)</option>
                    <option value="CANCELLED">Đã hủy (CANCELLED)</option>
                  </select>
                ) : (
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${statusInfo.color}`}
                    >
                      {statusInfo.label}
                    </span>
                  </div>
                )}
              </div>

              {isStaff && (
                <div>
                  <label className="text-slate-500 block mb-1">Mức độ ưu tiên (SLA):</label>
                  <select
                    value={ticket.priority || 'MEDIUM'}
                    onChange={(e) => updateTicketPriority(ticket.id, e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  >
                    <option value="LOW">Thấp (P4 - LOW)</option>
                    <option value="MEDIUM">Trung bình (P3 - MEDIUM)</option>
                    <option value="HIGH">Cao (P2 - HIGH)</option>
                    <option value="URGENT">Khẩn cấp (P1 - URGENT)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="text-slate-500 block mb-1">Kỹ thuật viên phụ trách:</label>
                {isStaff ? (
                  <select
                    value={ticket.assignee || ''}
                    onChange={(e) => handleAssigneeChange(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  >
                    <option value="">-- Chưa phân công --</option>
                    {dynamicTechnicians.map((tech) => (
                      <option key={tech.value} value={tech.value}>
                        {tech.label}
                      </option>
                    ))}
                    {ticket.assignee &&
                      !dynamicTechnicians.some((t) => t.value === ticket.assignee) && (
                        <option value={ticket.assignee}>{ticket.assignee}</option>
                      )}
                  </select>
                ) : (
                  <div className="font-semibold text-slate-800 text-xs mt-1">
                    {ticket.assignedTo || ticket.assignee || 'Đang chờ điều phối'}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-500 block">Phòng ban phụ trách:</span>
                <span className="font-semibold text-slate-800 block mt-0.5">
                  {ticket.department || 'IT Operations & Mạng'}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-500 block">Người yêu cầu:</span>
                <span className="font-semibold text-slate-800 block mt-0.5">{ticket.creator}</span>
                {ticket.creatorEmail && (
                  <span className="text-[11px] text-slate-400 block">Email: {ticket.creatorEmail}</span>
                )}
                {ticket.location && (
                  <span className="text-[11px] text-slate-400 block">Vị trí: {ticket.location}</span>
                )}
                {ticket.phone && (
                  <span className="text-[11px] text-slate-400 block">SĐT: {ticket.phone}</span>
                )}
                <span className="text-[11px] text-slate-400 block mt-1">
                  Khởi tạo: {formatDate(ticket.createdAt)}
                </span>
              </div>
            </div>
          </Card>

          {/* SLA Tracking Countdown */}
          <Card title="Cam Kết Dịch Vụ (SLA Matrix)">
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="flex items-center justify-between text-emerald-800 font-semibold mb-1">
                  <span>Phản hồi lần đầu (MTTA):</span>
                  <span>ĐẠT CHỈ TIÊU</span>
                </div>
                <p className="text-[11px] text-emerald-700">Tiếp nhận xử lý đúng quy định cam kết dịch vụ</p>
              </div>

              <div
                className={`p-3 rounded-lg border ${
                  ticket.isBreached
                    ? 'bg-rose-50 border-rose-200'
                    : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-amber-50 border-amber-200'
                }`}
              >
                <div className="flex items-center justify-between font-semibold mb-1">
                  <span
                    className={
                      ticket.isBreached
                        ? 'text-rose-800'
                        : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                        ? 'text-emerald-800'
                        : 'text-amber-800'
                    }
                  >
                    Thời hạn xử lý (MTTR):
                  </span>
                  <span
                    className={`font-bold ${
                      ticket.isBreached
                        ? 'text-rose-600'
                        : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {ticket.slaResolution || ticket.slaRemaining || 'Đạt SLA'}
                  </span>
                </div>
                <p
                  className={`text-[11px] ${
                    ticket.isBreached
                      ? 'text-rose-600'
                      : ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {ticket.slaNotice || 'Cam kết SLA hệ thống vận hành'}
                </p>
              </div>
            </div>
          </Card>

          {/* Timeline History */}
          <Card title="Nhật Ký Kiểm Toán (Audit)">
            <div className="space-y-3 text-[11px] text-slate-600">
              {ticket.history && ticket.history.length > 0 ? (
                ticket.history.map((h, idx) => (
                  <div key={h.id || idx} className="flex items-start space-x-2">
                    <div
                      className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${
                        h.type === 'status'
                          ? 'bg-amber-500'
                          : h.type === 'assign'
                          ? 'bg-primary-500'
                          : h.type === 'comment'
                          ? 'bg-sky-500'
                          : 'bg-slate-400'
                      }`}
                    />
                    <div>
                      <span className="font-semibold text-slate-800">{h.time || h.date}</span> -{' '}
                      {h.content}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-slate-400 italic">Chưa có nhật ký ghi nhận</div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Lightbox Modal for Image Preview */}
      {previewModal && (
        <div
          onClick={() => setPreviewModal(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-700 flex flex-col"
          >
            <div className="flex items-center justify-between p-3.5 bg-slate-950 text-white border-b border-slate-800">
              <span className="text-xs font-semibold truncate max-w-md">{previewModal.name}</span>
              <div className="flex items-center space-x-2">
                <a
                  href={previewModal.url}
                  download={previewModal.name}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  title="Tải ảnh về máy"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewModal(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors"
                  title="Đóng xem trước"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-2 flex items-center justify-center overflow-auto max-h-[calc(90vh-60px)]">
              <img
                src={previewModal.url}
                alt={previewModal.name}
                className="max-w-full max-h-[80vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Resolution Details Modal (ITSM Step 6) */}
      {showResolveModal && (
        <div
          onClick={() => setShowResolveModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Ghi Nhận Kết Quả Xử Lý Phiếu</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResolveModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitResolution} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  1. Nguyên Nhân Gốc Của Sự Cố <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={resolveForm.reason}
                  onChange={(e) => setResolveForm({ ...resolveForm, reason: e.target.value })}
                  placeholder="Ví dụ: Dây nhảy mạng bị lỏng đầu RJ45, Switch bị tràn loopback..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  2. Giải Pháp Khắc Phục Đã Áp Dụng <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={resolveForm.solution}
                  onChange={(e) => setResolveForm({ ...resolveForm, solution: e.target.value })}
                  placeholder="Ví dụ: Đã bấm lại đầu cáp mạng Cat6, cấu hình STP chống loop trên cổng Switch số 14..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowResolveModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy bỏ
                </button>
                <Button type="submit" variant="primary" size="sm">
                  <CheckCircle className="w-4 h-4 mr-1.5" />
                  Xác nhận hoàn thành xử lý
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Đánh giá CSAT & Đóng phiếu (FR04 / UC04) */}
      {showRatingModal && (
        <div
          onClick={() => setShowRatingModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Đánh Giá & Đóng Phiếu Hỗ Trợ</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                Bạn xác nhận sự cố <strong className="text-slate-900">"{ticket.title}"</strong> đã được kỹ thuật viên xử lý thỏa đáng.
              </div>

              {/* Star Rating Selector matching Figure 3.3.3 */}
              <div className="space-y-2 text-center py-2">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Mức độ hài lòng của bạn (1 - 5 sao):
                </span>
                <div className="flex items-center justify-center space-x-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingScore(star)}
                      className="p-1.5 transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                    >
                      <Star
                        className={`w-8 h-8 ${
                          star <= ratingScore
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <span className="text-xs font-semibold text-amber-700 block italic">
                  {ratingScore === 5 && 'Rất hài lòng - Xử lý xuất sắc!'}
                  {ratingScore === 4 && 'Hài lòng - Dịch vụ tốt'}
                  {ratingScore === 3 && 'Bình thường - Chấp nhận được'}
                  {ratingScore === 2 && 'Chưa hài lòng - Còn chậm'}
                  {ratingScore === 1 && 'Rất không hài lòng'}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nhận xét đóng góp ý kiến (Tùy chọn):
                </label>
                <textarea
                  rows={3}
                  value={ratingFeedback}
                  onChange={(e) => setRatingFeedback(e.target.value)}
                  placeholder="Ý kiến khen ngợi hoặc phản ánh để nâng cao chất lượng hỗ trợ..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowRatingModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    rateTicket(ticket.id, ratingScore, ratingFeedback);
                    setShowRatingModal(false);
                  }}
                >
                  <CheckCircle className="w-4 h-4 mr-1.5" />
                  Xác nhận & Đóng phiếu
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Mở lại phiếu (FR04 / UC04) */}
      {showReopenModal && (
        <div
          onClick={() => setShowReopenModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Yêu Cầu Mở Lại Phiếu Hỗ Trợ</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReopenModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Nếu sự cố vẫn chưa được xử lý dứt điểm hoặc phát sinh lại, bạn có thể yêu cầu kỹ thuật viên tiếp tục hỗ trợ.
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Lý do chưa khắc phục <span className="text-rose-500">*</span>:
                </label>
                <textarea
                  required
                  rows={3}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Mô tả cụ thể hiện trạng lỗi hiện tại..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowReopenModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (!reopenReason.trim()) return;
                    reopenTicket(ticket.id, reopenReason.trim());
                    setShowReopenModal(false);
                  }}
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  Mở lại phiếu ngay
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hủy phiếu yêu cầu (FR03 / UC03) */}
      {showCancelModal && (
        <div
          onClick={() => setShowCancelModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <X className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Xác Nhận Hủy Phiếu Yêu Cầu</h3>
                  <span className="text-[11px] text-slate-500">Mã phiếu: {ticket.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Bạn chỉ có thể hủy phiếu khi kỹ thuật viên chưa bắt đầu xử lý. Phiếu đã hủy sẽ không được kỹ thuật viên tiếp nhận nữa.
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Lý do hủy:</label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ví dụ: Đã tự khắc phục được, không cần hỗ trợ nữa..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Không hủy
                </button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    cancelTicket(ticket.id, cancelReason);
                    setShowCancelModal(false);
                  }}
                >
                  <X className="w-4 h-4 mr-1.5" />
                  Xác nhận hủy phiếu
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
