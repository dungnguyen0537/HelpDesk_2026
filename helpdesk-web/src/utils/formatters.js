export function parseTimestampMs(dateInput) {
  if (dateInput == null || dateInput === '') return NaN;
  if (typeof dateInput === 'number') {
    return Number.isFinite(dateInput) ? dateInput : NaN;
  }
  const raw = String(dateInput).trim();
  if (!raw) return NaN;
  if (/^\d{12,15}$/.test(raw)) {
    const num = Number(raw);
    if (Number.isFinite(num)) return num;
  }
  const parsed = new Date(raw).getTime();
  if (!Number.isNaN(parsed)) return parsed;

  // Fallback for "HH:mm - dd/MM/yyyy" or "dd/MM/yyyy HH:mm"
  const vnMatch = raw.match(
    /(?:(\d{1,2}):(\d{2})\s*[-·,]?\s*)?(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*[-·,]?\s*(\d{1,2}):(\d{2}))?/
  );
  if (vnMatch) {
    const day = Number(vnMatch[3]);
    const month = Number(vnMatch[4]) - 1;
    const year = Number(vnMatch[5]);
    const hour = Number(vnMatch[1] ?? vnMatch[6] ?? 0);
    const minute = Number(vnMatch[2] ?? vnMatch[7] ?? 0);
    const fallbackDate = new Date(year, month, day, hour, minute);
    if (!Number.isNaN(fallbackDate.getTime())) return fallbackDate.getTime();
  }
  return NaN;
}

export function formatDate(dateString) {
  if (!dateString) return '--';
  const ms = parseTimestampMs(dateString);
  if (Number.isNaN(ms)) return String(dateString);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatTimeAgo(dateString, nowMs = Date.now()) {
  if (!dateString) return '';
  const pastMs = parseTimestampMs(dateString);
  if (Number.isNaN(pastMs)) return '';
  const diffInSeconds = Math.max(0, Math.floor((nowMs - pastMs) / 1000));

  if (diffInSeconds < 60) return 'Vừa xong';
  const minutes = Math.floor(diffInSeconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return formatDate(pastMs);
}

/**
 * Formats a ticket comment timestamp accurately.
 * - While ticket is active (isClosed = false): shows live relative time ("Vừa xong", "1 phút trước", "2 giờ trước")
 *   paired with exact HH:mm (or dd/MM/yyyy if older than 24h), updating as nowMs ticks every minute.
 * - Once ticket is closed/cancelled (isClosed = true): shows frozen exact timestamp (HH:mm - dd/MM/yyyy)
 *   so archived tickets never keep ticking or stay stuck on "Vừa xong".
 */
export function formatCommentTimestamp(comment, nowMs = Date.now(), isTicketClosed = false) {
  if (!comment) return '';

  let tsMs = parseTimestampMs(comment.createdAt);
  // Recover timestamp from numeric Date.now() comment ID for legacy persisted localStorage comments
  if (Number.isNaN(tsMs) && typeof comment.id === 'number' && comment.id >= 1600000000000) {
    tsMs = comment.id;
  }

  if (Number.isNaN(tsMs)) {
    if (comment.time && comment.time !== 'Vừa xong') return String(comment.time);
    return isTicketClosed ? '--' : 'Vừa xong';
  }

  const dateObj = new Date(tsMs);
  const hhmm = dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const ddmmyyyy = dateObj.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (isTicketClosed) {
    return `${hhmm} · ${ddmmyyyy}`;
  }

  const diffSeconds = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSeconds < 60) {
    return `Vừa xong (${hhmm})`;
  }
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) {
    return `${minutes} phút trước (${hhmm})`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} giờ trước (${hhmm})`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} ngày trước (${hhmm} ${ddmmyyyy})`;
  }
  return `${hhmm} · ${ddmmyyyy}`;
}

export function formatBytes(bytes, decimals = 1) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Normalizes system status-transition comment text so raw enum headers like
 * "[Cập nhật trạng thái sang RESOLVED]: ..." or "[Cập nhật trạng thái sang CLOSED]: ..."
 * are hidden and replaced with clean multi-line human-readable Vietnamese blocks.
 */
export function formatTicketCommentContent(rawContent = '') {
  const text = String(rawContent ?? '').trim();
  if (!text) return '';

  // 1. Resolution comment (legacy or single-line)
  const resolvedMatch = text.match(
    /^(?:\[Cập nhật trạng thái sang RESOLVED\]:\s*)?(?:Đã hỗ trợ xử lý thành công\s*\r?\n)?Nguyên nhân:\s*([\s\S]*?)(?:\.\s+|\r?\n+)Giải pháp:\s*([\s\S]*)$/i
  );
  if (resolvedMatch && (/^\[Cập nhật trạng thái sang RESOLVED\]:/i.test(text) || /^Đã hỗ trợ xử lý thành công/i.test(text))) {
    return [
      'Đã hỗ trợ xử lý thành công',
      `Nguyên nhân: ${resolvedMatch[1].trim()}`,
      `Giải pháp: ${resolvedMatch[2].trim()}`,
    ].join('\n');
  }

  if (/^\[Cập nhật trạng thái sang RESOLVED\]:/i.test(text)) {
    const body = text.replace(/^\[Cập nhật trạng thái sang RESOLVED\]:\s*/i, '').trim();
    return body ? `Đã hỗ trợ xử lý thành công\n${body}` : 'Đã hỗ trợ xử lý thành công';
  }

  // 2. Customer rating & close comment
  const closedRatingMatch = text.match(
    /^(?:\[Cập nhật trạng thái sang CLOSED\]:\s*)?(?:Người dùng đã đóng ticket\s*\r?\n)?Đánh giá\s*:?\s*(\d+\/5\s*sao)\s*(?:[:\-—]\s*([\s\S]*))?$/i
  );
  if (closedRatingMatch && (/^\[Cập nhật trạng thái sang CLOSED\]:/i.test(text) || /^Người dùng đã đóng ticket/i.test(text))) {
    const scorePart = closedRatingMatch[1].trim();
    const feedbackPart = (closedRatingMatch[2] || '').trim();
    return [
      'Người dùng đã đóng ticket',
      feedbackPart ? `Đánh giá: ${scorePart} — ${feedbackPart}` : `Đánh giá: ${scorePart}`,
    ].join('\n');
  }

  if (/^\[Cập nhật trạng thái sang CLOSED\]:/i.test(text)) {
    const body = text.replace(/^\[Cập nhật trạng thái sang CLOSED\]:\s*/i, '').trim();
    return body ? `Người dùng đã đóng ticket\n${body}` : 'Người dùng đã đóng ticket';
  }

  // 3. Reopen / Cancel / Other legacy status tags
  if (/^\[Cập nhật trạng thái sang IN_PROGRESS\]:/i.test(text)) {
    const body = text
      .replace(/^\[Cập nhật trạng thái sang IN_PROGRESS\]:\s*/i, '')
      .replace(/^Mở lại phiếu:\s*/i, '')
      .trim();
    return body ? `Người dùng đã mở lại ticket\nLý do: ${body}` : 'Người dùng đã mở lại ticket';
  }

  if (/^\[Cập nhật trạng thái sang CANCELLED\]:/i.test(text)) {
    const body = text
      .replace(/^\[Cập nhật trạng thái sang CANCELLED\]:\s*/i, '')
      .replace(/^Lý do:\s*/i, '')
      .trim();
    return body ? `Người dùng đã hủy ticket\nLý do: ${body}` : 'Người dùng đã hủy ticket';
  }

  if (/^\[Cập nhật trạng thái sang [A-Z_]+\]:/i.test(text)) {
    return text.replace(/^\[Cập nhật trạng thái sang [A-Z_]+\]:\s*/i, '').trim();
  }

  return text;
}
