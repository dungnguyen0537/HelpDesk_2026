import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Upload,
  AlertCircle,
  CheckCircle2,
  FileText,
  X,
  ArrowRight,
  Laptop,
  Wifi,
  FileCode2,
  KeyRound,
  MapPin,
  Clock,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Zap,
  Users,
  User as UserIcon,
  Globe,
  BookOpen,
  Eye,
  ThumbsUp,
} from 'lucide-react';
import Button from '../../components/common/Button';
import { useTicketStore, calculatePriorityMatrix } from '../../store/ticketStore';
import { useAuthStore } from '../../store/authStore';
import { useKnowledgeStore } from '../../store/knowledgeStore';
import { isBackendSession } from '../../api/axiosClient';

const KB_STOP_WORDS = new Set([
  'của',
  'và',
  'các',
  'cho',
  'tại',
  'bị',
  'có',
  'là',
  'được',
  'không',
  'trong',
  'với',
  'khi',
  'này',
  'nhưng',
  'vẫn',
  'cần',
  'xin',
  'em',
  'tôi',
  'mình',
  'trên',
  'dưới',
  'vào',
  'ra',
  'từ',
  'đến',
  'một',
  'nhiều',
]);

function normalizeKbText(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/wi-fi/g, 'wifi');
}

function tokenizeKbQuery(normalizedText, removeStopWords = true) {
  const rawTokens = normalizedText
    .split(/[\s,.;:!?()[\]{}"'`/\\|+\-=<>~@#$%^&*]+/)
    .filter((t) => t.length >= 2);
  if (!removeStopWords) return rawTokens;
  const filtered = rawTokens.filter((t) => !KB_STOP_WORDS.has(t));
  return filtered.length > 0 ? filtered : rawTokens;
}

function renderFormattedInline(line) {
  if (!line) return null;
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-primary-700 font-mono text-[11px] border border-slate-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const rawUrl = linkMatch[2].trim();
      if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
        const mappedPath = rawUrl === '/profile' ? '/portal/profile' : rawUrl;
        return (
          <Link
            key={idx}
            to={mappedPath}
            className="text-primary-600 hover:text-primary-700 font-semibold underline"
          >
            {label}
          </Link>
        );
      }
      if (rawUrl.startsWith('https://')) {
        return (
          <a
            key={idx}
            href={rawUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-600 hover:text-primary-700 font-semibold underline"
          >
            {label}
          </a>
        );
      }
      return <React.Fragment key={idx}>{label}</React.Fragment>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderKbContent(content) {
  if (!content) return null;
  const lines = content.split('\n');
  const elements = [];
  let inCodeBlock = false;
  let codeBuffer = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${index}`}
            className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto my-2"
          >
            {codeBuffer.join('\n')}
          </pre>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      return;
    }

    if (!trimmed) {
      elements.push(<div key={`sp-${index}`} className="h-1.5" />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={`h-${index}`} className="text-sm font-bold text-slate-900 pt-2">
          {trimmed.slice(4)}
        </h4>
      );
      return;
    }

    elements.push(
      <p key={`p-${index}`} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
        {renderFormattedInline(line)}
      </p>
    );
  });

  if (codeBuffer.length > 0) {
    elements.push(
      <pre
        key="code-tail"
        className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto my-2"
      >
        {codeBuffer.join('\n')}
      </pre>
    );
  }

  return elements;
}

export default function CustomerCreateTicketPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preSelectedCat = searchParams.get('category') || '1';

  const categories = [
    {
      id: '1',
      name: 'Phần cứng & Thiết bị phòng học',
      icon: Laptop,
      subCategories: ['Máy chiếu không lên nguồn', 'Micro / Loa trợ giảng hỏng', 'Máy tính giảng viên không boot', 'Chuột / Bàn phím liệt'],
    },
    {
      id: '2',
      name: 'Mạng LAN & Wi-Fi',
      icon: Wifi,
      subCategories: ['Wifi chậm hoặc chập chờn', 'Không kết nối được wifi', 'Mất mạng dây LAN', 'Yêu cầu cấp IP tĩnh'],
    },
    {
      id: '3',
      name: 'Phần mềm đào tạo & Thi trực tuyến',
      icon: FileCode2,
      subCategories: ['Hệ thống đăng ký học phần', 'Phần mềm thi trắc nghiệm LMS', 'Microsoft Teams / Office 365', 'Lỗi phần mềm thực hành'],
    },
    {
      id: '4',
      name: 'Tài khoản trường & Email SV/GV',
      icon: KeyRound,
      subCategories: ['Quên mật khẩu tài khoản trường', 'Khóa tài khoản portal sinh viên', 'Không nhận được email xác nhận', 'Cấp quyền truy cập thư mục'],
    },
  ];

  const initialCategoryObj = categories.find((c) => c.id === preSelectedCat) || categories[0];

  const [formData, setFormData] = useState({
    ticketType: 'INCIDENT', // INCIDENT, SERVICE_REQUEST, QUESTION
    category: initialCategoryObj.id,
    subCategory: initialCategoryObj.subCategories[0] || '',
    title: '',
    description: '',
    impact: 'PERSONAL', // PERSONAL, GROUP, BROAD
    urgency: 'MEDIUM', // LOW, MEDIUM, HIGH
    isClassroomEmergency: false,
    location: '',
    phone: '0912.345.678',
  });

  useEffect(() => {
    const paramCat = searchParams.get('category');
    if (paramCat) {
      const found = categories.find((c) => c.id === paramCat);
      if (found) {
        setFormData((prev) =>
          prev.category === found.id
            ? prev
            : {
                ...prev,
                category: found.id,
                subCategory: found.subCategories[0] || '',
              }
        );
      }
    }
  }, [searchParams]);

  const fileInputRef = useRef(null);
  const [attachments, setAttachments] = useState([]);
  const [fileError, setFileError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState(null);

  // Smart Knowledge Base Auto-Deflection states
  const kbArticles = useKnowledgeStore((s) => s.articles);
  const incrementViews = useKnowledgeStore((s) => s.incrementViews);
  const voteArticle = useKnowledgeStore((s) => s.voteArticle);
  const [isKbBoxOpen, setIsKbBoxOpen] = useState(true);
  const [previewArticleId, setPreviewArticleId] = useState(null);

  const previewArticle = useMemo(
    () => (kbArticles || []).find((a) => a.id === previewArticleId) || null,
    [kbArticles, previewArticleId]
  );

  useEffect(() => {
    if (!previewArticleId) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPreviewArticleId(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [previewArticleId]);

  const suggestedArticles = useMemo(() => {
    const trimmedTitle = (formData.title || '').trim();
    if (trimmedTitle.length < 3 || !Array.isArray(kbArticles) || kbArticles.length === 0) {
      return [];
    }

    const normTitleQuery = normalizeKbText(trimmedTitle);
    const normDescQuery = normalizeKbText(formData.description || '');
    const uniqueTitleTokens = Array.from(new Set(tokenizeKbQuery(normTitleQuery, true)));
    const titleTokenSet = new Set(uniqueTitleTokens);
    const uniqueDescTokens = Array.from(
      new Set(tokenizeKbQuery(normDescQuery, true).filter((t) => !titleTokenSet.has(t)))
    );

    const scored = kbArticles
      .map((art) => {
        const artTitle = normalizeKbText(art.title);
        const artSummary = normalizeKbText(art.summary);
        const artCategory = normalizeKbText(art.categoryName);
        const artTitleWordSet = new Set(tokenizeKbQuery(artTitle, false));
        const artSummaryWordSet = new Set(tokenizeKbQuery(artSummary, false));
        const artCatWordSet = new Set(tokenizeKbQuery(artCategory, false));

        let score = 0;

        if (artTitle.includes(normTitleQuery)) score += 12;
        if (artSummary.includes(normTitleQuery)) score += 8;

        uniqueTitleTokens.forEach((tok) => {
          if (tok.length === 2) {
            if (artTitleWordSet.has(tok)) score += 4;
            if (artSummaryWordSet.has(tok)) score += 2;
            if (artCatWordSet.has(tok)) score += 1;
          } else {
            if (artTitle.includes(tok)) score += 4;
            if (artSummary.includes(tok)) score += 2;
            if (artCategory.includes(tok)) score += 1;
          }
        });

        uniqueDescTokens.forEach((tok) => {
          if (tok.length === 2) {
            if (artTitleWordSet.has(tok)) score += 2;
            if (artSummaryWordSet.has(tok)) score += 1;
          } else {
            if (artTitle.includes(tok)) score += 2;
            if (artSummary.includes(tok)) score += 1;
          }
        });

        return { art, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || (b.art.views || 0) - (a.art.views || 0))
      .slice(0, 3)
      .map((item) => item.art);

    return scored;
  }, [formData.title, formData.description, kbArticles]);

  const { tickets, createTicketAsync } = useTicketStore();
  const { user } = useAuthStore();

  const ticketTypes = [
    { value: 'INCIDENT', label: 'Sự cố', desc: 'Dịch vụ hoặc thiết bị bị gián đoạn, hỏng hóc' },
    { value: 'SERVICE_REQUEST', label: 'Yêu cầu dịch vụ', desc: 'Xin cấp quyền, cài đặt phần mềm, cấp thiết bị' },
    { value: 'QUESTION', label: 'Câu hỏi / Tư vấn', desc: 'Thắc mắc về quy trình hoặc hướng dẫn kỹ thuật' },
  ];

  const impactLevels = [
    { value: 'PERSONAL', label: 'Cá nhân', desc: 'Chỉ ảnh hưởng mình tôi', icon: UserIcon },
    { value: 'GROUP', label: 'Một nhóm / Phòng', desc: 'Ảnh hưởng một lớp học hoặc một phòng ban', icon: Users },
    { value: 'BROAD', label: 'Nhiều người / Toàn khu vực', desc: 'Ảnh hưởng cả tòa nhà, khu vực trường', icon: Globe },
  ];

  const urgencyLevels = [
    {
      value: 'LOW',
      label: 'Thấp (Chưa gấp)',
      desc: 'Công việc không bị gián đoạn nhiều',
      time: 'Giải quyết trong 5 ngày làm việc',
    },
    {
      value: 'MEDIUM',
      label: 'Trung bình (Bị chậm)',
      desc: 'Ảnh hưởng một phần công việc',
      time: 'Giải quyết trong 3 ngày làm việc',
    },
    {
      value: 'HIGH',
      label: 'Cao (Không học/làm việc được)',
      desc: 'Dừng hoàn toàn công việc hoặc giờ dạy',
      time: 'Ưu tiên cao / Giải quyết trong 4h - 8h',
    },
  ];

  // Calculated Priority Matrix Preview
  const calculatedPriority = formData.isClassroomEmergency
    ? 'URGENT'
    : calculatePriorityMatrix(formData.impact, formData.urgency);

  const priorityLabelMap = {
    URGENT: { label: 'P1 - Khẩn cấp', color: 'bg-rose-100 text-rose-800 border-rose-300' },
    HIGH: { label: 'P2 - Cao', color: 'bg-amber-100 text-amber-800 border-amber-300' },
    MEDIUM: { label: 'P3 - Trung bình', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
    LOW: { label: 'P4 - Thấp', color: 'bg-blue-100 text-blue-800 border-blue-300' },
  };

  // Duplicate Check: Check if THIS user already opened a ticket in this category
  const activeCategoryObj = categories.find((c) => c.id === formData.category);
  const activeCategoryName = (activeCategoryObj?.name || '').toLowerCase();
  const existingCategoryTicket = user
    ? (tickets || []).find((t) => {
        const userEmail = (user.email || '').toLowerCase().trim();
        const userUsername = (user.username || '').toLowerCase().trim();
        const isOwnTicket =
          (t.creatorId && user.id && (!isBackendSession() || t.backendId) && Number(t.creatorId) === Number(user.id)) ||
          (userEmail && (t.creatorEmail || '').toLowerCase().trim() === userEmail) ||
          (userUsername && (t.creatorUsername || '').toLowerCase().trim() === userUsername);
        if (!isOwnTicket) return false;
        const isSameCategory =
          activeCategoryName && t.category && t.category.toLowerCase().includes(activeCategoryName.split(' ')[0]);
        const isOpen = t.status !== 'RESOLVED' && t.status !== 'CLOSED' && t.status !== 'CANCELLED';
        return isSameCategory && isOpen;
      })
    : null;

  const processFiles = (files) => {
    setFileError('');
    const fileArray = Array.from(files);
    if (attachments.length + fileArray.length > 5) {
      setFileError('Hệ thống chỉ cho phép đính kèm tối đa 5 tệp tin theo quy định UC 2.6.1.');
      return;
    }
    const maxBytes = 10 * 1024 * 1024; // 10 MB
    const validFiles = [];
    for (const file of fileArray) {
      if (file.size > maxBytes) {
        setFileError(`Tệp "${file.name}" vượt quá dung lượng tối đa 10 MB.`);
        continue;
      }
      validFiles.push(file);
    }

    validFiles.forEach((file) => {
      const sizeStr =
        file.size < 1024 * 1024
          ? `${(file.size / 1024).toFixed(0)} KB`
          : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

      const isImage = file.type.startsWith('image/');

      if (isImage) {
        const reader = new FileReader();
        reader.onload = (e) => {
          setAttachments((prev) => [
            ...prev,
            {
              name: file.name,
              size: sizeStr,
              type: file.type,
              dataUrl: e.target.result,
              isImage: true,
            },
          ]);
        };
        reader.readAsDataURL(file);
      } else {
        setAttachments((prev) => [
          ...prev,
          {
            name: file.name,
            size: sizeStr,
            type: file.type || 'application/octet-stream',
            isImage: false,
          },
        ]);
      }
    });
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const removeFile = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleOpenPreviewArticle = (art) => {
    if (incrementViews) {
      incrementViews(art.id);
    }
    setPreviewArticleId(art.id);
  };

  const handleSelfResolved = () => {
    if (previewArticle && voteArticle) {
      voteArticle(previewArticle.id, 'up');
    }
    setPreviewArticleId(null);
    navigate('/portal');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setIsSubmitting(true);

    const selectedCategoryObj = categories.find((c) => c.id === formData.category);
    const categoryName = selectedCategoryObj ? selectedCategoryObj.name : 'Mạng LAN & Wi-Fi';

    const creatorName = user?.fullName || 'Người dùng';
    const creatorEmail = user?.email || '';
    const creatorUsername = user?.username || '';

    try {
      const newTicket = await createTicketAsync({
        title: formData.title,
        description: formData.description,
        ticketType: formData.ticketType,
        categoryId: Number(formData.category) || 1,
        category: categoryName,
        subCategory: formData.subCategory,
        impact: formData.impact,
        urgency: formData.urgency,
        isClassroomEmergency: formData.isClassroomEmergency,
        departmentId: 1,
        department: 'Trung tâm CNTT & Truyền thông',
        location: formData.location,
        phone: formData.phone,
        creatorId: user?.id || null,
        creator: creatorName,
        creatorEmail: creatorEmail,
        creatorUsername: creatorUsername,
        requester: creatorName,
        attachments: attachments,
      });

      setCreatedTicket({
        id: newTicket.id,
        title: newTicket.title,
        priorityCode: newTicket.priorityCode || 'P3',
        priorityNotice: newTicket.slaNotice || 'Đang xác định',
        firstResponseSLA: newTicket.firstResponseSLA || '2 giờ làm việc',
        resolutionSLA: newTicket.resolutionSLA || '3 ngày làm việc',
        eta: newTicket.eta || 'Trong ngày',
      });
    } catch (err) {
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể gửi phiếu yêu cầu lên máy chủ. Vui lòng kiểm tra kết nối hoặc dữ liệu đã nhập và thử lại.';
      setSubmitError(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdTicket) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-md animate-bounce">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
            Đã Tiếp Nhận Yêu Cầu Của Bạn
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Hệ thống đã tiếp nhận và đưa vào hàng chờ xử lý
          </h1>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Mã số phiếu và thời hạn cam kết SLA đã được ghi nhận. Hệ thống đang tự động điều phối kỹ thuật viên phụ trách.
          </p>
        </div>

        {/* Ticket receipt card matching section III.2 */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-left max-w-lg mx-auto space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <span className="text-xs text-slate-500">Mã phiếu:</span>
            <span className="font-mono font-bold text-primary-600 text-base">{createdTicket.id}</span>
          </div>

          <div className="space-y-1">
            <span className="text-xs text-slate-500">Tiêu đề:</span>
            <p className="font-semibold text-slate-800 text-sm">{createdTicket.title}</p>
          </div>

          <div className="flex items-center justify-between py-2 border-y border-slate-100 text-xs">
            <span className="text-slate-500">Mức ưu tiên:</span>
            <span className="font-bold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded border border-rose-200">
              {createdTicket.priorityCode} ({createdTicket.priorityNotice.split(':')[1]?.split('-')[0]?.trim() || 'Theo quy trình'})
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center space-x-1.5 text-slate-600">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Hạn phản hồi đầu tiên:</span>
              </span>
              <span className="font-bold text-slate-900">{createdTicket.firstResponseSLA}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center space-x-1.5 text-slate-600">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>Hạn giải quyết cam kết:</span>
              </span>
              <span className="font-bold text-slate-900">{createdTicket.resolutionSLA}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center space-x-4 pt-4">
          <button
            type="button"
            onClick={() => navigate('/portal/my-tickets')}
            className="px-5 py-2.5 rounded-xl bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 shadow-sm"
          >
            Xem Tiến Độ Yêu Cầu
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatedTicket(null);
              setFileError('');
              setSubmitError('');
              setFormData({
                ticketType: 'INCIDENT',
                category: categories[0].id,
                subCategory: categories[0].subCategories[0],
                title: '',
                description: '',
                impact: 'PERSONAL',
                urgency: 'MEDIUM',
                isClassroomEmergency: false,
                location: '',
                phone: user?.phone || '0912.345.678',
              });
              setAttachments([]);
            }}
            className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Tạo Thêm Yêu Cầu Khác
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link
        to="/portal"
        className="inline-flex items-center space-x-1 text-xs font-medium text-slate-500 hover:text-slate-900"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Quay lại trang chủ portal</span>
      </Link>

      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Gửi Yêu Cầu Hỗ Trợ Kỹ Thuật</h1>
        <p className="text-xs text-slate-500">
          Vui lòng điền thông tin chi tiết để kỹ thuật viên nắm rõ tình trạng và hỗ trợ bạn nhanh nhất có thể.
        </p>
      </div>

      {/* Warning banner if duplicate ticket exists in 24h (Section III.2) */}
      {existingCategoryTicket && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start space-x-3 text-xs text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold text-amber-800">Cảnh báo yêu cầu có thể trùng lặp:</span>
            <p>
              Bạn đang có một yêu cầu đang mở trong cùng danh mục ({existingCategoryTicket.id} - "{existingCategoryTicket.title}"). 
              Nếu là cùng một sự cố, bạn có thể bổ sung phản hồi vào phiếu cũ thay vì tạo phiếu mới.
            </p>
          </div>
        </div>
      )}

      {/* Classroom Emergency Mode Banner (Chế độ khẩn cấp lớp học) */}
      <div className={`p-4 rounded-2xl border transition-all flex items-center justify-between ${
        formData.isClassroomEmergency ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-500/20' : 'bg-slate-50 border-slate-200'
      }`}>
        <div className="flex items-center space-x-3">
          <div className={`p-2.5 rounded-xl ${formData.isClassroomEmergency ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-200 text-slate-600'}`}>
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-slate-900 text-xs block">Sự cố trong giờ giảng trực tiếp tại phòng học</span>
            <span className="text-[11px] text-slate-500">
              Bật chế độ này nếu bạn là Giảng viên đang đứng lớp bị hỏng máy chiếu, micro, mạng. Hệ thống tự động nâng lên P1 Khẩn cấp!
            </span>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer ml-4">
          <input
            type="checkbox"
            checked={formData.isClassroomEmergency}
            onChange={(e) => setFormData({ ...formData, isClassroomEmergency: e.target.checked })}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600"></div>
        </label>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
        {/* 1. Ticket Type Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
            1. Loại Phiếu Yêu Cầu <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ticketTypes.map((t) => {
              const isSelected = formData.ticketType === t.value;
              return (
                <div
                  key={t.value}
                  onClick={() => setFormData({ ...formData, ticketType: t.value })}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    isSelected
                      ? 'border-primary-500 bg-primary-50/70 ring-2 ring-primary-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-bold text-xs text-slate-900 block">{t.label}</span>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">{t.desc}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Category & Subcategory Selection */}
        <div className="space-y-3">
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
            2. Danh Mục & Sự Cố Cụ Thể (2 cấp) <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {categories.map((c) => {
              const Icon = c.icon;
              const isSelected = formData.category === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setFormData({
                      ...formData,
                      category: c.id,
                      subCategory: c.subCategories[0] || '',
                    });
                  }}
                  className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex items-start space-x-3 ${
                    isSelected
                      ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20'
                      : 'border-slate-200 hover:bg-slate-50/80'
                  }`}
                >
                  <div className={`p-2 rounded-lg ${isSelected ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 block leading-tight">{c.name}</span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      {c.subCategories.length} nhóm sự cố con
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Subcategory dropdown */}
          {categories.find((c) => c.id === formData.category) && (
            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-semibold text-slate-600">
                Chọn sự cố con chi tiết:
              </label>
              <select
                value={formData.subCategory}
                onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 bg-slate-50"
              >
                {categories
                  .find((c) => c.id === formData.category)
                  ?.subCategories.map((sub, idx) => (
                    <option key={idx} value={sub}>
                      {sub}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* 3. Issue Title + Smart KB Auto-Deflection */}
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
              3. Tiêu Đề Yêu Cầu <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ví dụ: Wifi phòng học A5.101 chập chờn không kết nối được..."
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            />
          </div>

          {/* Smart Knowledge Base Auto-Deflection Box */}
          {suggestedArticles.length > 0 && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 overflow-hidden transition-all">
              <div className="px-4 py-2.5 bg-indigo-50/90 border-b border-indigo-100 flex items-center justify-between gap-3">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <div className="p-1.5 rounded-lg bg-indigo-600 text-white flex-shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-indigo-950 block truncate">
                      Gợi ý tự khắc phục nhanh ({suggestedArticles.length} bài hướng dẫn phù hợp)
                    </span>
                    <span className="text-[11px] text-indigo-700/80 block truncate">
                      Tham khảo giải pháp tức thì từ Cơ sở tri thức trước khi gửi phiếu chờ kỹ thuật viên
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsKbBoxOpen((prev) => !prev)}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors flex-shrink-0"
                >
                  <span>{isKbBoxOpen ? 'Thu gọn' : 'Mở gợi ý'}</span>
                  {isKbBoxOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {isKbBoxOpen && (
                <div className="p-3 space-y-2">
                  {suggestedArticles.map((art) => (
                    <div
                      key={art.id}
                      onClick={() => handleOpenPreviewArticle(art)}
                      className="p-3 rounded-xl bg-white border border-indigo-100 hover:border-indigo-300 shadow-2xs hover:shadow-xs transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center space-x-2 text-[10px]">
                          <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                            {art.categoryName}
                          </span>
                          <span className="text-slate-400 flex items-center space-x-1">
                            <Eye className="w-3 h-3" />
                            <span>{art.views} lượt xem</span>
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors line-clamp-1">
                          {art.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 line-clamp-1">{art.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPreviewArticle(art);
                        }}
                        className="self-start sm:self-center px-3 py-1.5 rounded-lg bg-indigo-50 group-hover:bg-indigo-600 text-indigo-700 group-hover:text-white text-[11px] font-semibold transition-colors flex-shrink-0"
                      >
                        Xem giải pháp
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Detailed Description */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
            4. Mô Tả Chi Tiết Vấn Đề <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={4}
            placeholder="Mô tả cụ thể triệu chứng, các bước bạn đã làm trước khi lỗi xuất hiện, thông báo lỗi cụ thể (nếu có)..."
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 leading-relaxed"
          ></textarea>
        </div>

        {/* 5. Impact and Urgency (Priority Matrix) */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
              5. Mức Độ Ảnh Hưởng & Mức Khẩn Cấp
            </label>
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-slate-500">Ưu tiên tự động:</span>
              <span className={`px-2.5 py-0.5 rounded-full font-bold border text-[11px] ${priorityLabelMap[calculatedPriority]?.color}`}>
                {priorityLabelMap[calculatedPriority]?.label}
              </span>
            </div>
          </div>

          {/* Impact Selector */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-600 block">Mức ảnh hưởng:</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {impactLevels.map((imp) => {
                const Icon = imp.icon;
                const isSelected = formData.impact === imp.value;
                return (
                  <div
                    key={imp.value}
                    onClick={() => setFormData({ ...formData, impact: imp.value })}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all flex items-start space-x-2.5 ${
                      isSelected
                        ? 'border-primary-500 bg-primary-50/70 ring-2 ring-primary-500/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-slate-600 mt-0.5" />
                    <div>
                      <span className="font-bold text-xs text-slate-900 block">{imp.label}</span>
                      <span className="text-[11px] text-slate-500 block">{imp.desc}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Urgency Selector */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-600 block">Mức khẩn cấp:</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {urgencyLevels.map((lvl) => {
                const isSelected = formData.urgency === lvl.value;
                return (
                  <div
                    key={lvl.value}
                    onClick={() => setFormData({ ...formData, urgency: lvl.value })}
                    className={`p-3 rounded-xl border cursor-pointer transition-all text-left flex flex-col justify-between ${
                      isSelected
                        ? lvl.value === 'HIGH'
                          ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
                          : 'border-primary-500 bg-primary-50/70 ring-2 ring-primary-500/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <span className="font-bold text-xs text-slate-900 block">{lvl.label}</span>
                      <span className="text-[11px] text-slate-500 mt-0.5 block">{lvl.desc}</span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 mt-2 block border-t border-slate-100 pt-1">
                      {lvl.time}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Location and Contact */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
              Vị Trí Làm Việc / Bàn Ngồi
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Ví dụ: Tòa nhà A, Tầng 3, Bàn Marketing 12"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
              Số Điện Thoại Nội Bộ / Di Động
            </label>
            <input
              type="text"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            />
          </div>
        </div>

        {/* 6. Attachments Upload */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
            Đính Kèm Ảnh Chụp Lỗi Hoặc File Log (Tùy chọn)
          </label>

          {/* Hidden native input */}
          <input
            type="file"
            ref={fileInputRef}
            multiple
            onChange={handleFileChange}
            className="hidden"
            accept="image/*,.pdf,.doc,.docx,.txt,.log,.zip,.rar"
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20'
                : 'border-slate-200 hover:border-primary-400 hover:bg-slate-50/60'
            }`}
          >
            <Upload className="w-8 h-8 text-primary-500 mx-auto mb-2" />
            <p className="text-xs text-slate-700 font-medium">
              Kéo thả hình ảnh chụp lỗi vào đây hoặc{' '}
              <span className="text-primary-600 font-bold underline">chọn từ máy tính</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Hỗ trợ JPG, PNG, GIF, WebP, PDF, DOCX, XLSX tối đa 5 tệp, 10MB/file</p>
          </div>

          {fileError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Uploaded Files & Image Previews List */}
          {attachments.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {attachments.map((file, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/80 text-xs shadow-2xs hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                    {file.isImage && file.dataUrl ? (
                      <img
                        src={file.dataUrl}
                        alt={file.name}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-primary-100/70 flex items-center justify-center flex-shrink-0 text-primary-600">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-800 block truncate" title={file.name}>
                        {file.name}
                      </span>
                      <span className="text-[10px] text-slate-400 block">{file.size}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFile(i);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors ml-2"
                    title="Xóa tệp này"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submission Error Banner */}
        {submitError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start justify-between gap-3">
            <div className="flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold block text-rose-900">Không thể gửi yêu cầu hỗ trợ</span>
                <span>{submitError}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubmitError('')}
              className="p-1 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-100 transition-colors flex-shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Submit Button */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <Link
            to="/portal"
            className="text-xs text-slate-500 hover:text-slate-800 font-medium"
          >
            Hủy bỏ
          </Link>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            className="px-6"
          >
            <span>Gửi Yêu Cầu Hỗ Trợ</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </div>
      </form>

      {/* Inline Knowledge Base Solution Preview Modal */}
      {previewArticle && (
        <div
          onClick={() => setPreviewArticleId(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 flex-shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                  {previewArticle.categoryName}
                </span>
                <span className="text-xs text-slate-400 truncate">
                  Cập nhật: {previewArticle.updated}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewArticleId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors flex-shrink-0"
                aria-label="Đóng hướng dẫn"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  {previewArticle.title}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-2 pb-3 border-b border-slate-100">
                  <span>
                    Tác giả: <strong className="text-slate-600">{previewArticle.author}</strong>
                  </span>
                  <span>|</span>
                  <span className="flex items-center space-x-1">
                    <Eye className="w-3.5 h-3.5" />
                    <span>{previewArticle.views} lượt xem</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{previewArticle.likes} hữu ích</span>
                  </span>
                </div>
              </div>

              {previewArticle.summary && (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-950 leading-relaxed">
                  {previewArticle.summary}
                </div>
              )}

              <div className="space-y-1.5">{renderKbContent(previewArticle.content)}</div>
            </div>

            {/* Modal Footer: Deflection Actions */}
            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-shrink-0">
              <span className="text-xs text-slate-500">
                Hướng dẫn này có giúp bạn giải quyết được sự cố?
              </span>
              <div className="flex items-center justify-end space-x-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewArticleId(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                >
                  Tiếp tục gửi phiếu
                </button>
                <button
                  type="button"
                  onClick={handleSelfResolved}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đã tự khắc phục được</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
