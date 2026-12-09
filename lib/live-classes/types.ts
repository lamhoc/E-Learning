/**
 * Kiểu dữ liệu & tiện ích dùng chung (isomorphic) cho tính năng Lớp học trực tuyến (Live Classes).
 */

export type LiveClassStatus = 'live' | 'ended';
export type LiveClassRole = 'teacher' | 'student';
export type LiveClassMessageRole = LiveClassRole | 'system';
export type LiveClassSignalType = 'offer' | 'answer' | 'ice' | 'media-state';

export type LiveClassOptionItem = {
  id: string;
  name: string;
  classCode: string;
  subjectName: string;
};

export type LiveParticipantMediaState = {
  camOn: boolean;
  micOn: boolean;
  screenSharing: boolean;
  /** ID phiên trình duyệt duy nhất mỗi lần mount phòng — dùng phát hiện peer vừa F5 reload để tái thiết lập WebRTC */
  instanceId?: string;
};

export type LiveClassParticipantRecord = {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  studentCode: string | null;
  role: LiveClassRole;
  joinedAt: string;
  leftAt: string | null;
  lastHeartbeatAt: string;
  durationSeconds: number;
  isOnline: boolean;
  mediaState?: LiveParticipantMediaState;
};

export type LiveClassSummary = {
  id: string;
  title: string;
  classId: string | null;
  className: string | null;
  subjectName: string | null;
  teacherId: string;
  teacherName: string;
  roomCode: string;
  status: LiveClassStatus;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  participantCount: number;
  studentCount: number;
  onlineCount: number;
};

export type LiveClassHistoryDetail = LiveClassSummary & {
  participants: LiveClassParticipantRecord[];
};

export type LiveClassChatMessage = {
  id: string;
  sessionId: string;
  senderId: string;
  senderName: string;
  senderRole: LiveClassMessageRole;
  content: string;
  createdAt: string;
};

export type LiveClassSignalItem = {
  seqId?: number;
  id: string;
  fromUserId: string;
  toUserId: string;
  signalType: LiveClassSignalType;
  payload: Record<string, unknown>;
  createdAt: string;
};

/**
 * Định dạng thời lượng bằng tiếng Việt dễ đọc (VD: "45 phút 12 giây", "1 giờ 12 phút").
 */
export function formatDurationVietnamese(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  if (hours > 0) {
    return minutes > 0
      ? `${hours} giờ ${minutes} phút ${seconds} giây`
      : `${hours} giờ ${seconds} giây`;
  }
  if (minutes > 0) {
    return `${minutes} phút ${seconds} giây`;
  }
  return `${seconds} giây`;
}

/**
 * Định dạng đồng hồ đếm thời gian buổi học (HH:MM:SS).
 */
export function formatClockTimer(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

/**
 * Định dạng ngày giờ Việt Nam gọn rõ (DD/MM/YYYY HH:mm:ss).
 */
export function formatDateTimeVi(iso: string | null | undefined, includeSeconds = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
  }).format(d);
}

export function formatTimeOnlyVi(iso: string | null | undefined, includeSeconds = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
  }).format(d);
}

export function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'U';
  const parts = clean.split(/[\s@.]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toLocaleUpperCase();
}

/**
 * Tạo nội dung CSV kèm UTF-8 BOM (\uFEFF) xuất danh sách điểm danh buổi học trực tuyến.
 */
export function buildAttendanceCsvContent(detail: LiveClassHistoryDetail): string {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? '');
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines: string[] = [];
  lines.push([esc('BÁO CÁO ĐIỂM DANH LỚP HỌC TRỰC TUYẾN — ĐẠI HỌC LẠC HỒNG')].join(','));
  lines.push([esc('Tên buổi học'), esc(detail.title)].join(','));
  lines.push([esc('Lớp học phần'), esc(detail.className || 'Mở chung cho tất cả sinh viên')].join(','));
  lines.push([esc('Giảng viên'), esc(detail.teacherName)].join(','));
  lines.push([esc('Bắt đầu'), esc(formatDateTimeVi(detail.startedAt, true))].join(','));
  lines.push([esc('Kết thúc'), esc(formatDateTimeVi(detail.endedAt, true))].join(','));
  lines.push([esc('Tổng thời lượng'), esc(formatDurationVietnamese(detail.durationSeconds))].join(','));
  lines.push([esc('Tổng người tham gia'), esc(detail.participantCount)].join(','));
  lines.push('');
  lines.push(
    [
      'STT',
      'Họ và tên',
      'MSSV',
      'Email',
      'Vai trò',
      'Giờ vào',
      'Giờ ra',
      'Thời lượng tham gia',
    ]
      .map(esc)
      .join(','),
  );

  detail.participants.forEach((p, idx) => {
    lines.push(
      [
        idx + 1,
        p.fullName,
        p.studentCode || '—',
        p.email,
        p.role === 'teacher' ? 'Giảng viên' : 'Sinh viên',
        formatDateTimeVi(p.joinedAt, true),
        formatDateTimeVi(p.leftAt, true),
        formatDurationVietnamese(p.durationSeconds),
      ]
        .map(esc)
        .join(','),
    );
  });

  return '\uFEFF' + lines.join('\r\n');
}

export function triggerCsvDownload(csvWithBom: string, fileNameBase: string): void {
  const safeBase = fileNameBase
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 60);
  const blob = new Blob([csvWithBom], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase || 'diem_danh_lop_truc_tuyen'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
