'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Eraser,
  ImagePlus,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PenTool,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  SquareSplitHorizontal,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  formatClockTimer,
  formatTimeOnlyVi,
  getInitials,
  type LiveClassChatMessage,
  type LiveClassParticipantRecord,
  type LiveClassRole,
  type LiveClassSignalItem,
  type LiveClassSummary,
  type LiveParticipantMediaState,
} from '@/lib/live-classes/types';
import { LiveMicVuMeter, RemoteAudioPlayer, VideoTile } from './media-player';

type CurrentRoomUser = {
  id: string;
  fullName: string;
  email: string;
  studentCode: string | null;
  role: LiveClassRole;
};

type LiveRoomClientProps = {
  initialSession: LiveClassSummary;
  initialMessages: LiveClassChatMessage[];
  currentUser: CurrentRoomUser;
};

type ScreenShareMode = 'none' | 'display' | 'whiteboard' | 'slides' | 'rear-cam';

type PeerEntry = {
  pc: RTCPeerConnection;
  localPcId: string;
  remotePcId?: string;
  ctrlChannel: RTCDataChannel | null;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  remoteInstanceId?: string;
  createdAt: number;
  recoveryStage: 0 | 1 | 2;
  forceRelay: boolean;
  watchdogTimer: ReturnType<typeof setTimeout> | null;
  /** Đang gom ICE để nhúng trực tiếp vào SDP -> tạm không gửi trickle ICE riêng lẻ (giảm số vòng HTTP signaling). */
  holdTrickle: boolean;
};

type RemoteMediaOverride = {
  camOn: boolean;
  micOn: boolean;
  screenSharing: boolean;
  seq: number;
  instanceId?: string;
  updatedAt: number;
};

type DeviceOption = {
  deviceId: string;
  label: string;
};

type PeerNetworkTelemetry = {
  peerId: string;
  iceState: RTCIceConnectionState;
  isRelay: boolean;
  transportLabel: 'Relay (TURN)' | 'P2P trực tiếp' | 'Đang dò đường...';
  localCandidateType: string;
  remoteCandidateType: string;
  protocol: string;
  audioRxBytes: number;
  audioRxPackets: number;
  audioKbps: number;
  videoRxBytes: number;
  videoFramesDecoded: number;
  videoKbps: number;
  opusFecEnabled: boolean;
  opusDtxDisabled: boolean;
};

/**
 * Cụm STUN + 2 cụm TURN Relay đa giao thức (UDP + TCP + TLS 443) đã kiểm chứng sống thực tế qua `iceTransportPolicy: 'relay'`.
 * Dùng làm cấu hình dự phòng tức thì nếu request `/api/live-classes/ice-servers` gặp trễ mạng.
 */
const FALLBACK_VERIFIED_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  {
    urls: [
      'turn:turn.quickblox.com:3478?transport=udp',
      'turn:turn.quickblox.com:3478?transport=tcp',
    ],
    username: 'quickblox',
    credential: 'baccb97ba2d92d71e26eb9886da5f1e0',
  },
  {
    urls: ['turns:turn.evan-brass.net:443?transport=tcp'],
    username: 'user',
    credential: 'password',
  },
];

const WHITEBOARD_COLORS = ['#38BDF8', '#34D399', '#FBBF24', '#FB7185', '#FFFFFF'];

function isGlobalRelayForced(): boolean {
  if (typeof window === 'undefined') return false;
  if ((window as unknown as { __LIVE_FORCE_RELAY?: boolean }).__LIVE_FORCE_RELAY === true) {
    return true;
  }
  try {
    return new URLSearchParams(window.location.search).get('ice') === 'relay';
  } catch {
    return false;
  }
}

function createClientInstanceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `inst-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function classifyMediaErrorMessage(err: unknown, contextLabel: string): string {
  const name = err instanceof Error ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return `Trình duyệt chưa được cấp quyền ${contextLabel}. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép rồi thử lại.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return `Không tìm thấy thiết bị ${contextLabel} trên máy của bạn.`;
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return `${contextLabel} đang bị ứng dụng khác (Zoom, Google Meet, OBS...) chiếm quyền. Hãy đóng ứng dụng đó rồi bật lại.`;
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return `Thiết bị ${contextLabel} đã chọn không hỗ trợ cấu hình này. Đang thử chuyển về thiết bị mặc định.`;
    default:
      return `Không thể khởi động ${contextLabel}. Vui lòng kiểm tra thiết bị và quyền trình duyệt.`;
  }
}

function buildAudioConstraints(deviceId?: string): MediaTrackConstraints {
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
  };
}

/**
 * Tối ưu dòng `a=fmtp` của codec Opus trong SDP:
 * - Bật sửa lỗi mất gói trên đường truyền (`useinbandfec=1`).
 * - Tắt DTX / Voice Gate quá gắt (`usedtx=0`) để micro PC/Laptop không bị cắt cụt đầu/cuối câu nói.
 * - Giữ mức bitrate ổn định (`maxaveragebitrate=64000`).
 */
function optimizeOpusSdp(sdp: string | undefined): string {
  if (!sdp) return '';
  const lines = sdp.split('\r\n');
  const opusPayloads: string[] = [];
  for (const line of lines) {
    const m = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
    if (m) opusPayloads.push(m[1]);
  }
  if (opusPayloads.length === 0) return sdp;

  const updated = [...lines];
  for (const pt of opusPayloads) {
    const fmtpPrefix = `a=fmtp:${pt} `;
    const fmtpIdx = updated.findIndex((l) => l.startsWith(fmtpPrefix));
    if (fmtpIdx !== -1) {
      let params = updated[fmtpIdx].slice(fmtpPrefix.length).trim();
      if (/useinbandfec=\d+/i.test(params)) {
        params = params.replace(/useinbandfec=\d+/gi, 'useinbandfec=1');
      } else {
        params = params ? `${params};useinbandfec=1` : 'useinbandfec=1';
      }
      if (/usedtx=\d+/i.test(params)) {
        params = params.replace(/usedtx=\d+/gi, 'usedtx=0');
      } else {
        params = `${params};usedtx=0`;
      }
      if (!/maxaveragebitrate=\d+/i.test(params)) {
        params = `${params};maxaveragebitrate=64000`;
      }
      updated[fmtpIdx] = `${fmtpPrefix}${params}`;
    } else {
      const rtpmapIdx = updated.findIndex((l) => l.startsWith(`a=rtpmap:${pt} `));
      if (rtpmapIdx !== -1) {
        updated.splice(
          rtpmapIdx + 1,
          0,
          `a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=0;maxaveragebitrate=64000`,
        );
      }
    }
  }
  return updated.join('\r\n');
}

function buildVideoConstraints(deviceId?: string): MediaTrackConstraints {
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
    width: { ideal: 640, max: 1280 },
    height: { ideal: 360, max: 720 },
    frameRate: { ideal: 15, max: 24 },
  };
}

/**
 * Đăng ký listener TRƯỚC khi gọi `setLocalDescription` để gom ICE candidate (tối đa ~900ms) nhúng thẳng vào SDP.
 * Không bao giờ bỏ lỡ candidate đã cấp phát sẵn từ `iceCandidatePoolSize: 10`; kết thúc sớm sau 120ms kể từ khi có candidate `relay` đầu tiên!
 */
function armIceGatheringForSdp(
  pc: RTCPeerConnection,
  relayOnly: boolean,
  maxMs = 900,
): { wait: () => Promise<void>; cancel: () => void } {
  let done = false;
  let sawUseful = false;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  let resolver: (() => void) | null = null;

  const cleanup = () => {
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
    pc.removeEventListener('icegatheringstatechange', onState);
    pc.removeEventListener('icecandidate', onCandidate);
  };

  const finish = () => {
    if (done) return;
    done = true;
    cleanup();
    resolver?.();
  };

  const onState = () => {
    if (pc.iceGatheringState === 'complete' || pc.signalingState === 'closed') {
      finish();
    }
  };

  const onCandidate = (ev: RTCPeerConnectionIceEvent) => {
    if (!ev.candidate) {
      finish();
      return;
    }
    const typ = ev.candidate.type || (/ typ (\w+)/.exec(ev.candidate.candidate)?.[1] ?? '');
    const useful = relayOnly ? typ === 'relay' : typ === 'relay' || typ === 'srflx';
    if (useful) {
      sawUseful = true;
      if (resolver && !settleTimer) {
        settleTimer = setTimeout(finish, 80);
      }
    }
  };

  pc.addEventListener('icegatheringstatechange', onState);
  pc.addEventListener('icecandidate', onCandidate);

  return {
    wait: () => {
      if (done || pc.iceGatheringState === 'complete' || pc.signalingState === 'closed') {
        finish();
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        resolver = resolve;
        const existingSdp = pc.localDescription?.sdp ?? '';
        const hasInSdp = relayOnly
          ? / typ relay/.test(existingSdp)
          : / typ (relay|srflx)/.test(existingSdp);
        if (sawUseful || hasInSdp) {
          settleTimer = setTimeout(finish, 80);
        }
        maxTimer = setTimeout(finish, maxMs);
      });
    },
    cancel: () => {
      done = true;
      cleanup();
      resolver?.();
    },
  };
}

function findTransceiverByKind(
  pc: RTCPeerConnection,
  kind: 'audio' | 'video',
): RTCRtpTransceiver | undefined {
  return pc
    .getTransceivers()
    .find((t) => t.receiver?.track?.kind === kind || t.sender?.track?.kind === kind);
}

function paintInitialWhiteboardCanvas(canvas: HTMLCanvasElement, presenterName: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0B1628';
  ctx.fillRect(0, 0, w, h);

  // Lưới bảng học trực quan
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 40; x < w; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 60; y < h; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Thanh tiêu đề bảng trắng
  ctx.fillStyle = '#13233F';
  ctx.fillRect(0, 0, w, 56);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(0, 54, w, 2);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`BẢNG TRẮNG TRỰC TUYẾN — ${presenterName}`, 24, 35);
}

export function LiveRoomClient({
  initialSession,
  initialMessages,
  currentUser,
}: LiveRoomClientProps) {
  const router = useRouter();
  const isTeacher = currentUser.role === 'teacher';
  const normalizedMyId = currentUser.id.toLowerCase();

  // ── Session & Room State ──
  const [sessionStatus, setSessionStatus] = useState<'live' | 'ended'>(initialSession.status);
  const [isRoomJoined, setIsRoomJoined] = useState(false);
  const [participants, setParticipants] = useState<LiveClassParticipantRecord[]>([]);
  const [messages, setMessages] = useState<LiveClassChatMessage[]>(initialMessages);
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(initialSession.durationSeconds || 0);

  // ── Local Hardware & Media State ──
  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [screenShareMode, setScreenShareMode] = useState<ScreenShareMode>('none');
  const [localDisplayStream, setLocalDisplayStream] = useState<MediaStream | null>(null);
  const [localVideoTrackId, setLocalVideoTrackId] = useState<string | null>(null);
  const [localAudioTrackId, setLocalAudioTrackId] = useState<string | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [secureContextWarning, setSecureContextWarning] = useState<string | null>(null);
  const [isTogglingCam, setIsTogglingCam] = useState(false);
  const [isTogglingMic, setIsTogglingMic] = useState(false);
  const [isTogglingScreen, setIsTogglingScreen] = useState(false);

  // ── Mobile Presentation (Whiteboard / Slides / Rear Camera) State ──
  const [mobilePresentModalOpen, setMobilePresentModalOpen] = useState(false);
  const [whiteboardColor, setWhiteboardColor] = useState<string>(WHITEBOARD_COLORS[0]);
  const [slideImages, setSlideImages] = useState<string[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  // ── Device Selector & Network Telemetry State ──
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [videoDevices, setVideoDevices] = useState<DeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<DeviceOption[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string>('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>('');
  const [hasVerifiedTurn, setHasVerifiedTurn] = useState<boolean>(true);
  const [networkTelemetry, setNetworkTelemetry] = useState<Record<string, PeerNetworkTelemetry>>({});

  // ── Remote WebRTC Media & Connection State ──
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteAudioStreams, setRemoteAudioStreams] = useState<Record<string, MediaStream>>({});
  const [peerConnStates, setPeerConnStates] = useState<Record<string, RTCIceConnectionState>>({});
  const [peerRecoveringBadges, setPeerRecoveringBadges] = useState<Record<string, boolean>>({});
  const [remoteMediaOverrides, setRemoteMediaOverrides] = useState<
    Record<string, RemoteMediaOverride>
  >({});
  const [fallbackScreenFrames, setFallbackScreenFrames] = useState<Record<string, string>>({});
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [playbackNonce, setPlaybackNonce] = useState(0);

  // ── Layout, Sidebars & Modals ──
  const [layoutMode, setLayoutMode] = useState<'spotlight' | 'grid'>('spotlight');
  const [pinnedUserId, setPinnedUserId] = useState<string | null>(null);
  const [sidePanel, setSidePanel] = useState<'none' | 'chat' | 'participants'>('none');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [isLeavingRoom, setIsLeavingRoom] = useState(false);
  const [endedNotice, setEndedNotice] = useState<string | null>(null);

  // ── Core Mutable Refs ──
  const iceServersRef = useRef<RTCIceServer[]>(FALLBACK_VERIFIED_ICE_SERVERS);
  const forceRelayPeersRef = useRef<Set<string>>(new Set());
  const peerFirstSeenAtRef = useRef<Map<string, number>>(new Map());
  const roomJoinedAtMsRef = useRef<number>(Date.now());
  const prevNetStatsRef = useRef<
    Map<string, { ts: number; audioBytes: number; videoBytes: number }>
  >(new Map());

  const clientInstanceIdRef = useRef<string>(createClientInstanceId());
  const pcEpochSeqRef = useRef<number>(0);
  const localMediaSeqRef = useRef<number>(0);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenShareModeRef = useRef<ScreenShareMode>('none');
  const screenAudioMixCtxRef = useRef<AudioContext | null>(null);
  const mixedAudioTrackRef = useRef<MediaStreamTrack | null>(null);

  // Offscreen canvas & timer cho Bảng trắng / Slide trên Mobile
  const whiteboardBufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const presentationStreamCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const presentationTickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const slideImageElementsRef = useRef<HTMLImageElement[]>([]);
  const currentSlideIndexRef = useRef<number>(0);
  const slideFileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingWhiteboardRef = useRef(false);
  const lastDrawPointRef = useRef<{ x: number; y: number } | null>(null);
  const whiteboardColorRef = useRef<string>(WHITEBOARD_COLORS[0]);

  const camOnRef = useRef(false);
  const micOnRef = useRef(false);
  const screenSharingRef = useRef(false);
  const selectedVideoDeviceIdRef = useRef('');
  const selectedAudioDeviceIdRef = useRef('');

  const peerMapRef = useRef<Map<string, PeerEntry>>(new Map());
  const remoteStreamMapRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteAudioStreamMapRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceMapRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const outgoingIceBatchRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const outgoingIceTimerRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const remoteMediaRegistryRef = useRef<Map<string, HTMLMediaElement>>(new Map());

  const isPollingSignalsRef = useRef(false);
  const isPollingMessagesRef = useRef(false);
  const isUploadingScreenFrameRef = useRef(false);
  const hasCleanedUpRef = useRef(false);
  const hasExplicitlyExitedRef = useRef(false);
  const pendingUnmountLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidePanelRef = useRef(sidePanel);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const knownMessageIdsRef = useRef<Set<string>>(new Set(initialMessages.map((m) => m.id)));
  const triggerQuickSignalPollRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    whiteboardColorRef.current = whiteboardColor;
  }, [whiteboardColor]);

  useEffect(() => {
    sidePanelRef.current = sidePanel;
    if (sidePanel === 'chat') {
      setUnreadChatCount(0);
    }
  }, [sidePanel]);

  useEffect(() => {
    if (sidePanel === 'chat') {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, sidePanel]);

  useEffect(() => {
    if (!mediaNotice) return;
    const t = setTimeout(() => setMediaNotice(null), 6500);
    return () => clearTimeout(t);
  }, [mediaNotice]);

  // ── Live Session Clock ──
  useEffect(() => {
    if (sessionStatus !== 'live') return;
    const startMs = Date.parse(initialSession.startedAt);
    const updateClock = () => {
      if (!Number.isNaN(startMs)) {
        setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, [initialSession.startedAt, sessionStatus]);

  // ── Media Element Registry & Global First-Interaction Audio Unlocker ──
  const registerMediaEl = useCallback((key: string, el: HTMLMediaElement | null) => {
    if (el) {
      remoteMediaRegistryRef.current.set(key, el);
    } else {
      remoteMediaRegistryRef.current.delete(key);
    }
  }, []);

  const handleAutoplayBlocked = useCallback(() => {
    setAudioAutoplayBlocked(true);
  }, []);

  const handleUnlockAudio = useCallback(() => {
    let anyBlocked = false;
    remoteMediaRegistryRef.current.forEach((el) => {
      el.muted = false;
      el.volume = 1.0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err: unknown) => {
          if (err instanceof Error && err.name === 'NotAllowedError') {
            anyBlocked = true;
          }
        });
      }
    });
    if (!anyBlocked) {
      setAudioAutoplayBlocked(false);
    }
    setPlaybackNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const unlockOnGesture = () => {
      let hasPausedAudio = false;
      remoteMediaRegistryRef.current.forEach((el) => {
        if (el.paused || el.muted) {
          hasPausedAudio = true;
          el.muted = false;
          el.volume = 1.0;
          void el.play().catch(() => {});
        }
      });
      if (hasPausedAudio || audioAutoplayBlocked) {
        setAudioAutoplayBlocked(false);
      }
    };

    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('touchstart', unlockOnGesture, { passive: true });
    window.addEventListener('click', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('touchstart', unlockOnGesture);
      window.removeEventListener('click', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, [audioAutoplayBlocked]);

  // ── Helpers for Active Local Tracks & Composed Preview Stream ──
  const getActiveLocalVideoTrack = useCallback((): MediaStreamTrack | null => {
    if (screenSharingRef.current) {
      const screenTrack = screenStreamRef.current
        ?.getVideoTracks()
        .find((t) => t.readyState === 'live');
      if (screenTrack) return screenTrack;
    }
    if (camOnRef.current) {
      const camTrack = camStreamRef.current
        ?.getVideoTracks()
        .find((t) => t.readyState === 'live');
      if (camTrack) return camTrack;
    }
    return null;
  }, []);

  const getActiveLocalAudioTrack = useCallback((): MediaStreamTrack | null => {
    if (screenSharingRef.current && mixedAudioTrackRef.current?.readyState === 'live') {
      return mixedAudioTrackRef.current;
    }
    const audioTrack = micStreamRef.current
      ?.getAudioTracks()
      .find((t) => t.readyState === 'live');
    return audioTrack ?? null;
  }, []);

  const rebuildLocalDisplayStream = useCallback(() => {
    const videoTrack = getActiveLocalVideoTrack();
    const audioTrack = getActiveLocalAudioTrack();
    const tracks: MediaStreamTrack[] = [];
    if (videoTrack) tracks.push(videoTrack);
    if (audioTrack) tracks.push(audioTrack);

    setLocalVideoTrackId(videoTrack?.id ?? null);
    setLocalAudioTrackId(audioTrack?.id ?? null);
    setLocalDisplayStream(tracks.length > 0 ? new MediaStream(tracks) : null);
  }, [getActiveLocalAudioTrack, getActiveLocalVideoTrack]);

  // ── Enumerate Camera & Micro Devices ──
  const refreshMediaDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids: DeviceOption[] = [];
      const auds: DeviceOption[] = [];
      let camIdx = 1;
      let micIdx = 1;

      for (const d of devices) {
        if (d.kind === 'videoinput') {
          vids.push({
            deviceId: d.deviceId,
            label: d.label?.trim() || `Camera ${camIdx++}`,
          });
        } else if (d.kind === 'audioinput') {
          auds.push({
            deviceId: d.deviceId,
            label: d.label?.trim() || `Micro ${micIdx++}`,
          });
        }
      }

      setVideoDevices(vids);
      setAudioDevices(auds);

      const activeVidId = camStreamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
      if (activeVidId) {
        selectedVideoDeviceIdRef.current = activeVidId;
        setSelectedVideoDeviceId(activeVidId);
      } else if (!selectedVideoDeviceIdRef.current && vids[0]?.deviceId) {
        selectedVideoDeviceIdRef.current = vids[0].deviceId;
        setSelectedVideoDeviceId(vids[0].deviceId);
      }

      const activeAudId = micStreamRef.current?.getAudioTracks()[0]?.getSettings?.().deviceId;
      if (activeAudId) {
        selectedAudioDeviceIdRef.current = activeAudId;
        setSelectedAudioDeviceId(activeAudId);
      } else if (!selectedAudioDeviceIdRef.current && auds[0]?.deviceId) {
        selectedAudioDeviceIdRef.current = auds[0].deviceId;
        setSelectedAudioDeviceId(auds[0].deviceId);
      }
    } catch {
      // Ignore device enumeration errors
    }
  }, []);

  // ── Signal Sending Helpers (Tuần tự FIFO cho offer/answer/ice; media-state chạy độc lập để không bao giờ chắn gói Offer/Answer!) ──
  const signalSendChainRef = useRef<Promise<void>>(Promise.resolve());

  const sendSignal = useCallback(
    async (
      signalType: 'offer' | 'answer' | 'ice' | 'media-state',
      toUserId: string,
      payload: Record<string, unknown>,
    ) => {
      if (hasCleanedUpRef.current) return;
      if (signalType !== 'media-state' && toUserId.toLowerCase() === normalizedMyId) return;

      const doFetch = async () => {
        if (hasCleanedUpRef.current) return;
        try {
          await fetch(`/api/live-classes/${initialSession.id}/signal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({
              signalType,
              toUserId,
              payload: {
                ...payload,
                instanceId: clientInstanceIdRef.current,
              },
            }),
          });
        } catch {
          // Ignore transient network drops; next poll / ICE restart recovers
        }
      };

      // `media-state` ghi vào bảng `live_class_participants` độc lập -> không xếp hàng chặn `offer`/`answer`!
      if (signalType === 'media-state') {
        await doFetch();
        return;
      }

      const task = signalSendChainRef.current.then(doFetch);
      signalSendChainRef.current = task.catch(() => {});
      await task;
    },
    [initialSession.id, normalizedMyId],
  );

  const broadcastMediaState = useCallback(
    (next: Partial<LiveParticipantMediaState>) => {
      const seq = ++localMediaSeqRef.current;
      const payload = {
        camOn: next.camOn ?? camOnRef.current,
        micOn: next.micOn ?? micOnRef.current,
        screenSharing: next.screenSharing ?? screenSharingRef.current,
        seq,
      };

      // 1. Truyền tức thì qua RTCDataChannel nếu đã mở (< 50ms)
      const dcMessage = JSON.stringify({
        type: 'media-state',
        ...payload,
        instanceId: clientInstanceIdRef.current,
      });
      peerMapRef.current.forEach((entry) => {
        if (entry.ctrlChannel && entry.ctrlChannel.readyState === 'open') {
          try {
            entry.ctrlChannel.send(dcMessage);
          } catch {
            // Ignore transient datachannel send error
          }
        }
      });

      // 2. Đồng bộ trực tiếp lên bảng `dbo.live_class_participants` & `live_class_signals` trên SQL Server
      void sendSignal('media-state', '*', payload);
    },
    [sendSignal],
  );

  // ── Remote Stream Publishing (Tách luồng Audio độc lập + Luồng tổng hợp cho Video/Stats) ──
  const publishRemoteStream = useCallback((peerUserId: string) => {
    const persistent = remoteStreamMapRef.current.get(peerUserId);
    if (!persistent) {
      setRemoteStreams((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
      setRemoteAudioStreams((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
      return;
    }

    const liveTracks = persistent.getTracks().filter((t) => t.readyState === 'live');
    const liveAudioTracks = liveTracks.filter((t) => t.kind === 'audio');

    setRemoteStreams((prev) => ({
      ...prev,
      [peerUserId]: new MediaStream(liveTracks),
    }));

    if (liveAudioTracks.length > 0) {
      const primaryAudioTrack = liveAudioTracks[0];
      const existingAudio = remoteAudioStreamMapRef.current.get(peerUserId);
      const existingTrack = existingAudio?.getAudioTracks().find((t) => t.readyState === 'live');
      // Chỉ tạo lại remoteAudioStream khi ID track thực sự thay đổi để không bao giờ reset <audio>.srcObject!
      if (!existingAudio || existingTrack?.id !== primaryAudioTrack.id) {
        const dedicatedAudio = new MediaStream(liveAudioTracks);
        remoteAudioStreamMapRef.current.set(peerUserId, dedicatedAudio);
        setRemoteAudioStreams((prev) => ({
          ...prev,
          [peerUserId]: dedicatedAudio,
        }));
      }
    } else {
      remoteAudioStreamMapRef.current.delete(peerUserId);
      setRemoteAudioStreams((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
    }
  }, []);

  // ── Clean Peer Teardown ──
  const closePeer = useCallback((peerUserId: string, preserveRecoveryContext = false) => {
    const entry = peerMapRef.current.get(peerUserId);
    if (entry) {
      if (entry.watchdogTimer) {
        clearTimeout(entry.watchdogTimer);
        entry.watchdogTimer = null;
      }
      try {
        if (entry.ctrlChannel) {
          entry.ctrlChannel.onmessage = null;
          entry.ctrlChannel.onopen = null;
          entry.ctrlChannel.close();
        }
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.oniceconnectionstatechange = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.onnegotiationneeded = null;
        entry.pc.close();
      } catch {
        // Ignore close errors
      }
      peerMapRef.current.delete(peerUserId);
    }

    remoteStreamMapRef.current.delete(peerUserId);
    remoteAudioStreamMapRef.current.delete(peerUserId);
    pendingIceMapRef.current.delete(peerUserId);
    outgoingIceBatchRef.current.delete(peerUserId);
    const iceTimer = outgoingIceTimerRef.current.get(peerUserId);
    if (iceTimer) {
      clearTimeout(iceTimer);
      outgoingIceTimerRef.current.delete(peerUserId);
    }

    if (!preserveRecoveryContext) {
      forceRelayPeersRef.current.delete(peerUserId);
      peerFirstSeenAtRef.current.delete(peerUserId);
      setPeerRecoveringBadges((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
      setRemoteMediaOverrides((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
      setNetworkTelemetry((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
    }

    setRemoteStreams((prev) => {
      if (!(peerUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });

    setRemoteAudioStreams((prev) => {
      if (!(peerUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });

    setPeerConnStates((prev) => {
      if (!(peerUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });
  }, []);

  // ── Configure Sender Bitrate Safely (Higher Bitrate & Clarity for Screen Share & Stable PC/Laptop Audio) ──
  const applyVideoSenderBitrate = useCallback(async (sender: RTCRtpSender, maxBitrate: number) => {
    if (typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') {
      return;
    }
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].active = true;
      params.encodings[0].maxBitrate = maxBitrate;
      await sender.setParameters(params);
    } catch {
      // Ignore if browser rejects encoding parameter update prior to negotiation
    }
  }, []);

  const applyAudioSenderParams = useCallback(async (sender: RTCRtpSender) => {
    if (typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') {
      return;
    }
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].active = true;
      params.encodings[0].maxBitrate = 64_000;
      await sender.setParameters(params);
    } catch {
      // Ignore if browser rejects audio encoding parameter update prior to negotiation
    }
  }, []);

  // ── Ensure Bidirectional Unified-Plan Transceivers (sendrecv audio + sendrecv video) ──
  const ensureBidirectionalTransceivers = useCallback(
    async (pc: RTCPeerConnection, createIfMissing: boolean) => {
      const activeAudio = getActiveLocalAudioTrack();
      const activeVideo = getActiveLocalVideoTrack();

      const syncKind = async (kind: 'audio' | 'video', track: MediaStreamTrack | null) => {
        let transceiver = findTransceiverByKind(pc, kind);
        if (!transceiver && createIfMissing) {
          transceiver = pc.addTransceiver(kind, { direction: 'sendrecv' });
        }
        if (!transceiver) return;

        if (transceiver.direction !== 'sendrecv') {
          try {
            transceiver.direction = 'sendrecv';
          } catch {
            // Ignore if transceiver stopped
          }
        }

        if (transceiver.sender.track !== track) {
          try {
            await transceiver.sender.replaceTrack(track);
          } catch {
            // Ignore replaceTrack error if peer closed concurrently
          }
        }

        if (kind === 'video' && track) {
          await applyVideoSenderBitrate(
            transceiver.sender,
            screenSharingRef.current ? 1_800_000 : 950_000,
          );
        } else if (kind === 'audio' && track) {
          await applyAudioSenderParams(transceiver.sender);
        }
      };

      await syncKind('audio', activeAudio);
      await syncKind('video', activeVideo);
    },
    [applyAudioSenderParams, applyVideoSenderBitrate, getActiveLocalAudioTrack, getActiveLocalVideoTrack],
  );

  // ── Flush Queued ICE Candidates Once Remote Description Is Set ──
  const flushPendingIce = useCallback(async (peerUserId: string, pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || !pc.remoteDescription.type) return;
    const queued = pendingIceMapRef.current.get(peerUserId);
    if (!queued || queued.length === 0) return;

    pendingIceMapRef.current.delete(peerUserId);
    for (const candidateInit of queued) {
      if (pc.signalingState === 'closed') break;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch {
        // Ignore stale ICE candidates safely
      }
    }
  }, []);

  // ── Forward declarations via ref for mutual recursion ──
  const sendOfferToPeerRef = useRef<
    (peerUserId: string, options?: { iceRestart?: boolean; remoteInstanceId?: string }) => Promise<void>
  >(async () => {});

  // ── Create / Retrieve RTCPeerConnection Entry (Verified TURN + 2-Stage Relay Recovery) ──
  const createPeerEntry = useCallback(
    (peerUserId: string, remoteInstanceId?: string): PeerEntry => {
      const existing = peerMapRef.current.get(peerUserId);
      if (existing) {
        if (remoteInstanceId && !existing.remoteInstanceId) {
          existing.remoteInstanceId = remoteInstanceId;
        }
        return existing;
      }

      if (!peerFirstSeenAtRef.current.has(peerUserId)) {
        peerFirstSeenAtRef.current.set(peerUserId, Date.now());
      }

      const forceRelay =
        isGlobalRelayForced() || forceRelayPeersRef.current.has(peerUserId);

      const rtcConfig: RTCConfiguration = {
        iceServers: iceServersRef.current,
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
        ...(forceRelay ? { iceTransportPolicy: 'relay' } : {}),
      };

      const pc = new RTCPeerConnection(rtcConfig);
      const polite = normalizedMyId.localeCompare(peerUserId.toLowerCase()) > 0;

      let ctrlChannel: RTCDataChannel | null = null;
      try {
        ctrlChannel = pc.createDataChannel('live-ctrl', {
          negotiated: true,
          id: 0,
        });
        ctrlChannel.onopen = () => {
          if (hasCleanedUpRef.current || ctrlChannel?.readyState !== 'open') return;
          try {
            ctrlChannel.send(
              JSON.stringify({
                type: 'media-state',
                camOn: camOnRef.current,
                micOn: micOnRef.current,
                screenSharing: screenSharingRef.current,
                seq: localMediaSeqRef.current,
                instanceId: clientInstanceIdRef.current,
              }),
            );
          } catch {
            // Ignore transient datachannel send error
          }
        };
        ctrlChannel.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type?: string;
              camOn?: boolean;
              micOn?: boolean;
              screenSharing?: boolean;
              seq?: number;
              instanceId?: string;
            };
            if (msg?.type === 'media-state') {
              const incomingSeq = typeof msg.seq === 'number' ? msg.seq : 0;
              setRemoteMediaOverrides((prev) => {
                const cur = prev[peerUserId];
                if (
                  cur &&
                  cur.instanceId &&
                  msg.instanceId &&
                  cur.instanceId === msg.instanceId &&
                  incomingSeq < cur.seq
                ) {
                  return prev;
                }
                return {
                  ...prev,
                  [peerUserId]: {
                    camOn: Boolean(msg.camOn),
                    micOn: Boolean(msg.micOn),
                    screenSharing: Boolean(msg.screenSharing),
                    seq: incomingSeq,
                    instanceId: msg.instanceId,
                    updatedAt: Date.now(),
                  },
                };
              });
            }
          } catch {
            // Ignore malformed datachannel payload
          }
        };
      } catch {
        ctrlChannel = null;
      }

      const localPcId = `${clientInstanceIdRef.current.slice(0, 8)}-pc${++pcEpochSeqRef.current}`;
      const entry: PeerEntry = {
        pc,
        localPcId,
        ctrlChannel,
        polite,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        remoteInstanceId,
        createdAt: Date.now(),
        recoveryStage: 0,
        forceRelay,
        watchdogTimer: null,
        holdTrickle: false,
      };

      peerMapRef.current.set(peerUserId, entry);
      setPeerConnStates((prev) => ({ ...prev, [peerUserId]: pc.iceConnectionState }));

      // Cơ chế tự phục hồi 2 giai đoạn chống kẹt "Đang khôi phục..." trên 4G / NAT / Tailscale:
      // - Giai đoạn 1 (sau 6s chưa nối hoặc failed): thử ICE Restart (hoặc làm mới nếu kẹt have-local-offer).
      // - Giai đoạn 2 (sau 6s nữa vẫn chưa nối): ép chuyển sang `iceTransportPolicy: 'relay'` qua TURN TCP/TLS 443!
      const executeRecoveryStep = () => {
        const latest = peerMapRef.current.get(peerUserId);
        if (!latest || latest.pc !== pc || hasCleanedUpRef.current) return;

        const curIce = pc.iceConnectionState;
        if (curIce === 'connected' || curIce === 'completed') {
          latest.recoveryStage = 0;
          setPeerRecoveringBadges((prev) =>
            prev[peerUserId] ? { ...prev, [peerUserId]: false } : prev,
          );
          return;
        }

        const firstSeen = peerFirstSeenAtRef.current.get(peerUserId) ?? latest.createdAt;
        if (Date.now() - firstSeen >= 5500) {
          setPeerRecoveringBadges((prev) =>
            prev[peerUserId] ? prev : { ...prev, [peerUserId]: true },
          );
        }

        if (latest.recoveryStage === 0) {
          latest.recoveryStage = 1;
          if (pc.signalingState === 'stable') {
            void sendOfferToPeerRef.current(peerUserId, {
              iceRestart: true,
              remoteInstanceId: latest.remoteInstanceId,
            });
            scheduleRecoveryWatchdog(6000);
          } else {
            // Kẹt have-local-offer do gói offer đầu tiên bị rơi -> tạo lại kết nối sạch sẽ
            const savedInst = latest.remoteInstanceId;
            closePeer(peerUserId, true);
            void sendOfferToPeerRef.current(peerUserId, { remoteInstanceId: savedInst });
          }
          return;
        }

        // Giai đoạn 2: Ép đi qua TURN Relay (UDP / TCP / TLS 443) để xuyên mọi Symmetric NAT & Tường lửa
        forceRelayPeersRef.current.add(peerUserId);
        const savedInst = latest.remoteInstanceId;
        closePeer(peerUserId, true);
        void sendOfferToPeerRef.current(peerUserId, { remoteInstanceId: savedInst });
      };

      const scheduleRecoveryWatchdog = (delayMs = 6000) => {
        if (entry.watchdogTimer) {
          clearTimeout(entry.watchdogTimer);
          entry.watchdogTimer = null;
        }
        if (hasCleanedUpRef.current) return;
        entry.watchdogTimer = setTimeout(() => {
          entry.watchdogTimer = null;
          executeRecoveryStep();
        }, delayMs);
      };

      // Watchdog chờ Answer ban đầu sẽ được đặt SAU KHI gói Offer thực sự gửi lên server (trong sendOfferToPeer)
      // để không bao giờ hủy nhầm kết nối khi Offer vừa mới gửi đi trên mạng chậm/CPU thấp.
      // Khi ICE bước vào `checking` / `disconnected`, watchdog 6000ms sẽ tự kích hoạt Stage 1 (ICE restart) -> Stage 2 (ép TURN Relay).

      // 1. Gom nhóm Trickle ICE candidates cực nhanh (60ms) để thiết lập TURN/P2P < 2 giây
      const flushOutgoingIceBatch = () => {
        const timer = outgoingIceTimerRef.current.get(peerUserId);
        if (timer) {
          clearTimeout(timer);
          outgoingIceTimerRef.current.delete(peerUserId);
        }
        const batch = outgoingIceBatchRef.current.get(peerUserId);
        if (!batch || batch.length === 0 || hasCleanedUpRef.current) return;
        outgoingIceBatchRef.current.delete(peerUserId);
        void sendSignal('ice', peerUserId, {
          candidates: batch,
          pcId: entry.localPcId,
          ...(entry.remotePcId ? { targetPcId: entry.remotePcId } : {}),
        });
      };

      pc.onicecandidate = (event) => {
        if (hasCleanedUpRef.current) return;
        if (event.candidate) {
          // Candidate đang được gom vào SDP Offer/Answer -> không cần gửi riêng
          if (entry.holdTrickle) return;
          const batch = outgoingIceBatchRef.current.get(peerUserId) ?? [];
          batch.push(event.candidate.toJSON());
          outgoingIceBatchRef.current.set(peerUserId, batch);
          if (!outgoingIceTimerRef.current.has(peerUserId)) {
            const t = setTimeout(flushOutgoingIceBatch, 60);
            outgoingIceTimerRef.current.set(peerUserId, t);
          }
        } else {
          flushOutgoingIceBatch();
        }
      };

      // 2. Nhận luồng Audio & Video từ xa (gắn ngay Audio vào RemoteAudioPlayer độc lập & Video vào VideoTile)
      pc.ontrack = (event) => {
        const track = event.track;
        let persistent = remoteStreamMapRef.current.get(peerUserId);
        if (!persistent) {
          persistent = new MediaStream();
          remoteStreamMapRef.current.set(peerUserId, persistent);
        }

        for (const existingTrack of persistent.getTracks()) {
          if (existingTrack.kind === track.kind && existingTrack.id !== track.id) {
            persistent.removeTrack(existingTrack);
          }
        }

        if (!persistent.getTracks().some((t) => t.id === track.id)) {
          persistent.addTrack(track);
        }

        track.onunmute = () => {
          publishRemoteStream(peerUserId);
        };
        track.onmute = () => {
          publishRemoteStream(peerUserId);
        };
        track.onended = () => {
          const streamRef = remoteStreamMapRef.current.get(peerUserId);
          if (streamRef) {
            streamRef.removeTrack(track);
            publishRemoteStream(peerUserId);
          }
        };

        publishRemoteStream(peerUserId);
      };

      // 3. Theo dõi trạng thái kết nối ICE & Xóa sạch nhãn khôi phục ngay khi `connected` / `completed`
      pc.oniceconnectionstatechange = () => {
        const currentEntry = peerMapRef.current.get(peerUserId);
        if (!currentEntry || currentEntry.pc !== pc) return;

        const state = pc.iceConnectionState;
        setPeerConnStates((prev) => ({ ...prev, [peerUserId]: state }));

        if (state === 'connected' || state === 'completed') {
          if (currentEntry.watchdogTimer) {
            clearTimeout(currentEntry.watchdogTimer);
            currentEntry.watchdogTimer = null;
          }
          currentEntry.recoveryStage = 0;
          setPeerRecoveringBadges((prev) =>
            prev[peerUserId] ? { ...prev, [peerUserId]: false } : prev,
          );
          publishRemoteStream(peerUserId);
          return;
        }

        if (state === 'checking' || state === 'disconnected') {
          scheduleRecoveryWatchdog(6000);
          return;
        }

        if (state === 'failed' && !hasCleanedUpRef.current) {
          if (currentEntry.watchdogTimer) {
            clearTimeout(currentEntry.watchdogTimer);
            currentEntry.watchdogTimer = null;
          }
          executeRecoveryStep();
        }
      };

      // 4. Bắt sự kiện onnegotiationneeded theo chuẩn Perfect Negotiation
      pc.onnegotiationneeded = () => {
        if (
          hasCleanedUpRef.current ||
          entry.makingOffer ||
          pc.signalingState !== 'stable' ||
          !pc.currentRemoteDescription
        ) {
          return;
        }
        const needsRenegotiation = pc
          .getTransceivers()
          .some(
            (t) =>
              t.currentDirection !== 'stopped' &&
              t.direction === 'sendrecv' &&
              t.currentDirection !== 'sendrecv',
          );
        if (needsRenegotiation) {
          void sendOfferToPeerRef.current(peerUserId);
        }
      };

      return entry;
    },
    [closePeer, normalizedMyId, publishRemoteStream, sendSignal],
  );

  // ── Create & Send Offer (Initial or ICE Restart / Renegotiation) ──
  const sendOfferToPeer = useCallback(
    async (
      peerUserId: string,
      options?: { iceRestart?: boolean; remoteInstanceId?: string },
    ) => {
      if (hasCleanedUpRef.current || peerUserId.toLowerCase() === normalizedMyId) return;

      const entry = createPeerEntry(peerUserId, options?.remoteInstanceId);
      const pc = entry.pc;

      if (pc.signalingState === 'closed' || entry.makingOffer) return;
      if (pc.signalingState !== 'stable') return;

      try {
        entry.makingOffer = true;
        await ensureBidirectionalTransceivers(pc, true);

        const offer = await pc.createOffer(
          options?.iceRestart ? { iceRestart: true } : undefined,
        );
        if (pc.signalingState !== 'stable' || hasCleanedUpRef.current) return;

        const tunedOffer: RTCSessionDescriptionInit = {
          type: offer.type,
          sdp: optimizeOpusSdp(offer.sdp),
        };

        entry.holdTrickle = true;
        const gather = armIceGatheringForSdp(pc, entry.forceRelay, 500);
        try {
          await pc.setLocalDescription(tunedOffer);
          await gather.wait();
        } finally {
          gather.cancel();
          entry.holdTrickle = false;
        }
        if (!hasCleanedUpRef.current && pc.localDescription && String(pc.signalingState) === 'have-local-offer') {
          await sendSignal('offer', peerUserId, {
            pcId: entry.localPcId,
            sdp: {
              type: pc.localDescription.type,
              sdp: pc.localDescription.sdp,
            },
          });
          // Nếu sau 9s kể từ lúc gửi Offer vẫn chưa nhận Answer -> kích hoạt bước tự phục hồi
          if (
            !hasCleanedUpRef.current &&
            peerMapRef.current.get(peerUserId)?.pc === pc &&
            String(pc.signalingState) === 'have-local-offer' &&
            !entry.watchdogTimer
          ) {
            entry.watchdogTimer = setTimeout(() => {
              entry.watchdogTimer = null;
              const latest = peerMapRef.current.get(peerUserId);
              if (!latest || latest.pc !== pc || hasCleanedUpRef.current) return;
              if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') return;
              if (String(pc.signalingState) === 'have-local-offer') {
                const savedInst = latest.remoteInstanceId;
                forceRelayPeersRef.current.add(peerUserId);
                closePeer(peerUserId, true);
                void sendOfferToPeerRef.current(peerUserId, { remoteInstanceId: savedInst });
              }
            }, 9000);
          }
        }
      } catch {
        // Nếu Offer đầu tiên lỗi trước khi kịp setLocalDescription -> dọn PC lỗi để chu kỳ poll kế tiếp khởi tạo lại sạch sẽ
        if (!pc.localDescription && !pc.remoteDescription && String(pc.signalingState) !== 'closed') {
          closePeer(peerUserId, true);
        }
      } finally {
        entry.makingOffer = false;
        entry.holdTrickle = false;
      }
    },
    [closePeer, createPeerEntry, ensureBidirectionalTransceivers, normalizedMyId, sendSignal],
  );

  useEffect(() => {
    sendOfferToPeerRef.current = sendOfferToPeer;
  }, [sendOfferToPeer]);

  // ── Push Updated Local Track to ALL Active Peers Dynamically (Tuần tự hóa video sync chống race khi bấm Tắt Cam + Trình chiếu liên tiếp) ──
  const videoTrackSyncChainRef = useRef<Promise<void>>(Promise.resolve());

  const syncOutgoingTrackToAllPeers = useCallback(
    async (
      kind: 'audio' | 'video',
      nextTrack: MediaStreamTrack | null,
      maxBitrate?: number,
    ) => {
      const runSync = async () => {
        // Với track video, luôn đọc lại track hiệu lực mới nhất (ưu tiên Screen Share nếu đang bật) để lệnh Tắt Cam cũ không bao giờ ghi đè `null` lên Screen Share!
        const effectiveTrack = kind === 'video' ? getActiveLocalVideoTrack() : nextTrack;
        const effectiveBitrate =
          kind === 'video'
            ? (screenSharingRef.current ? 1_800_000 : maxBitrate ?? 950_000)
            : maxBitrate;

        const entries = Array.from(peerMapRef.current.entries());
        for (const [peerId, entry] of entries) {
          const pc = entry.pc;
          if (pc.signalingState === 'closed' || entry.makingOffer) continue;
          // Phía polite chưa hoàn tất bắt tay đầu tiên tuyệt đối không tự addTransceiver/gửi Offer (chống glare 2 chiều; Answer sẽ tự gắn đủ track!)
          if (!pc.currentRemoteDescription && entry.polite) continue;

          try {
            let transceiver = findTransceiverByKind(pc, kind);
            let needsRenegotiation = false;

            if (!transceiver) {
              transceiver = pc.addTransceiver(kind, { direction: 'sendrecv' });
              needsRenegotiation = true;
            }

            if (transceiver.direction !== 'sendrecv') {
              transceiver.direction = 'sendrecv';
              needsRenegotiation = true;
            }

            if (transceiver.sender.track !== effectiveTrack) {
              await transceiver.sender.replaceTrack(effectiveTrack);
            }

            if (kind === 'video' && effectiveTrack && effectiveBitrate) {
              await applyVideoSenderBitrate(transceiver.sender, effectiveBitrate);
            } else if (kind === 'audio' && effectiveTrack) {
              await applyAudioSenderParams(transceiver.sender);
            }

            if (
              effectiveTrack &&
              pc.currentRemoteDescription &&
              (!transceiver.currentDirection ||
                (transceiver.currentDirection !== 'sendrecv' &&
                  transceiver.currentDirection !== 'sendonly'))
            ) {
              needsRenegotiation = true;
            }

            if (
              needsRenegotiation &&
              pc.signalingState === 'stable' &&
              Boolean(pc.currentRemoteDescription)
            ) {
              void sendOfferToPeer(peerId);
            }
          } catch {
            // Ignore if peer closed concurrently
          }
        }
      };

      if (kind === 'video') {
        const chained = videoTrackSyncChainRef.current.then(runSync);
        videoTrackSyncChainRef.current = chained.catch(() => {});
        await chained;
        return;
      }

      await runSync();
    },
    [applyAudioSenderParams, applyVideoSenderBitrate, getActiveLocalVideoTrack, sendOfferToPeer],
  );

  const syncAllOutgoingTracksToAllPeers = useCallback(async () => {
    const activeAudio = getActiveLocalAudioTrack();
    const activeVideo = getActiveLocalVideoTrack();
    const entries = Array.from(peerMapRef.current.entries());

    for (const [peerId, entry] of entries) {
      const pc = entry.pc;
      if (pc.signalingState === 'closed' || entry.makingOffer) continue;
      // Phía polite chưa hoàn tất bắt tay đầu tiên tuyệt đối không tự addTransceiver/gửi Offer (chống glare 2 chiều; Answer sẽ tự gắn đủ track!)
      if (!pc.currentRemoteDescription && entry.polite) continue;

      try {
        let needsRenegotiation = false;
        const kinds: Array<['audio' | 'video', MediaStreamTrack | null]> = [
          ['audio', activeAudio],
          ['video', activeVideo],
        ];

        for (const [kind, track] of kinds) {
          let transceiver = findTransceiverByKind(pc, kind);
          if (!transceiver) {
            transceiver = pc.addTransceiver(kind, { direction: 'sendrecv' });
            needsRenegotiation = true;
          }
          if (transceiver.direction !== 'sendrecv') {
            transceiver.direction = 'sendrecv';
            needsRenegotiation = true;
          }
          if (transceiver.sender.track !== track) {
            await transceiver.sender.replaceTrack(track);
          }
          if (kind === 'video' && track) {
            await applyVideoSenderBitrate(
              transceiver.sender,
              screenSharingRef.current ? 1_800_000 : 950_000,
            );
          } else if (kind === 'audio' && track) {
            await applyAudioSenderParams(transceiver.sender);
          }
          if (
            track &&
            pc.currentRemoteDescription &&
            (!transceiver.currentDirection ||
              (transceiver.currentDirection !== 'sendrecv' &&
                transceiver.currentDirection !== 'sendonly'))
          ) {
            needsRenegotiation = true;
          }
        }

        if (
          needsRenegotiation &&
          pc.signalingState === 'stable' &&
          Boolean(pc.currentRemoteDescription)
        ) {
          void sendOfferToPeer(peerId);
        }
      } catch {
        // Ignore if peer closed concurrently
      }
    }
  }, [
    applyAudioSenderParams,
    applyVideoSenderBitrate,
    getActiveLocalAudioTrack,
    getActiveLocalVideoTrack,
    sendOfferToPeer,
  ]);

  // ── Tự động khôi phục luồng Micro PC/Laptop khi track bị `ended` hoặc Windows đổi thiết bị mặc định ──
  const isRecoveringMicRef = useRef(false);
  const attachMicTrackLifecycleRef = useRef<(track: MediaStreamTrack) => void>(() => {});

  const recoverLocalMicTrack = useCallback(async () => {
    if (
      hasCleanedUpRef.current ||
      !micOnRef.current ||
      isRecoveringMicRef.current ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }

    isRecoveringMicRef.current = true;
    try {
      let audStream: MediaStream;
      try {
        audStream = await navigator.mediaDevices.getUserMedia({
          audio: buildAudioConstraints(selectedAudioDeviceIdRef.current || undefined),
        });
      } catch {
        audStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      if (hasCleanedUpRef.current || !micOnRef.current) {
        audStream.getTracks().forEach((t) => t.stop());
        return;
      }

      const freshTrack = audStream.getAudioTracks()[0] ?? null;
      if (!freshTrack) return;

      freshTrack.enabled = true;
      micStreamRef.current?.getTracks().forEach((t) => {
        if (t.id !== freshTrack.id) {
          t.onended = null;
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
      });
      micStreamRef.current = new MediaStream([freshTrack]);
      attachMicTrackLifecycleRef.current(freshTrack);
      rebuildLocalDisplayStream();
      await syncOutgoingTrackToAllPeers('audio', freshTrack);
      void refreshMediaDevices();
    } catch {
      // Giữ nguyên trạng thái, người dùng có thể đổi Micro trong popup Thiết bị
    } finally {
      isRecoveringMicRef.current = false;
    }
  }, [rebuildLocalDisplayStream, refreshMediaDevices, syncOutgoingTrackToAllPeers]);

  const attachMicTrackLifecycle = useCallback(
    (track: MediaStreamTrack) => {
      track.onended = () => {
        if (micOnRef.current && !hasCleanedUpRef.current) {
          void recoverLocalMicTrack();
        }
      };
      track.onmute = () => {
        rebuildLocalDisplayStream();
      };
      track.onunmute = () => {
        if (micOnRef.current && !hasCleanedUpRef.current) {
          rebuildLocalDisplayStream();
          void syncOutgoingTrackToAllPeers(
            'audio',
            screenSharingRef.current && mixedAudioTrackRef.current?.readyState === 'live'
              ? mixedAudioTrackRef.current
              : track,
          );
        }
      };
    },
    [rebuildLocalDisplayStream, recoverLocalMicTrack, syncOutgoingTrackToAllPeers],
  );

  useEffect(() => {
    attachMicTrackLifecycleRef.current = attachMicTrackLifecycle;
  }, [attachMicTrackLifecycle]);

  // ── Handle Incoming WebRTC Signal (Perfect Negotiation + F5 Instance Detection) ──
  const handleIncomingSignal = useCallback(
    async (sig: LiveClassSignalItem) => {
      if (hasCleanedUpRef.current) return;
      if (processedSignalIdsRef.current.has(sig.id)) return;
      processedSignalIdsRef.current.add(sig.id);
      if (processedSignalIdsRef.current.size > 800) {
        const oldest = Array.from(processedSignalIdsRef.current).slice(0, 300);
        oldest.forEach((id) => processedSignalIdsRef.current.delete(id));
      }

      const fromUserId = sig.fromUserId.toLowerCase();
      if (!fromUserId || fromUserId === normalizedMyId) return;

      const remoteInstanceId =
        typeof sig.payload.instanceId === 'string' && sig.payload.instanceId.trim()
          ? sig.payload.instanceId.trim()
          : undefined;
      const remotePcId =
        typeof sig.payload.pcId === 'string' && sig.payload.pcId.trim()
          ? sig.payload.pcId.trim()
          : undefined;
      const targetPcId =
        typeof sig.payload.targetPcId === 'string' && sig.payload.targetPcId.trim()
          ? sig.payload.targetPcId.trim()
          : undefined;

      try {
        if (sig.signalType === 'offer') {
          const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
          if (!sdp?.type || !sdp?.sdp) return;

          const existing = peerMapRef.current.get(fromUserId);
          const remoteRecreatedPc = Boolean(
            existing &&
              remotePcId &&
              existing.remotePcId &&
              existing.remotePcId !== remotePcId,
          );
          if (
            existing &&
            (remoteRecreatedPc ||
              (remoteInstanceId &&
                existing.remoteInstanceId &&
                existing.remoteInstanceId !== remoteInstanceId) ||
              existing.pc.iceConnectionState === 'failed' ||
              existing.pc.signalingState === 'closed')
          ) {
            // Khi đối phương tạo mới RTCPeerConnection (Stage 1/2 recovery sang TURN Relay hoặc F5),
            // bắt buộc đóng PC cũ ở đầu nhận để khớp chứng chỉ DTLS mới, tránh treo 'checking' vĩnh viễn!
            const isSameTabRecovery =
              remoteRecreatedPc || !remoteInstanceId || existing.remoteInstanceId === remoteInstanceId;
            closePeer(fromUserId, isSameTabRecovery);
          }

          const entry = createPeerEntry(fromUserId, remoteInstanceId);
          const pc = entry.pc;
          if (remoteInstanceId) {
            entry.remoteInstanceId = remoteInstanceId;
          }
          if (remotePcId) {
            entry.remotePcId = remotePcId;
          }

          const readyForOffer =
            !entry.makingOffer &&
            (pc.signalingState === 'stable' || entry.isSettingRemoteAnswerPending);
          const offerCollision = !readyForOffer;

          entry.ignoreOffer = !entry.polite && offerCollision;
          if (entry.ignoreOffer) {
            return;
          }

          if (offerCollision && pc.signalingState !== 'stable') {
            try {
              await pc.setLocalDescription({ type: 'rollback' });
            } catch {
              // Ignore rollback errors if state already transitioned
            }
          }

          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: sdp.type, sdp: optimizeOpusSdp(sdp.sdp) }),
          );
          await ensureBidirectionalTransceivers(pc, false);

          const answer = await pc.createAnswer();
          const tunedAnswer: RTCSessionDescriptionInit = {
            type: answer.type,
            sdp: optimizeOpusSdp(answer.sdp),
          };
          entry.holdTrickle = true;
          const gather = armIceGatheringForSdp(pc, entry.forceRelay, 500);
          try {
            await pc.setLocalDescription(tunedAnswer);
            // Xả ICE của phía kia ngay để kiểm tra kết nối song song trong lúc gom candidate của mình
            await flushPendingIce(fromUserId, pc);
            await gather.wait();
          } finally {
            gather.cancel();
            entry.holdTrickle = false;
          }
          if (!hasCleanedUpRef.current && pc.localDescription) {
            await sendSignal('answer', fromUserId, {
              pcId: entry.localPcId,
              ...(remotePcId ? { targetPcId: remotePcId } : {}),
              sdp: {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            });
          }

          await flushPendingIce(fromUserId, pc);
          return;
        }

        if (sig.signalType === 'answer') {
          const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
          if (!sdp?.type || !sdp?.sdp) return;

          const entry = peerMapRef.current.get(fromUserId);
          if (!entry) return;
          if (targetPcId && targetPcId !== entry.localPcId) {
            // Bỏ qua Answer cũ thuộc RTCPeerConnection đã bị hủy sau recovery
            return;
          }
          if (
            remoteInstanceId &&
            entry.remoteInstanceId &&
            entry.remoteInstanceId !== remoteInstanceId
          ) {
            return;
          }

          const pc = entry.pc;
          if (pc.signalingState !== 'have-local-offer') {
            return;
          }

          try {
            entry.isSettingRemoteAnswerPending = true;
            await pc.setRemoteDescription(
              new RTCSessionDescription({ type: sdp.type, sdp: optimizeOpusSdp(sdp.sdp) }),
            );
            if (remoteInstanceId) {
              entry.remoteInstanceId = remoteInstanceId;
            }
            if (remotePcId) {
              entry.remotePcId = remotePcId;
            }
          } finally {
            entry.isSettingRemoteAnswerPending = false;
          }

          await flushPendingIce(fromUserId, pc);
          return;
        }

        if (sig.signalType === 'ice') {
          const candidatesList: RTCIceCandidateInit[] = Array.isArray(sig.payload.candidates)
            ? (sig.payload.candidates as RTCIceCandidateInit[])
            : sig.payload.candidate
              ? [sig.payload.candidate as RTCIceCandidateInit]
              : [];
          if (candidatesList.length === 0) return;

          const entry = peerMapRef.current.get(fromUserId);
          if (entry?.ignoreOffer) return;

          if (entry && targetPcId && targetPcId !== entry.localPcId) {
            return;
          }
          if (entry && remotePcId && entry.remotePcId && entry.remotePcId !== remotePcId) {
            return;
          }
          if (
            entry &&
            remoteInstanceId &&
            entry.remoteInstanceId &&
            entry.remoteInstanceId !== remoteInstanceId
          ) {
            return;
          }

          if (!entry || !entry.pc.remoteDescription || !entry.pc.remoteDescription.type) {
            const list = pendingIceMapRef.current.get(fromUserId) ?? [];
            list.push(...candidatesList);
            pendingIceMapRef.current.set(fromUserId, list);
            return;
          }

          if (entry.pc.signalingState !== 'closed') {
            for (const candidate of candidatesList) {
              try {
                await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
              } catch {
                // Ignore benign ICE candidates arriving after ICE restart
              }
            }
          }
        }
      } catch {
        // Never allow raced signaling packets to throw unhandled errors
        const failedEntry = peerMapRef.current.get(fromUserId);
        if (failedEntry) failedEntry.holdTrickle = false;
      }
    },
    [
      closePeer,
      createPeerEntry,
      ensureBidirectionalTransceivers,
      flushPendingIce,
      normalizedMyId,
      sendSignal,
    ],
  );

  // ── Cleanup Presentation Canvas Loop ──
  const stopPresentationCanvasLoop = useCallback(() => {
    if (presentationTickTimerRef.current) {
      clearInterval(presentationTickTimerRef.current);
      presentationTickTimerRef.current = null;
    }
    isDrawingWhiteboardRef.current = false;
    lastDrawPointRef.current = null;
  }, []);

  // ── Stop ALL Hardware Tracks & Close ALL Peer Connections ──
  const stopAllHardwareAndPeers = useCallback(() => {
    stopPresentationCanvasLoop();

    camStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    camStreamRef.current = null;

    micStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    micStreamRef.current = null;

    screenStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    screenStreamRef.current = null;

    if (mixedAudioTrackRef.current) {
      try {
        mixedAudioTrackRef.current.stop();
      } catch {
        // ignore
      }
      mixedAudioTrackRef.current = null;
    }
    if (screenAudioMixCtxRef.current && screenAudioMixCtxRef.current.state !== 'closed') {
      void screenAudioMixCtxRef.current.close().catch(() => {});
    }
    screenAudioMixCtxRef.current = null;

    camOnRef.current = false;
    micOnRef.current = false;
    screenSharingRef.current = false;
    screenShareModeRef.current = 'none';

    setCamOn(false);
    setMicOn(false);
    setScreenSharing(false);
    setScreenShareMode('none');
    setLocalDisplayStream(null);
    setLocalVideoTrackId(null);
    setLocalAudioTrackId(null);

    const peerIds = Array.from(peerMapRef.current.keys());
    peerIds.forEach((pid) => closePeer(pid));
    remoteStreamMapRef.current.clear();
    remoteAudioStreamMapRef.current.clear();
    pendingIceMapRef.current.clear();
  }, [closePeer, stopPresentationCanvasLoop]);

  // ── Acquire Local Hardware Safely (Respecting ?cam=off / ?mic=off & Secure Context) ──
  const acquireInitialMedia = useCallback(async () => {
    if (typeof window === 'undefined') return { cam: false, mic: false };

    const params = new URLSearchParams(window.location.search);
    const startCamOff = params.get('cam') === 'off';
    const startMicOff = params.get('mic') === 'off';

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setSecureContextWarning(
        'Trình duyệt chặn Camera/Micro vì trang đang mở qua kết nối không bảo mật (HTTP không phải localhost). Hãy mở bằng HTTPS hoặc http://localhost:3000.',
      );
      return { cam: false, mic: false };
    }

    setSecureContextWarning(null);
    let acquiredCam = false;
    let acquiredMic = false;

    const wantVideo = !startCamOff;
    const wantAudio = !startMicOff;

    if (wantVideo && wantAudio) {
      try {
        const combined = await navigator.mediaDevices.getUserMedia({
          video: buildVideoConstraints(),
          audio: buildAudioConstraints(),
        });
        const vTracks = combined.getVideoTracks();
        const aTracks = combined.getAudioTracks();
        if (vTracks.length > 0) {
          camStreamRef.current = new MediaStream(vTracks);
          acquiredCam = true;
        }
        if (aTracks.length > 0) {
          micStreamRef.current = new MediaStream(aTracks);
          acquiredMic = true;
        }
      } catch {
        try {
          const vidStream = await navigator.mediaDevices.getUserMedia({ video: true });
          if (vidStream.getVideoTracks().length > 0) {
            camStreamRef.current = vidStream;
            acquiredCam = true;
          }
        } catch {
          // Camera unavailable
        }
        try {
          let audStream: MediaStream;
          try {
            audStream = await navigator.mediaDevices.getUserMedia({
              audio: buildAudioConstraints(),
            });
          } catch {
            audStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          }
          if (audStream.getAudioTracks().length > 0) {
            micStreamRef.current = audStream;
            acquiredMic = true;
          }
        } catch (audErr) {
          if (!acquiredCam) {
            setMediaNotice(classifyMediaErrorMessage(audErr, 'Camera và Micro'));
          }
        }
      }
    } else {
      if (wantVideo) {
        try {
          const vidStream = await navigator.mediaDevices.getUserMedia({
            video: buildVideoConstraints(),
          });
          if (vidStream.getVideoTracks().length > 0) {
            camStreamRef.current = vidStream;
            acquiredCam = true;
          }
        } catch (err) {
          setMediaNotice(classifyMediaErrorMessage(err, 'Camera'));
        }
      }
      if (wantAudio) {
        try {
          let audStream: MediaStream;
          try {
            audStream = await navigator.mediaDevices.getUserMedia({
              audio: buildAudioConstraints(),
            });
          } catch {
            audStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          }
          if (audStream.getAudioTracks().length > 0) {
            micStreamRef.current = audStream;
            acquiredMic = true;
          }
        } catch (err) {
          setMediaNotice(classifyMediaErrorMessage(err, 'Micro'));
        }
      }
    }

    const acquiredMicTrack = micStreamRef.current?.getAudioTracks()[0] ?? null;
    if (acquiredMicTrack) {
      attachMicTrackLifecycle(acquiredMicTrack);
    }

    camOnRef.current = acquiredCam;
    micOnRef.current = acquiredMic;
    setCamOn(acquiredCam);
    setMicOn(acquiredMic);
    rebuildLocalDisplayStream();
    await refreshMediaDevices();

    return { cam: acquiredCam, mic: acquiredMic };
  }, [attachMicTrackLifecycle, rebuildLocalDisplayStream, refreshMediaDevices]);

  // ── Bootstrap Room: BẮT BUỘC await tải xong `GET /api/live-classes/ice-servers` (TURN Relay) TRƯỚC KHI mở RTCPeerConnection ──
  useEffect(() => {
    if (pendingUnmountLeaveTimerRef.current) {
      clearTimeout(pendingUnmountLeaveTimerRef.current);
      pendingUnmountLeaveTimerRef.current = null;
    }

    let cancelled = false;
    let roomEnded = false;
    hasCleanedUpRef.current = false;
    hasExplicitlyExitedRef.current = false;
    clientInstanceIdRef.current = createClientInstanceId();
    roomJoinedAtMsRef.current = Date.now();

    const iceServersPromise = (async () => {
      try {
        const res = await fetch('/api/live-classes/ice-servers', {
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            iceServers?: RTCIceServer[];
            hasTurn?: boolean;
          };
          if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            iceServersRef.current = data.iceServers;
          }
          if (typeof data.hasTurn === 'boolean') {
            setHasVerifiedTurn(data.hasTurn);
          }
        }
      } catch {
        // Giữ nguyên cụm FALLBACK_VERIFIED_ICE_SERVERS đã kiểm chứng sống
        iceServersRef.current = FALLBACK_VERIFIED_ICE_SERVERS;
        setHasVerifiedTurn(true);
      }
    })();

    let joinedParticipants: LiveClassParticipantRecord[] = [];
    const joinPromise = (async () => {
      try {
        const res = await fetch(`/api/live-classes/${initialSession.id}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({
            camOn: camOnRef.current,
            micOn: micOnRef.current,
            screenSharing: false,
            instanceId: clientInstanceIdRef.current,
          }),
        });

        if (cancelled) return;

        if (res.status === 410) {
          roomEnded = true;
          stopAllHardwareAndPeers();
          setSessionStatus('ended');
          setEndedNotice('Buổi học trực tuyến này đã kết thúc.');
          return;
        }

        const data = (await res.json().catch(() => null)) as {
          participants?: LiveClassParticipantRecord[];
        } | null;

        if (data?.participants) {
          joinedParticipants = data.participants;
          setParticipants(data.participants);
        }
      } catch {
        // Polling sẽ tự đồng bộ tiếp
      }
    })();

    // Đợi cả cấu hình TURN Relay và đăng ký phòng hoàn tất TRƯỚC KHI bật vòng lặp tạo RTCPeerConnection
    const bootstrapReadyPromise = (async () => {
      await Promise.allSettled([iceServersPromise, joinPromise]);
      if (!cancelled && !roomEnded) {
        roomJoinedAtMsRef.current = Date.now();
        // Khởi động kết nối / pre-warm TURN pool ngay với các thành viên đã có mặt trong danh sách trả về từ /join (tiết kiệm 1 vòng poll!)
        for (const p of joinedParticipants) {
          const peerId = p.userId.toLowerCase();
          if (peerId === normalizedMyId) continue;
          const remoteInst = p.mediaState?.instanceId;
          if (normalizedMyId.localeCompare(peerId) < 0) {
            void sendOfferToPeer(peerId, { remoteInstanceId: remoteInst });
          } else {
            createPeerEntry(peerId, remoteInst);
          }
        }
        setIsRoomJoined(true);
      }
    })();

    const mediaPromise = (async () => {
      const { cam, mic } = await acquireInitialMedia();
      if (cancelled || roomEnded) {
        stopAllHardwareAndPeers();
        return;
      }

      await bootstrapReadyPromise;
      if (cancelled || roomEnded) {
        stopAllHardwareAndPeers();
        return;
      }

      await syncAllOutgoingTracksToAllPeers();
      broadcastMediaState({
        camOn: camOnRef.current || cam,
        micOn: micOnRef.current || mic,
        screenSharing: screenSharingRef.current,
      });
    })();

    void Promise.allSettled([bootstrapReadyPromise, mediaPromise]);

    const handleDeviceChange = () => {
      void refreshMediaDevices();
      if (micOnRef.current && !hasCleanedUpRef.current) {
        const currentMic = micStreamRef.current
          ?.getAudioTracks()
          .find((t) => t.readyState === 'live');
        if (!currentMic) {
          void recoverLocalMicTrack();
        }
      }
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    const handlePageHide = () => {
      if (hasExplicitlyExitedRef.current) return;
      hasCleanedUpRef.current = true;
      try {
        const payload = new Blob(
          [JSON.stringify({ instanceId: clientInstanceIdRef.current })],
          { type: 'application/json' },
        );
        navigator.sendBeacon?.(`/api/live-classes/${initialSession.id}/leave`, payload);
      } catch {
        // Ignore beacon errors
      }
      stopAllHardwareAndPeers();
    };

    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      hasCleanedUpRef.current = true;
      setIsRoomJoined(false);
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      window.removeEventListener('pagehide', handlePageHide);
      stopAllHardwareAndPeers();

      const leavingInstanceId = clientInstanceIdRef.current;
      if (!hasExplicitlyExitedRef.current) {
        pendingUnmountLeaveTimerRef.current = setTimeout(() => {
          pendingUnmountLeaveTimerRef.current = null;
          if (
            typeof window !== 'undefined' &&
            window.location.pathname !== `/live/${initialSession.id}`
          ) {
            void fetch(`/api/live-classes/${initialSession.id}/leave`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ instanceId: leavingInstanceId }),
              keepalive: true,
            }).catch(() => {});
          }
        }, 180);
      }
    };
  }, [
    acquireInitialMedia,
    broadcastMediaState,
    createPeerEntry,
    initialSession.id,
    normalizedMyId,
    recoverLocalMicTrack,
    refreshMediaDevices,
    sendOfferToPeer,
    stopAllHardwareAndPeers,
    syncAllOutgoingTracksToAllPeers,
  ]);

  // ── Fast Monotonic `seq_id` Signaling & Presence Polling Loop (400ms fast handshake -> 1500ms connected) ──
  useEffect(() => {
    if (!isRoomJoined || sessionStatus !== 'live') return;
    let active = true;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    let latestOnlineRemoteCount = 0;

    const lastParticipantsSigRef = { current: '' };

    const pollSignals = async () => {
      if (!active || hasCleanedUpRef.current || isPollingSignalsRef.current) return;
      isPollingSignalsRef.current = true;

      try {
        const res = await fetch(`/api/live-classes/${initialSession.id}/signal`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok || !active || hasCleanedUpRef.current) return;

        const data = (await res.json()) as {
          status: 'live' | 'ended';
          participants: LiveClassParticipantRecord[];
          signals: LiveClassSignalItem[];
        };

        if (!active || hasCleanedUpRef.current) return;

        if (data.status === 'ended') {
          hasExplicitlyExitedRef.current = true;
          hasCleanedUpRef.current = true;
          stopAllHardwareAndPeers();
          setSessionStatus('ended');
          setEndedNotice(
            isTeacher
              ? 'Buổi học đã được kết thúc và lưu vào lịch sử điểm danh.'
              : 'Giảng viên đã kết thúc buổi học trực tuyến. Hệ thống đang đưa bạn về danh sách lớp...',
          );
          setTimeout(() => {
            router.push(isTeacher ? '/teacher/live-classes?tab=history' : '/student/live-classes');
            router.refresh();
          }, 1600);
          return;
        }

        const onlineList = data.participants ?? [];
        latestOnlineRemoteCount = onlineList.filter(
          (p) => p.userId.toLowerCase() !== normalizedMyId,
        ).length;
        const nextSig = onlineList
          .map(
            (p) =>
              `${p.userId}|${p.role}|${p.fullName}|${p.mediaState?.camOn ? 1 : 0}|${p.mediaState?.micOn ? 1 : 0}|${p.mediaState?.screenSharing ? 1 : 0}|${p.mediaState?.instanceId ?? ''}`,
          )
          .join(';');
        if (nextSig !== lastParticipantsSigRef.current) {
          lastParticipantsSigRef.current = nextSig;
          setParticipants(onlineList);
        }

        // 1. Đóng các RTCPeerConnection của người đã rời phòng
        const onlineIds = new Set(onlineList.map((p) => p.userId.toLowerCase()));
        for (const existingPeerId of Array.from(peerMapRef.current.keys())) {
          if (!onlineIds.has(existingPeerId)) {
            closePeer(existingPeerId);
          }
        }

        // 2. Xử lý tuần tự theo đúng `seqId` tăng dần từ SQL Server
        const incomingSignals = data.signals ?? [];
        for (const sig of incomingSignals) {
          if (!active || hasCleanedUpRef.current) break;
          await handleIncomingSignal(sig);
        }

        // 3. Đối soát từng thành viên online: phát hiện F5 reload (đổi instanceId) & khởi tạo Offer tất định
        for (const p of onlineList) {
          if (!active || hasCleanedUpRef.current) break;
          const peerId = p.userId.toLowerCase();
          if (peerId === normalizedMyId) continue;

          const remoteInst = p.mediaState?.instanceId;
          const existingEntry = peerMapRef.current.get(peerId);

          if (
            existingEntry &&
            remoteInst &&
            existingEntry.remoteInstanceId &&
            existingEntry.remoteInstanceId !== remoteInst
          ) {
            // Peer vừa F5 reload -> hủy kết nối cũ để bắt tay kết nối mới ngay lập tức
            closePeer(peerId);
          }

          const latestEntry = peerMapRef.current.get(peerId);
          const isInitiator = normalizedMyId.localeCompare(peerId) < 0;
          if (!latestEntry) {
            if (isInitiator) {
              void sendOfferToPeer(peerId, { remoteInstanceId: remoteInst });
            } else {
              // Phía polite dựng sẵn RTCPeerConnection (ICE pool cấp phát TURN trước) để trả Answer tức thì khi Offer tới
              createPeerEntry(peerId, remoteInst);
            }
          } else {
            if (remoteInst && !latestEntry.remoteInstanceId) {
              latestEntry.remoteInstanceId = remoteInst;
            }
            // Tự chữa lành nếu initiator tạo PC nhưng Offer đầu tiên bị lỗi/rơi trước khi kịp thiết lập SDP
            if (
              isInitiator &&
              !latestEntry.makingOffer &&
              latestEntry.pc.signalingState === 'stable' &&
              !latestEntry.pc.localDescription &&
              !latestEntry.pc.remoteDescription &&
              Date.now() - latestEntry.createdAt > 1500
            ) {
              void sendOfferToPeer(peerId, { remoteInstanceId: remoteInst });
            }
          }
        }
      } catch {
        // Ignore transient poll errors
      } finally {
        isPollingSignalsRef.current = false;
      }
    };

    const scheduleNextPoll = () => {
      if (!active || hasCleanedUpRef.current) return;
      if (timeoutHandle) clearTimeout(timeoutHandle);

      const inFirst12s = Date.now() - roomJoinedAtMsRef.current < 12_000;
      const peers = Array.from(peerMapRef.current.values());
      const allRemotePeersConnected =
        latestOnlineRemoteCount > 0 &&
        peers.length >= latestOnlineRemoteCount &&
        peers.every(
          (e) =>
            (e.pc.iceConnectionState === 'connected' ||
              e.pc.iceConnectionState === 'completed') &&
            e.pc.signalingState === 'stable',
        );

      // Poll nhanh 380ms trong lúc đang bắt tay SDP/ICE hoặc 12s đầu, giãn về 1500ms khi toàn bộ peer đã ổn định
      const delayMs = !inFirst12s && allRemotePeersConnected ? 1500 : 380;
      timeoutHandle = setTimeout(() => {
        void runPollCycle();
      }, delayMs);
    };

    const runPollCycle = async () => {
      await pollSignals();
      scheduleNextPoll();
    };

    triggerQuickSignalPollRef.current = () => {
      if (!active || hasCleanedUpRef.current || isPollingSignalsRef.current) return;
      if (timeoutHandle) clearTimeout(timeoutHandle);
      void runPollCycle();
    };

    void runPollCycle();

    return () => {
      active = false;
      triggerQuickSignalPollRef.current = null;
      if (timeoutHandle) clearTimeout(timeoutHandle);
    };
  }, [
    closePeer,
    handleIncomingSignal,
    initialSession.id,
    isRoomJoined,
    isTeacher,
    normalizedMyId,
    router,
    sendOfferToPeer,
    sessionStatus,
    stopAllHardwareAndPeers,
  ]);

  // ── Realtime WebRTC Network Telemetry Collector (`Relay (TURN)` vs `P2P trực tiếp`) + Diagnostic Hook ──
  const collectPeerNetworkTelemetry = useCallback(async (syncToUi = true) => {
    const entries = Array.from(peerMapRef.current.entries());
    const nextMap: Record<string, PeerNetworkTelemetry> = {};

    for (const [peerId, entry] of entries) {
      const pc = entry.pc;
      if (pc.signalingState === 'closed') continue;

      try {
        const stats = await pc.getStats();
        let selectedPair: Record<string, unknown> | null = null;
        let selectedPairId: string | null = null;
        const candidates = new Map<string, Record<string, unknown>>();
        let audioRxBytes = 0;
        let audioRxPackets = 0;
        let videoRxBytes = 0;
        let videoFramesDecoded = 0;

        stats.forEach((report: Record<string, unknown>) => {
          const type = String(report.type ?? '');
          if (type === 'transport' && typeof report.selectedCandidatePairId === 'string') {
            selectedPairId = report.selectedCandidatePairId;
          } else if (type === 'local-candidate' || type === 'remote-candidate') {
            candidates.set(String(report.id), report);
          } else if (type === 'inbound-rtp') {
            const kind = String(report.kind || report.mediaType || '');
            if (kind === 'audio') {
              audioRxBytes += Number(report.bytesReceived || 0);
              audioRxPackets += Number(report.packetsReceived || 0);
            } else if (kind === 'video') {
              videoRxBytes += Number(report.bytesReceived || 0);
              videoFramesDecoded += Number(report.framesDecoded || 0);
            }
          }
        });

        stats.forEach((report: Record<string, unknown>) => {
          if (report.type === 'candidate-pair') {
            if (selectedPairId && report.id === selectedPairId) {
              selectedPair = report;
            } else if (!selectedPair && (report.nominated === true || report.state === 'succeeded')) {
              selectedPair = report;
            }
          }
        });

        const pairRec = selectedPair as Record<string, unknown> | null;
        const localCand = pairRec
          ? candidates.get(String(pairRec.localCandidateId ?? ''))
          : undefined;
        const remoteCand = pairRec
          ? candidates.get(String(pairRec.remoteCandidateId ?? ''))
          : undefined;

        const localCandidateType = String(localCand?.candidateType ?? '');
        const remoteCandidateType = String(remoteCand?.candidateType ?? '');
        const protocol = String(
          localCand?.relayProtocol || localCand?.protocol || remoteCand?.protocol || 'udp',
        );
        const isRelay =
          localCandidateType === 'relay' ||
          remoteCandidateType === 'relay' ||
          entry.forceRelay;

        const nowMs = Date.now();
        const prev = prevNetStatsRef.current.get(peerId);
        let audioKbps = 0;
        let videoKbps = 0;
        if (prev && nowMs > prev.ts) {
          const dtSec = (nowMs - prev.ts) / 1000;
          audioKbps = Math.max(0, Math.round(((audioRxBytes - prev.audioBytes) * 8) / 1000 / dtSec));
          videoKbps = Math.max(0, Math.round(((videoRxBytes - prev.videoBytes) * 8) / 1000 / dtSec));
        }
        prevNetStatsRef.current.set(peerId, {
          ts: nowMs,
          audioBytes: audioRxBytes,
          videoBytes: videoRxBytes,
        });

        const connected =
          pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed';
        const localSdp = pc.localDescription?.sdp ?? '';
        const opusFecEnabled = /useinbandfec=1/i.test(localSdp);
        const opusDtxDisabled = /usedtx=0/i.test(localSdp);

        nextMap[peerId] = {
          peerId,
          iceState: pc.iceConnectionState,
          isRelay: Boolean(localCandidateType === 'relay' || remoteCandidateType === 'relay'),
          transportLabel: !connected
            ? 'Đang dò đường...'
            : isRelay
              ? 'Relay (TURN)'
              : 'P2P trực tiếp',
          localCandidateType,
          remoteCandidateType,
          protocol,
          audioRxBytes,
          audioRxPackets,
          audioKbps,
          videoRxBytes,
          videoFramesDecoded,
          videoKbps,
          opusFecEnabled,
          opusDtxDisabled,
        };
      } catch {
        // Ignore getStats error on closing peer
      }
    }

    if (syncToUi) {
      setNetworkTelemetry(nextMap);
    }
    return nextMap;
  }, []);

  useEffect(() => {
    if (!isRoomJoined || sessionStatus !== 'live' || !deviceMenuOpen) return;
    void collectPeerNetworkTelemetry(true);
    const timer = setInterval(() => {
      void collectPeerNetworkTelemetry(true);
    }, 2000);
    return () => clearInterval(timer);
  }, [collectPeerNetworkTelemetry, deviceMenuOpen, isRoomJoined, sessionStatus]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      __getLiveWebRtcStats?: () => Promise<Record<string, PeerNetworkTelemetry>>;
    };
    win.__getLiveWebRtcStats = () => collectPeerNetworkTelemetry(false);
    return () => {
      delete win.__getLiveWebRtcStats;
    };
  }, [collectPeerNetworkTelemetry]);

  // ── Realtime Chat Polling Loop (2000ms, In-Flight Lock) ──
  useEffect(() => {
    if (!isRoomJoined || sessionStatus !== 'live') return;
    let active = true;

    const pollMessages = async () => {
      if (!active || hasCleanedUpRef.current || isPollingMessagesRef.current) return;
      isPollingMessagesRef.current = true;

      try {
        const res = await fetch(`/api/live-classes/${initialSession.id}/messages`, {
          cache: 'no-store',
        });
        if (!res.ok || !active) return;

        const data = (await res.json()) as { messages?: LiveClassChatMessage[] };
        const incoming = data.messages ?? [];
        let newlyAddedFromOthers = 0;

        for (const msg of incoming) {
          if (!knownMessageIdsRef.current.has(msg.id)) {
            knownMessageIdsRef.current.add(msg.id);
            if (msg.senderRole !== 'system' && msg.senderId.toLowerCase() !== normalizedMyId) {
              newlyAddedFromOthers += 1;
            }
          }
        }

        if (newlyAddedFromOthers > 0 && sidePanelRef.current !== 'chat') {
          setUnreadChatCount((c) => c + newlyAddedFromOthers);
        }

        setMessages(incoming);
      } catch {
        // Ignore transient poll errors
      } finally {
        isPollingMessagesRef.current = false;
      }
    };

    void pollMessages();
    const timer = setInterval(() => {
      void pollMessages();
    }, 2000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [initialSession.id, isRoomJoined, normalizedMyId, sessionStatus]);

  // ── Toggle Camera Dynamically (Works from Off->On, On->Off, and Never Touches Mic!) ──
  const toggleCamera = useCallback(async () => {
    if (isTogglingCam) return;
    setIsTogglingCam(true);
    try {
      if (camOnRef.current) {
        camStreamRef.current?.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        camStreamRef.current = null;
        camOnRef.current = false;
        setCamOn(false);
        rebuildLocalDisplayStream();

        if (!screenSharingRef.current) {
          await syncOutgoingTrackToAllPeers('video', null);
        }
        broadcastMediaState({ camOn: false });
      } else {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          setMediaNotice(
            'Không thể mở Camera trên kết nối HTTP không bảo mật. Vui lòng dùng HTTPS hoặc http://localhost:3000.',
          );
          return;
        }

        let vidStream: MediaStream;
        try {
          vidStream = await navigator.mediaDevices.getUserMedia({
            video: buildVideoConstraints(selectedVideoDeviceIdRef.current || undefined),
          });
        } catch (err) {
          if (
            err instanceof Error &&
            (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
          ) {
            vidStream = await navigator.mediaDevices.getUserMedia({ video: true });
          } else {
            throw err;
          }
        }

        const newVideoTrack = vidStream.getVideoTracks()[0];
        if (!newVideoTrack) {
          setMediaNotice('Không lấy được luồng hình ảnh từ Camera.');
          return;
        }

        camStreamRef.current = new MediaStream([newVideoTrack]);
        camOnRef.current = true;
        setCamOn(true);
        rebuildLocalDisplayStream();

        if (!screenSharingRef.current) {
          await syncOutgoingTrackToAllPeers('video', newVideoTrack, 950_000);
        }
        broadcastMediaState({ camOn: true });
        void refreshMediaDevices();
      }
    } catch (err) {
      setMediaNotice(classifyMediaErrorMessage(err, 'Camera'));
    } finally {
      setIsTogglingCam(false);
    }
  }, [
    broadcastMediaState,
    isTogglingCam,
    rebuildLocalDisplayStream,
    refreshMediaDevices,
    syncOutgoingTrackToAllPeers,
  ]);

  // ── Toggle Microphone Dynamically ──
  const toggleMic = useCallback(async () => {
    if (isTogglingMic) return;
    setIsTogglingMic(true);
    try {
      const existingTrack = micStreamRef.current
        ?.getAudioTracks()
        .find((t) => t.readyState === 'live');

      if (micOnRef.current) {
        if (existingTrack) {
          existingTrack.enabled = false;
        }
        micOnRef.current = false;
        setMicOn(false);
        rebuildLocalDisplayStream();
        broadcastMediaState({ micOn: false });
      } else {
        let trackToUse = existingTrack ?? null;
        if (!trackToUse) {
          if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
            setMediaNotice(
              'Không thể mở Micro trên kết nối HTTP không bảo mật. Vui lòng dùng HTTPS hoặc http://localhost:3000.',
            );
            return;
          }

          let audStream: MediaStream;
          try {
            audStream = await navigator.mediaDevices.getUserMedia({
              audio: buildAudioConstraints(selectedAudioDeviceIdRef.current || undefined),
            });
          } catch (err) {
            if (
              err instanceof Error &&
              (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
            ) {
              audStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            } else {
              throw err;
            }
          }

          trackToUse = audStream.getAudioTracks()[0] ?? null;
          if (!trackToUse) {
            setMediaNotice('Không lấy được tín hiệu âm thanh từ Micro.');
            return;
          }
          micStreamRef.current = new MediaStream([trackToUse]);
          attachMicTrackLifecycle(trackToUse);
          await refreshMediaDevices();
        }

        trackToUse.enabled = true;
        micOnRef.current = true;
        setMicOn(true);
        rebuildLocalDisplayStream();
        await syncOutgoingTrackToAllPeers(
          'audio',
          screenSharingRef.current && mixedAudioTrackRef.current?.readyState === 'live'
            ? mixedAudioTrackRef.current
            : trackToUse,
        );
        broadcastMediaState({ micOn: true });
      }
    } catch (err) {
      setMediaNotice(classifyMediaErrorMessage(err, 'Micro'));
    } finally {
      setIsTogglingMic(false);
    }
  }, [
    attachMicTrackLifecycle,
    broadcastMediaState,
    isTogglingMic,
    rebuildLocalDisplayStream,
    refreshMediaDevices,
    syncOutgoingTrackToAllPeers,
  ]);

  // ── Switch Camera or Microphone Device Seamlessly ──
  const handleSelectVideoDevice = useCallback(
    async (deviceId: string) => {
      selectedVideoDeviceIdRef.current = deviceId;
      setSelectedVideoDeviceId(deviceId);
      if (!camOnRef.current) return;

      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          video: buildVideoConstraints(deviceId || undefined),
        });
        const newTrack = newStream.getVideoTracks()[0];
        if (!newTrack) return;

        camStreamRef.current?.getTracks().forEach((t) => t.stop());
        camStreamRef.current = new MediaStream([newTrack]);
        rebuildLocalDisplayStream();

        if (!screenSharingRef.current) {
          await syncOutgoingTrackToAllPeers('video', newTrack, 950_000);
        }
      } catch (err) {
        setMediaNotice(classifyMediaErrorMessage(err, 'Camera đã chọn'));
      }
    },
    [rebuildLocalDisplayStream, syncOutgoingTrackToAllPeers],
  );

  const handleSelectAudioDevice = useCallback(
    async (deviceId: string) => {
      selectedAudioDeviceIdRef.current = deviceId;
      setSelectedAudioDeviceId(deviceId);

      try {
        let newStream: MediaStream;
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            audio: buildAudioConstraints(deviceId || undefined),
          });
        } catch {
          newStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        const newTrack = newStream.getAudioTracks()[0];
        if (!newTrack) return;

        newTrack.enabled = micOnRef.current;
        micStreamRef.current?.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        micStreamRef.current = new MediaStream([newTrack]);
        attachMicTrackLifecycle(newTrack);
        rebuildLocalDisplayStream();
        await syncOutgoingTrackToAllPeers('audio', newTrack);
      } catch (err) {
        setMediaNotice(classifyMediaErrorMessage(err, 'Micro đã chọn'));
      }
    },
    [attachMicTrackLifecycle, rebuildLocalDisplayStream, syncOutgoingTrackToAllPeers],
  );

  // ── Unified Screen Share & Mobile Presentation Pipeline ──
  const cleanupScreenAudioMix = useCallback(() => {
    if (mixedAudioTrackRef.current) {
      try {
        mixedAudioTrackRef.current.stop();
      } catch {
        // ignore
      }
      mixedAudioTrackRef.current = null;
    }
    if (screenAudioMixCtxRef.current && screenAudioMixCtxRef.current.state !== 'closed') {
      void screenAudioMixCtxRef.current.close().catch(() => {});
    }
    screenAudioMixCtxRef.current = null;
  }, []);

  const stopScreenShare = useCallback(async () => {
    if (!screenSharingRef.current && !screenStreamRef.current) return;

    stopPresentationCanvasLoop();
    const hadMixedAudio = Boolean(mixedAudioTrackRef.current);
    screenStreamRef.current?.getTracks().forEach((t) => {
      t.onended = null;
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    screenStreamRef.current = null;
    cleanupScreenAudioMix();
    screenSharingRef.current = false;
    screenShareModeRef.current = 'none';
    setScreenSharing(false);
    setScreenShareMode('none');
    setPinnedUserId((prev) => (prev === normalizedMyId ? null : prev));

    const restoredCamTrack = camOnRef.current
      ? (camStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null)
      : null;

    rebuildLocalDisplayStream();
    await syncOutgoingTrackToAllPeers('video', restoredCamTrack, 950_000);
    if (hadMixedAudio) {
      const restoredMicTrack =
        micStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      await syncOutgoingTrackToAllPeers('audio', restoredMicTrack);
    }
    broadcastMediaState({ screenSharing: false });

    // Xóa khung hình fallback trên server ngay lập tức
    void fetch(`/api/live-classes/${initialSession.id}/screen-frame`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clear: true }),
    }).catch(() => {});
  }, [
    broadcastMediaState,
    cleanupScreenAudioMix,
    initialSession.id,
    normalizedMyId,
    rebuildLocalDisplayStream,
    stopPresentationCanvasLoop,
    syncOutgoingTrackToAllPeers,
  ]);

  const activateScreenShareStream = useCallback(
    async (displayStream: MediaStream, mode: Exclude<ScreenShareMode, 'none'>) => {
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      try {
        screenTrack.contentHint = mode === 'rear-cam' ? 'motion' : 'detail';
      } catch {
        // Ignore if browser does not support contentHint
      }

      screenStreamRef.current = displayStream;
      screenSharingRef.current = true;
      screenShareModeRef.current = mode;
      setScreenSharing(true);
      setScreenShareMode(mode);
      setLayoutMode('spotlight');
      setPinnedUserId(normalizedMyId);

      // Nếu tab trình chiếu có kèm âm thanh -> trộn mượt cùng Micro qua Web Audio mà KHÔNG bao giờ tắt Mic
      const screenAudioTrack = displayStream.getAudioTracks()[0] ?? null;
      if (screenAudioTrack && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          try {
            cleanupScreenAudioMix();
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            const dest = ctx.createMediaStreamDestination();
            ctx.createMediaStreamSource(new MediaStream([screenAudioTrack])).connect(dest);
            const liveMic = micStreamRef.current
              ?.getAudioTracks()
              .find((t) => t.readyState === 'live');
            if (liveMic) {
              ctx.createMediaStreamSource(new MediaStream([liveMic])).connect(dest);
            }
            const mixed = dest.stream.getAudioTracks()[0] ?? null;
            if (mixed) {
              screenAudioMixCtxRef.current = ctx;
              mixedAudioTrackRef.current = mixed;
              await syncOutgoingTrackToAllPeers('audio', mixed);
            } else {
              void ctx.close().catch(() => {});
            }
          } catch {
            // Fallback giữ nguyên track mic hiện tại
          }
        }
      } else {
        // Không có âm thanh tab -> gửi thẳng rawMicTrack gốc, KHÔNG ép chạy qua AudioContext
        cleanupScreenAudioMix();
        const rawMic = micStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
        if (rawMic) {
          await syncOutgoingTrackToAllPeers('audio', rawMic);
        }
      }

      screenTrack.onended = () => {
        void stopScreenShare();
      };

      rebuildLocalDisplayStream();
      await syncOutgoingTrackToAllPeers('video', screenTrack, 1_800_000);
      broadcastMediaState({ screenSharing: true });
    },
    [
      broadcastMediaState,
      cleanupScreenAudioMix,
      normalizedMyId,
      rebuildLocalDisplayStream,
      stopScreenShare,
      syncOutgoingTrackToAllPeers,
    ],
  );

  // ── Mobile Presentation Modes (Bảng trắng / Slide-Ảnh / Camera sau) ──
  const startMobileWhiteboardShare = useCallback(async () => {
    setMobilePresentModalOpen(false);
    setIsTogglingScreen(true);
    try {
      stopPresentationCanvasLoop();

      const bufferCanvas = document.createElement('canvas');
      bufferCanvas.width = 960;
      bufferCanvas.height = 540;
      paintInitialWhiteboardCanvas(bufferCanvas, currentUser.fullName);
      whiteboardBufferCanvasRef.current = bufferCanvas;

      const streamCanvas = document.createElement('canvas');
      streamCanvas.width = 960;
      streamCanvas.height = 540;
      presentationStreamCanvasRef.current = streamCanvas;

      let tick = 0;
      const renderComposite = () => {
        const ctx = streamCanvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(bufferCanvas, 0, 0);
        // Nhịp cập nhật nhẹ góc phải trên để `canvas.captureStream` liên tục phát RTP frame sang người xem
        tick = (tick + 1) % 2;
        ctx.fillStyle = tick === 0 ? '#10B981' : '#34D399';
        ctx.beginPath();
        ctx.arc(streamCanvas.width - 28, 28, 6, 0, Math.PI * 2);
        ctx.fill();
      };

      renderComposite();
      presentationTickTimerRef.current = setInterval(renderComposite, 250);

      const capturedStream = streamCanvas.captureStream(15);
      await activateScreenShareStream(capturedStream, 'whiteboard');
    } catch {
      setMediaNotice('Không thể khởi tạo Bảng trắng trình chiếu.');
    } finally {
      setIsTogglingScreen(false);
    }
  }, [activateScreenShareStream, currentUser.fullName, stopPresentationCanvasLoop]);

  const drawCurrentSlideToCanvas = useCallback((slideIdx: number) => {
    const streamCanvas = presentationStreamCanvasRef.current;
    if (!streamCanvas) return;
    const ctx = streamCanvas.getContext('2d');
    if (!ctx) return;

    const w = streamCanvas.width;
    const h = streamCanvas.height;
    ctx.fillStyle = '#070D18';
    ctx.fillRect(0, 0, w, h);

    const imgs = slideImageElementsRef.current;
    const img = imgs[slideIdx];
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const dw = Math.round(img.naturalWidth * scale);
      const dh = Math.round(img.naturalHeight * scale);
      const dx = Math.round((w - dw) / 2);
      const dy = Math.round((h - dh) / 2);
      ctx.drawImage(img, dx, dy, dw, dh);
    }

    // Nhãn số trang slide góc dưới phải
    if (imgs.length > 0) {
      const label = `Trang ${slideIdx + 1} / ${imgs.length}`;
      ctx.fillStyle = 'rgba(15, 27, 46, 0.82)';
      ctx.fillRect(w - 138, h - 42, 122, 28);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(label, w - 124, h - 23);
    }
  }, []);

  const handleSlideFilesSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      if (files.length === 0) return;

      setMobilePresentModalOpen(false);
      setIsTogglingScreen(true);
      try {
        stopPresentationCanvasLoop();

        const loadedUrls: string[] = [];
        const loadedImgs: HTMLImageElement[] = [];

        for (const file of files.slice(0, 25)) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('read-failed'));
            reader.readAsDataURL(file);
          });
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('img-failed'));
            image.src = dataUrl;
          });
          loadedUrls.push(dataUrl);
          loadedImgs.push(img);
        }

        if (loadedImgs.length === 0) return;

        slideImageElementsRef.current = loadedImgs;
        currentSlideIndexRef.current = 0;
        setSlideImages(loadedUrls);
        setCurrentSlideIndex(0);

        const streamCanvas = document.createElement('canvas');
        streamCanvas.width = 1280;
        streamCanvas.height = 720;
        presentationStreamCanvasRef.current = streamCanvas;

        let pulse = 0;
        const tickSlide = () => {
          drawCurrentSlideToCanvas(currentSlideIndexRef.current);
          const ctx = streamCanvas.getContext('2d');
          if (ctx) {
            pulse = (pulse + 1) % 2;
            ctx.fillStyle = pulse === 0 ? '#10B981' : '#34D399';
            ctx.fillRect(streamCanvas.width - 10, 10, 4, 4);
          }
        };

        tickSlide();
        presentationTickTimerRef.current = setInterval(tickSlide, 250);

        const capturedStream = streamCanvas.captureStream(12);
        await activateScreenShareStream(capturedStream, 'slides');
      } catch {
        setMediaNotice('Không thể đọc tệp ảnh trình chiếu. Vui lòng chọn ảnh PNG/JPG hợp lệ.');
      } finally {
        setIsTogglingScreen(false);
      }
    },
    [activateScreenShareStream, drawCurrentSlideToCanvas, stopPresentationCanvasLoop],
  );

  const handleChangeSlide = useCallback(
    (delta: number) => {
      const total = slideImageElementsRef.current.length;
      if (total <= 1) return;
      const next = (currentSlideIndexRef.current + delta + total) % total;
      currentSlideIndexRef.current = next;
      setCurrentSlideIndex(next);
      drawCurrentSlideToCanvas(next);
    },
    [drawCurrentSlideToCanvas],
  );

  const startMobileRearCameraShare = useCallback(async () => {
    setMobilePresentModalOpen(false);
    setIsTogglingScreen(true);
    try {
      let rearStream: MediaStream;
      try {
        rearStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        rearStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      await activateScreenShareStream(rearStream, 'rear-cam');
    } catch (err) {
      setMediaNotice(classifyMediaErrorMessage(err, 'Camera sau để trình chiếu'));
    } finally {
      setIsTogglingScreen(false);
    }
  }, [activateScreenShareStream]);

  // Thao tác vẽ trực tiếp lên Bảng trắng (hỗ trợ cả cảm ứng ngón tay trên Điện thoại & chuột)
  const getWhiteboardCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const buf = whiteboardBufferCanvasRef.current;
    if (!buf || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * buf.width,
      y: Math.max(58, ((e.clientY - rect.top) / rect.height) * buf.height),
    };
  };

  const handleWhiteboardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    isDrawingWhiteboardRef.current = true;
    const pt = getWhiteboardCoords(e);
    lastDrawPointRef.current = pt;

    const ctx = whiteboardBufferCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = whiteboardColorRef.current;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handleWhiteboardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingWhiteboardRef.current || !lastDrawPointRef.current) return;
    const pt = getWhiteboardCoords(e);
    const ctx = whiteboardBufferCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = whiteboardColorRef.current;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastDrawPointRef.current.x, lastDrawPointRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    lastDrawPointRef.current = pt;
  };

  const handleWhiteboardPointerUp = () => {
    isDrawingWhiteboardRef.current = false;
    lastDrawPointRef.current = null;
  };

  const handleClearWhiteboard = useCallback(() => {
    if (!whiteboardBufferCanvasRef.current) return;
    paintInitialWhiteboardCanvas(whiteboardBufferCanvasRef.current, currentUser.fullName);
  }, [currentUser.fullName]);

  const toggleScreenShare = useCallback(async () => {
    if (isTogglingScreen) return;
    if (screenSharingRef.current) {
      setIsTogglingScreen(true);
      try {
        await stopScreenShare();
      } finally {
        setIsTogglingScreen(false);
      }
      return;
    }

    // Trên Điện thoại (iOS Safari / Chrome Android không có getDisplayMedia) -> mở chế độ Trình chiếu Di động (Bảng trắng / Slide-Ảnh / Camera sau)
    if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') {
      setMobilePresentModalOpen(true);
      return;
    }

    setIsTogglingScreen(true);
    try {
      let displayStream: MediaStream;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 24, max: 30 } },
          audio: true,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof Error ? firstErr.name : '';
        if (errName === 'NotAllowedError' || errName === 'AbortError') {
          throw firstErr;
        }
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 24, max: 30 } },
          audio: false,
        });
      }

      await activateScreenShareStream(displayStream, 'display');
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName !== 'NotAllowedError' && errName !== 'AbortError') {
        setMediaNotice('Không thể chia sẻ màn hình. Vui lòng thử lại.');
      }
    } finally {
      setIsTogglingScreen(false);
    }
  }, [activateScreenShareStream, isTogglingScreen, stopScreenShare]);

  // ── Tầng dự phòng khung hình Trình chiếu JPEG nhẹ (~1 fps) lên Server cho các mạng bị tường lửa chặn cực đoan ──
  const remoteParticipants = useMemo(
    () => participants.filter((p) => p.userId.toLowerCase() !== normalizedMyId),
    [normalizedMyId, participants],
  );

  // Chỉ kích hoạt gửi khung hình JPEG fallback (~1 fps) khi có ít nhất 1 peer từ xa CHƯA đạt `connected`/`completed` (tường lửa cực đoan)
  const hasAnyUnconnectedRemotePeer = useMemo(() => {
    return remoteParticipants.some((p) => {
      const st = peerConnStates[p.userId.toLowerCase()];
      return st !== 'connected' && st !== 'completed';
    });
  }, [peerConnStates, remoteParticipants]);

  useEffect(() => {
    if (!screenSharing || sessionStatus !== 'live' || !hasAnyUnconnectedRemotePeer) return;

    let cancelled = false;
    const captureVideo = document.createElement('video');
    captureVideo.muted = true;
    captureVideo.playsInline = true;

    const activeScreenStream = screenStreamRef.current;
    if (activeScreenStream && screenShareModeRef.current !== 'whiteboard' && screenShareModeRef.current !== 'slides') {
      captureVideo.srcObject = new MediaStream(activeScreenStream.getVideoTracks());
      void captureVideo.play().catch(() => {});
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = 854;
    offscreen.height = 480;

    const pushFrame = async () => {
      if (cancelled || isUploadingScreenFrameRef.current || !screenSharingRef.current) return;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;

      let hasSource = false;
      if (
        (screenShareModeRef.current === 'whiteboard' || screenShareModeRef.current === 'slides') &&
        presentationStreamCanvasRef.current
      ) {
        ctx.drawImage(presentationStreamCanvasRef.current, 0, 0, offscreen.width, offscreen.height);
        hasSource = true;
      } else if (captureVideo.videoWidth > 0 && captureVideo.videoHeight > 0) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, offscreen.width, offscreen.height);
        const scale = Math.min(
          offscreen.width / captureVideo.videoWidth,
          offscreen.height / captureVideo.videoHeight,
        );
        const dw = Math.round(captureVideo.videoWidth * scale);
        const dh = Math.round(captureVideo.videoHeight * scale);
        const dx = Math.round((offscreen.width - dw) / 2);
        const dy = Math.round((offscreen.height - dh) / 2);
        ctx.drawImage(captureVideo, dx, dy, dw, dh);
        hasSource = true;
      }

      if (!hasSource) return;

      const frameDataUrl = offscreen.toDataURL('image/jpeg', 0.48);
      if (frameDataUrl.length > 240_000) return;

      isUploadingScreenFrameRef.current = true;
      try {
        await fetch(`/api/live-classes/${initialSession.id}/screen-frame`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ frameDataUrl }),
        });
      } catch {
        // Ignore transient upload error
      } finally {
        isUploadingScreenFrameRef.current = false;
      }
    };

    const timer = setInterval(() => {
      void pushFrame();
    }, 1250);

    return () => {
      cancelled = true;
      clearInterval(timer);
      captureVideo.srcObject = null;
    };
  }, [hasAnyUnconnectedRemotePeer, initialSession.id, screenSharing, sessionStatus]);

  // Phía người xem: chỉ tải khung hình JPEG fallback khi có người đang trình chiếu mà WebRTC chưa `connected`
  const hasRemoteSharerPendingWebRtc = useMemo(() => {
    return remoteParticipants.some((p) => {
      const pid = p.userId.toLowerCase();
      const override = remoteMediaOverrides[pid];
      const isSharing = override ? override.screenSharing : Boolean(p.mediaState?.screenSharing);
      if (!isSharing) return false;
      const st = peerConnStates[pid];
      return st !== 'connected' && st !== 'completed';
    });
  }, [peerConnStates, remoteMediaOverrides, remoteParticipants]);

  useEffect(() => {
    if (!hasRemoteSharerPendingWebRtc || sessionStatus !== 'live') return;
    let active = true;

    const pullFallbackFrame = async () => {
      if (!active) return;
      try {
        const res = await fetch(`/api/live-classes/${initialSession.id}/screen-frame`, {
          cache: 'no-store',
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          active?: boolean;
          sharerUserId?: string;
          frameDataUrl?: string;
        };
        if (data.active && data.sharerUserId && data.frameDataUrl) {
          const sid = data.sharerUserId.toLowerCase();
          setFallbackScreenFrames((prev) => ({ ...prev, [sid]: data.frameDataUrl! }));
        }
      } catch {
        // Ignore fallback pull error
      }
    };

    void pullFallbackFrame();
    const timer = setInterval(() => {
      void pullFallbackFrame();
    }, 1100);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [hasRemoteSharerPendingWebRtc, initialSession.id, sessionStatus]);

  // ── Send Chat Message ──
  const handleSendChat = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = chatInput.trim();
      if (!trimmed || isSendingChat) return;

      setIsSendingChat(true);
      try {
        const res = await fetch(`/api/live-classes/${initialSession.id}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ content: trimmed }),
        });
        if (!res.ok) return;

        const data = (await res.json()) as { message?: LiveClassChatMessage };
        if (data.message) {
          knownMessageIdsRef.current.add(data.message.id);
          setMessages((prev) =>
            prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!],
          );
          setChatInput('');
        }
      } finally {
        setIsSendingChat(false);
      }
    },
    [chatInput, initialSession.id, isSendingChat],
  );

  // ── Leave Room / End Session ──
  const handleLeaveRoom = useCallback(async () => {
    if (isLeavingRoom) return;
    setIsLeavingRoom(true);
    hasExplicitlyExitedRef.current = true;
    hasCleanedUpRef.current = true;
    stopAllHardwareAndPeers();

    try {
      await fetch(`/api/live-classes/${initialSession.id}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instanceId: clientInstanceIdRef.current }),
      });
    } catch {
      // Ignore network errors while exiting
    }

    router.push(isTeacher ? '/teacher/live-classes' : '/student/live-classes');
    router.refresh();
  }, [initialSession.id, isLeavingRoom, isTeacher, router, stopAllHardwareAndPeers]);

  const handleConfirmEndSession = useCallback(async () => {
    if (!isTeacher || isEndingSession) return;
    setIsEndingSession(true);
    hasExplicitlyExitedRef.current = true;
    hasCleanedUpRef.current = true;
    stopAllHardwareAndPeers();

    try {
      await fetch(`/api/live-classes/${initialSession.id}/end`, {
        method: 'POST',
      });
    } catch {
      // Ignore network errors
    }

    setConfirmEndOpen(false);
    setSessionStatus('ended');
    router.push('/teacher/live-classes?tab=history');
    router.refresh();
  }, [initialSession.id, isEndingSession, isTeacher, router, stopAllHardwareAndPeers]);

  const handleCopyRoomCode = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(initialSession.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard API failure
    }
  }, [initialSession.roomCode]);

  // ── Build Normalized Tile Data for Local & All Online Remote Participants ──
  type RoomTileItem = {
    userId: string;
    fullName: string;
    subtitle: string | null;
    role: LiveClassRole;
    isLocal: boolean;
    stream: MediaStream | null;
    audioStream: MediaStream | null;
    videoTrackId: string | null;
    audioTrackId: string | null;
    camOn: boolean;
    micOn: boolean;
    screenSharing: boolean;
    fallbackScreenFrameUrl: string | null;
    connectionState: RTCIceConnectionState | 'idle';
    showRecoveringBadge: boolean;
  };

  const tiles = useMemo<RoomTileItem[]>(() => {
    const localTile: RoomTileItem = {
      userId: normalizedMyId,
      fullName: currentUser.fullName,
      subtitle: currentUser.studentCode,
      role: currentUser.role,
      isLocal: true,
      stream: localDisplayStream,
      audioStream: localDisplayStream,
      videoTrackId: localVideoTrackId,
      audioTrackId: localAudioTrackId,
      camOn,
      micOn,
      screenSharing,
      fallbackScreenFrameUrl: null,
      connectionState: 'connected',
      showRecoveringBadge: false,
    };

    const remoteTiles: RoomTileItem[] = remoteParticipants.map((p) => {
      const peerId = p.userId.toLowerCase();
      const stream = remoteStreams[peerId] ?? null;
      const dedicatedAudio = remoteAudioStreams[peerId] ?? null;
      const liveVideoTrack =
        stream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
      const liveAudioTrack =
        dedicatedAudio?.getAudioTracks().find((t) => t.readyState === 'live') ??
        stream?.getAudioTracks().find((t) => t.readyState === 'live') ??
        null;

      const serverState = p.mediaState;
      const p2pOverride = remoteMediaOverrides[peerId];
      // Chỉ dùng override DataChannel rất mới (< 6s) để phản hồi tức thì, sau đó luôn tin cậy trạng thái DB từ server
      const useP2pOverride = Boolean(
        p2pOverride &&
          (!serverState?.instanceId ||
            !p2pOverride.instanceId ||
            p2pOverride.instanceId === serverState.instanceId) &&
          Date.now() - p2pOverride.updatedAt < 6_000,
      );
      const mediaState = useP2pOverride ? p2pOverride : serverState;

      const remoteCamOn = mediaState
        ? Boolean(mediaState.camOn)
        : Boolean(liveVideoTrack && !liveVideoTrack.muted);
      const remoteMicOn = mediaState
        ? Boolean(mediaState.micOn)
        : Boolean(liveAudioTrack && !liveAudioTrack.muted);
      const remoteScreen = Boolean(mediaState?.screenSharing || serverState?.screenSharing);

      return {
        userId: peerId,
        fullName: p.fullName,
        subtitle: p.studentCode,
        role: p.role,
        isLocal: false,
        stream,
        audioStream: dedicatedAudio,
        videoTrackId: liveVideoTrack?.id ?? null,
        audioTrackId: liveAudioTrack?.id ?? null,
        camOn: remoteCamOn,
        micOn: remoteMicOn,
        screenSharing: remoteScreen,
        fallbackScreenFrameUrl: remoteScreen ? (fallbackScreenFrames[peerId] ?? null) : null,
        connectionState: peerConnStates[peerId] ?? 'new',
        showRecoveringBadge: Boolean(peerRecoveringBadges[peerId]),
      };
    });

    const all = [localTile, ...remoteTiles];
    all.sort((a, b) => {
      if (a.screenSharing !== b.screenSharing) return a.screenSharing ? -1 : 1;
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
    return all;
  }, [
    camOn,
    currentUser.fullName,
    currentUser.role,
    currentUser.studentCode,
    fallbackScreenFrames,
    localAudioTrackId,
    localDisplayStream,
    localVideoTrackId,
    micOn,
    normalizedMyId,
    peerConnStates,
    peerRecoveringBadges,
    remoteAudioStreams,
    remoteMediaOverrides,
    remoteParticipants,
    remoteStreams,
    screenSharing,
  ]);

  // Tự động chuyển Spotlight sang người vừa bật Trình chiếu màn hình (và trả về tự nhiên khi dừng chiếu)
  const activeRemoteSharerId = useMemo(
    () => tiles.find((t) => !t.isLocal && t.screenSharing)?.userId ?? null,
    [tiles],
  );
  const lastAutoPinnedSharerRef = useRef<string | null>(null);

  useEffect(() => {
    if (activeRemoteSharerId) {
      lastAutoPinnedSharerRef.current = activeRemoteSharerId;
      setLayoutMode('spotlight');
      setPinnedUserId(activeRemoteSharerId);
    } else if (lastAutoPinnedSharerRef.current) {
      const prevSharer = lastAutoPinnedSharerRef.current;
      lastAutoPinnedSharerRef.current = null;
      setPinnedUserId((cur) => (cur === prevSharer ? null : cur));
    }
  }, [activeRemoteSharerId]);

  // Spotlight priority: Active screen sharer -> Pinned user -> Remote Teacher -> Any Remote -> Local
  const spotlightTile = useMemo(() => {
    const sharer = tiles.find((t) => t.screenSharing);
    if (sharer && (!pinnedUserId || pinnedUserId === sharer.userId)) return sharer;
    if (pinnedUserId) {
      const pinned = tiles.find((t) => t.userId === pinnedUserId);
      if (pinned) return pinned;
    }
    if (sharer) return sharer;
    const remoteTeacher = tiles.find((t) => !t.isLocal && t.role === 'teacher');
    if (remoteTeacher) return remoteTeacher;
    const anyRemote = tiles.find((t) => !t.isLocal);
    if (anyRemote) return anyRemote;
    return tiles[0];
  }, [pinnedUserId, tiles]);

  const secondaryTiles = useMemo(
    () => tiles.filter((t) => t.userId !== spotlightTile?.userId),
    [spotlightTile?.userId, tiles],
  );

  const onlineTotalCount = Math.max(1, participants.length);

  // ── Session Ended Overlay ──
  if (sessionStatus === 'ended') {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#070D18] text-white p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#0F1B2E] p-6 text-center space-y-4 shadow-2xl">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-500/15 text-amber-400">
            <VideoOff className="size-7" />
          </span>
          <h1 className="text-lg font-bold">Buổi học trực tuyến đã kết thúc</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {endedNotice || 'Buổi học đã khép lại và toàn bộ dữ liệu điểm danh đã được lưu vào hệ thống.'}
          </p>
          <Button
            type="button"
            onClick={() => {
              router.push(isTeacher ? '/teacher/live-classes?tab=history' : '/student/live-classes');
              router.refresh();
            }}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
          >
            {isTeacher ? 'Xem lịch sử & điểm danh' : 'Quay lại danh sách lớp học'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full max-w-full flex-col overflow-hidden bg-[#070D18] text-white">
      {/* Input ẩn chọn ảnh trình chiếu Slide trên Điện thoại */}
      <input
        ref={slideFileInputRef}
        type="file"
        accept="image/*"
        multiple
        data-testid="mobile-slide-file-input"
        onChange={(e) => void handleSlideFilesSelected(e)}
        className="sr-only"
      />

      {/* ── TẦNG PHÁT ÂM THANH ĐỘC LẬP CHO MỌI PEER TỪ XA (HOÀN TOÀN TÁCH KHỎI <video>) ── */}
      <div aria-hidden="true" className="sr-only">
        {remoteParticipants.map((p) => {
          const peerId = p.userId.toLowerCase();
          const dedicatedAudio = remoteAudioStreams[peerId] ?? null;
          const audioTrack =
            dedicatedAudio?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
          return (
            <RemoteAudioPlayer
              key={peerId}
              peerId={peerId}
              peerName={p.fullName}
              audioStream={dedicatedAudio}
              audioTrackId={audioTrack?.id ?? null}
              playbackNonce={playbackNonce}
              onAutoplayBlocked={handleAutoplayBlocked}
              registerMediaEl={registerMediaEl}
            />
          );
        })}
      </div>

      {/* ── TOPBAR PHÒNG HỌC ── */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0B1628]/95 px-3 sm:px-5 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white shadow-xs">
            <Radio className="size-3 animate-pulse" />
            <span>LIVE</span>
          </span>

          <div className="min-w-0">
            <h1 className="truncate text-sm sm:text-base font-bold text-white leading-tight">
              {initialSession.title}
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="truncate max-w-[140px] sm:max-w-[260px]">
                {initialSession.className || 'Mở chung tất cả sinh viên'}
              </span>
              <span className="hidden sm:inline text-slate-600">•</span>
              <button
                type="button"
                onClick={() => void handleCopyRoomCode()}
                title="Sao chép mã phòng"
                className="hidden sm:inline-flex items-center gap-1 font-mono text-slate-300 hover:text-white cursor-pointer"
              >
                <span>{initialSession.roomCode}</span>
                {copiedCode ? (
                  <Check className="size-3 text-emerald-400" />
                ) : (
                  <Copy className="size-3" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            suppressHydrationWarning
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-200 tabular-nums"
          >
            <Clock3 className="size-3.5 text-blue-400" />
            <span>{formatClockTimer(elapsedSeconds)}</span>
          </span>

          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === 'spotlight' ? 'grid' : 'spotlight'))}
            title={layoutMode === 'spotlight' ? 'Chuyển sang dạng Lưới' : 'Chuyển sang Spotlight'}
            aria-label={layoutMode === 'spotlight' ? 'Chuyển sang dạng Lưới' : 'Chuyển sang Spotlight'}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer transition"
          >
            {layoutMode === 'spotlight' ? (
              <>
                <LayoutGrid className="size-3.5 text-blue-400" />
                <span>Lưới</span>
              </>
            ) : (
              <>
                <SquareSplitHorizontal className="size-3.5 text-blue-400" />
                <span>Spotlight</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'participants' ? 'none' : 'participants'))}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              sidePanel === 'participants'
                ? 'border-blue-500 bg-blue-600 text-white'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Users className="size-3.5" />
            <span className="tabular-nums">{onlineTotalCount}</span>
          </button>
        </div>
      </header>

      {/* ── THANH NÚT BẬT ÂM THANH NỔI BẬT KHI TRÌNH DUYỆT CHẶN AUTOPLAY ── */}
      {audioAutoplayBlocked && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 border-b border-amber-500/50 bg-amber-500/20 px-4 py-2 text-xs sm:text-sm text-amber-100">
          <button
            type="button"
            data-testid="unlock-audio-banner-btn"
            onClick={handleUnlockAudio}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-1.5 text-xs sm:text-sm font-bold text-slate-950 shadow-md cursor-pointer transition"
          >
            <Volume2 className="size-4 shrink-0" />
            <span>🔊 Nhấn vào đây để bật âm thanh lớp học</span>
          </button>
        </div>
      )}

      {secureContextWarning && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-500/40 bg-rose-950/75 px-4 py-2 text-xs text-rose-100">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="size-4 shrink-0 text-rose-400" />
            <span className="leading-snug">{secureContextWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setSecureContextWarning(null)}
            aria-label="Đóng cảnh báo"
            className="shrink-0 rounded p-1 text-rose-300 hover:bg-rose-900/60 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {mediaNotice && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-blue-500/30 bg-blue-950/70 px-4 py-2 text-xs text-blue-100">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="size-4 shrink-0 text-amber-400" />
            <span className="leading-snug">{mediaNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setMediaNotice(null)}
            aria-label="Đóng thông báo"
            className="shrink-0 rounded p-1 text-blue-200 hover:bg-blue-900/60 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* ── THANH CÔNG CỤ TRÌNH CHIẾU DI ĐỘNG (BẢNG TRẮNG / SLIDE) KHI ĐANG CHIA SẺ ── */}
      {screenSharing && (screenShareMode === 'whiteboard' || screenShareMode === 'slides') && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-emerald-500/35 bg-emerald-950/40 px-3 py-1.5 text-xs">
          {screenShareMode === 'whiteboard' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                <PenTool className="size-3.5" />
                <span>Chạm lên bảng để vẽ trực tiếp:</span>
              </span>
              <div className="flex items-center gap-1.5">
                {WHITEBOARD_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setWhiteboardColor(c)}
                    aria-label={`Chọn màu vẽ ${c}`}
                    style={{ backgroundColor: c }}
                    className={`size-5 rounded-full border transition cursor-pointer ${
                      whiteboardColor === c
                        ? 'scale-110 border-white ring-2 ring-white/70'
                        : 'border-slate-700 opacity-80'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handleClearWhiteboard}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Eraser className="size-3" />
                <span>Xóa bảng</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-emerald-300">
                Slide {currentSlideIndex + 1} / {Math.max(1, slideImages.length)}
              </span>
              {slideImages.length > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleChangeSlide(-1)}
                    aria-label="Slide trước"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeSlide(1)}
                    aria-label="Slide kế tiếp"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => slideFileInputRef.current?.click()}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Đổi ảnh
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void stopScreenShare()}
            className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
          >
            Dừng chiếu
          </button>
        </div>
      )}

      {/* ── KHU VỰC SÂN KHẤU VIDEO + BẢNG CHAT / THÀNH VIÊN ── */}
      <div className="relative flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <main className="flex-1 min-h-0 min-w-0 p-2.5 sm:p-4 overflow-hidden">
          {layoutMode === 'grid' || tiles.length <= 1 ? (
            <div
              className={`grid h-full w-full min-w-0 gap-2.5 sm:gap-3 ${
                tiles.length === 1
                  ? 'grid-cols-1'
                  : tiles.length === 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : tiles.length <= 4
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {tiles.map((tile) => (
                <div key={tile.userId} className="relative min-h-0 min-w-0 h-full">
                  <VideoTile
                    tileKey={tile.userId}
                    stream={tile.stream}
                    audioStream={tile.audioStream}
                    videoTrackId={tile.videoTrackId}
                    audioTrackId={tile.audioTrackId}
                    isLocal={tile.isLocal}
                    mirror={tile.isLocal && !tile.screenSharing}
                    objectFit={tile.screenSharing ? 'contain' : 'cover'}
                    name={tile.fullName}
                    subtitle={tile.subtitle}
                    role={tile.role}
                    camOn={tile.camOn}
                    micOn={tile.micOn}
                    screenSharing={tile.screenSharing}
                    fallbackScreenFrameUrl={tile.fallbackScreenFrameUrl}
                    connectionState={tile.connectionState}
                    showRecoveringBadge={tile.showRecoveringBadge}
                    isPinned={pinnedUserId === tile.userId}
                    onTogglePin={() => {
                      setPinnedUserId((prev) => (prev === tile.userId ? null : tile.userId));
                      setLayoutMode('spotlight');
                    }}
                    playbackNonce={playbackNonce}
                  />
                  {tile.isLocal && screenSharing && screenShareMode === 'whiteboard' && (
                    <div
                      data-testid="whiteboard-touch-surface"
                      onPointerDown={handleWhiteboardPointerDown}
                      onPointerMove={handleWhiteboardPointerMove}
                      onPointerUp={handleWhiteboardPointerUp}
                      onPointerCancel={handleWhiteboardPointerUp}
                      className="absolute inset-0 z-20 cursor-crosshair touch-none"
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-full w-full min-h-0 min-w-0 flex-col lg:flex-row gap-2.5 sm:gap-3">
              {/* Khung Spotlight lớn nhất */}
              {spotlightTile && (
                <div
                  data-testid="spotlight-stage"
                  data-spotlight-user={spotlightTile.userId}
                  className="relative flex-1 min-h-0 min-w-0"
                >
                  <VideoTile
                    tileKey={spotlightTile.userId}
                    stream={spotlightTile.stream}
                    audioStream={spotlightTile.audioStream}
                    videoTrackId={spotlightTile.videoTrackId}
                    audioTrackId={spotlightTile.audioTrackId}
                    isLocal={spotlightTile.isLocal}
                    mirror={spotlightTile.isLocal && !spotlightTile.screenSharing}
                    objectFit={spotlightTile.screenSharing ? 'contain' : 'cover'}
                    name={spotlightTile.fullName}
                    subtitle={spotlightTile.subtitle}
                    role={spotlightTile.role}
                    camOn={spotlightTile.camOn}
                    micOn={spotlightTile.micOn}
                    screenSharing={spotlightTile.screenSharing}
                    fallbackScreenFrameUrl={spotlightTile.fallbackScreenFrameUrl}
                    connectionState={spotlightTile.connectionState}
                    showRecoveringBadge={spotlightTile.showRecoveringBadge}
                    isPinned={pinnedUserId === spotlightTile.userId}
                    onTogglePin={() =>
                      setPinnedUserId((prev) =>
                        prev === spotlightTile.userId ? null : spotlightTile.userId,
                      )
                    }
                    playbackNonce={playbackNonce}
                  />
                  {spotlightTile.isLocal && screenSharing && screenShareMode === 'whiteboard' && (
                    <div
                      data-testid="whiteboard-touch-surface"
                      onPointerDown={handleWhiteboardPointerDown}
                      onPointerMove={handleWhiteboardPointerMove}
                      onPointerUp={handleWhiteboardPointerUp}
                      onPointerCancel={handleWhiteboardPointerUp}
                      className="absolute inset-0 z-20 cursor-crosshair touch-none"
                    />
                  )}
                </div>
              )}

              {/* Dải ảnh thu nhỏ các thành viên còn lại */}
              {secondaryTiles.length > 0 && (
                <div className="flex shrink-0 flex-row lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:overflow-x-hidden lg:w-64 xl:w-72 pb-0.5 lg:pb-0">
                  {secondaryTiles.map((tile) => (
                    <div
                      key={tile.userId}
                      className="h-28 w-44 sm:h-32 sm:w-48 lg:h-40 lg:w-full shrink-0"
                    >
                      <VideoTile
                        tileKey={tile.userId}
                        stream={tile.stream}
                        audioStream={tile.audioStream}
                        videoTrackId={tile.videoTrackId}
                        audioTrackId={tile.audioTrackId}
                        isLocal={tile.isLocal}
                        mirror={tile.isLocal && !tile.screenSharing}
                        objectFit={tile.screenSharing ? 'contain' : 'cover'}
                        name={tile.fullName}
                        subtitle={tile.subtitle}
                        role={tile.role}
                        camOn={tile.camOn}
                        micOn={tile.micOn}
                        screenSharing={tile.screenSharing}
                        fallbackScreenFrameUrl={tile.fallbackScreenFrameUrl}
                        connectionState={tile.connectionState}
                        showRecoveringBadge={tile.showRecoveringBadge}
                        isPinned={pinnedUserId === tile.userId}
                        onTogglePin={() =>
                          setPinnedUserId((prev) => (prev === tile.userId ? null : tile.userId))
                        }
                        compact
                        playbackNonce={playbackNonce}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>

        {/* ── NGĂN KÉO PHẢI: CHAT TRONG LỚP / DANH SÁCH THÀNH VIÊN ── */}
        {sidePanel !== 'none' && (
          <aside className="fixed inset-y-0 right-0 z-40 flex w-[min(100vw,360px)] flex-col border-l border-slate-800 bg-[#0B1628] shadow-2xl lg:static lg:z-auto lg:w-80 xl:w-96 lg:shadow-none">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 font-bold text-sm text-white">
                {sidePanel === 'chat' ? (
                  <>
                    <MessageSquare className="size-4 text-blue-400" />
                    <span>Trò chuyện lớp học</span>
                  </>
                ) : (
                  <>
                    <Users className="size-4 text-blue-400" />
                    <span>Thành viên ({onlineTotalCount})</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSidePanel('none')}
                aria-label="Đóng bảng phụ"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {sidePanel === 'chat' ? (
              <>
                <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5">
                  {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center text-center px-4 py-8 text-slate-400">
                      <MessageSquare className="size-8 opacity-40 mb-2" />
                      <p className="text-xs font-medium text-slate-300">Chưa có tin nhắn nào</p>
                      <p className="text-[11px] mt-1">
                        Gửi câu hỏi hoặc trao đổi trực tiếp với lớp học tại đây.
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      if (msg.senderRole === 'system') {
                        const isLeftEvent = /rời phòng/i.test(msg.content);
                        return (
                          <div
                            key={msg.id}
                            data-testid="live-system-message"
                            data-system-event={isLeftEvent ? 'left' : 'joined'}
                            className="flex justify-center py-0.5"
                          >
                            <div
                              className={`inline-flex max-w-[95%] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium leading-snug ${
                                isLeftEvent
                                  ? 'border-amber-500/25 bg-amber-500/10 text-amber-200'
                                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                              }`}
                            >
                              {isLeftEvent ? (
                                <UserMinus className="size-3 shrink-0 text-amber-400" />
                              ) : (
                                <UserPlus className="size-3 shrink-0 text-emerald-400" />
                              )}
                              <span className="break-words">{msg.content}</span>
                              <span className="shrink-0 text-[10px] opacity-70 tabular-nums">
                                {formatTimeOnlyVi(msg.createdAt)}
                              </span>
                            </div>
                          </div>
                        );
                      }

                      const isMine = msg.senderId.toLowerCase() === normalizedMyId;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="mb-0.5 flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
                            <span className="font-semibold text-slate-300">
                              {isMine ? 'Bạn' : msg.senderName}
                            </span>
                            {msg.senderRole === 'teacher' && (
                              <span className="rounded bg-blue-600/30 px-1.5 py-0.2 text-[9px] font-bold text-blue-300">
                                GV
                              </span>
                            )}
                            <span>{formatTimeOnlyVi(msg.createdAt)}</span>
                          </div>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs sm:text-sm leading-relaxed break-words ${
                              isMine
                                ? 'rounded-tr-sm bg-blue-600 text-white'
                                : 'rounded-tl-sm bg-slate-800/90 text-slate-100 border border-slate-700/70'
                            }`}
                          >
                            {msg.content}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>

                <form
                  onSubmit={(e) => void handleSendChat(e)}
                  className="flex shrink-0 items-center gap-2 border-t border-slate-800 p-3 bg-[#08101E]"
                >
                  <Input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Nhập tin nhắn trao đổi..."
                    maxLength={1000}
                    className="h-9 flex-1 bg-slate-900 border-slate-700 text-sm text-white placeholder:text-slate-400"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!chatInput.trim() || isSendingChat}
                    aria-label="Gửi tin nhắn"
                    className="h-9 w-9 p-0 shrink-0 bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                  >
                    {isSendingChat ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                  </Button>
                </form>
              </>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                {tiles.map((t) => (
                  <div
                    key={t.userId}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${
                          t.role === 'teacher' ? 'bg-blue-600' : 'bg-slate-700'
                        }`}
                      >
                        {getInitials(t.fullName)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs sm:text-sm font-semibold text-white">
                          {t.fullName}
                          {t.isLocal ? ' (Bạn)' : ''}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {t.role === 'teacher'
                            ? 'Giảng viên'
                            : t.subtitle
                              ? `Sinh viên · ${t.subtitle}`
                              : 'Sinh viên'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {t.screenSharing && (
                        <MonitorUp className="size-3.5 text-emerald-400" aria-label="Đang trình chiếu" />
                      )}
                      {t.micOn ? (
                        <Mic className="size-3.5 text-emerald-400" aria-label="Micro đang bật" />
                      ) : (
                        <MicOff className="size-3.5 text-rose-400" aria-label="Micro đang tắt" />
                      )}
                      {t.camOn ? (
                        <Video className="size-3.5 text-emerald-400" aria-label="Camera đang bật" />
                      ) : (
                        <VideoOff className="size-3.5 text-slate-500" aria-label="Camera đang tắt" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* ── THANH ĐIỀU KHIỂN DƯỚI CÙNG (ZOOM / GOOGLE MEET DOCK) ── */}
      <footer className="relative shrink-0 border-t border-slate-800/90 bg-[#0B1628]/95 px-2.5 sm:px-5 py-2.5 backdrop-blur">
        {/* Popover chọn thiết bị Camera, Micro & Thông tin mạng WebRTC (P2P vs TURN Relay) */}
        {deviceMenuOpen && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-[min(calc(100vw-1.25rem),380px)] rounded-2xl border border-slate-700 bg-[#0F1B2E] p-4 shadow-2xl space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Settings2 className="size-4 text-blue-400" />
                <span>Thiết bị & Thông tin mạng</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void refreshMediaDevices();
                    void collectPeerNetworkTelemetry();
                  }}
                  title="Làm mới thiết bị & thông số mạng"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <RefreshCw className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceMenuOpen(false)}
                  aria-label="Đóng chọn thiết bị"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="space-y-1">
                <label htmlFor="live-camera-select" className="block font-semibold text-slate-300">
                  Camera
                </label>
                <select
                  id="live-camera-select"
                  value={selectedVideoDeviceId}
                  onChange={(e) => void handleSelectVideoDevice(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">Không phát hiện Camera</option>
                  ) : (
                    videoDevices.map((d) => (
                      <option key={d.deviceId || d.label} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="live-mic-select" className="block font-semibold text-slate-300">
                  Micro
                </label>
                <select
                  id="live-mic-select"
                  value={selectedAudioDeviceId}
                  onChange={(e) => void handleSelectAudioDevice(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  {audioDevices.length === 0 ? (
                    <option value="">Không phát hiện Micro</option>
                  ) : (
                    audioDevices.map((d) => (
                      <option key={d.deviceId || d.label} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))
                  )}
                </select>
                <LiveMicVuMeter
                  stream={localDisplayStream}
                  audioTrackId={localAudioTrackId}
                  micOn={micOn}
                />
              </div>
            </div>

            {/* Khối chỉ báo kỹ thuật kết nối WebRTC (P2P trực tiếp vs Relay TURN + tốc độ gói Audio/Video) */}
            <div
              data-testid="network-telemetry-box"
              className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-3 space-y-2 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                  <Activity className="size-3.5 text-emerald-400" />
                  <span>Đường truyền WebRTC</span>
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    hasVerifiedTurn
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {hasVerifiedTurn ? 'TURN Relay sẵn sàng' : 'Chỉ STUN'}
                </span>
              </div>

              {remoteParticipants.length === 0 ? (
                <p className="text-slate-400">Đang chờ thành viên khác vào phòng...</p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {remoteParticipants.map((rp) => {
                    const pid = rp.userId.toLowerCase();
                    const stat = networkTelemetry[pid];
                    return (
                      <div
                        key={pid}
                        className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-white max-w-[160px]">
                            {rp.fullName}
                          </span>
                          <span
                            data-testid={`peer-transport-mode-${pid}`}
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              stat?.transportLabel === 'Relay (TURN)'
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                                : stat?.transportLabel === 'P2P trực tiếp'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                  : 'bg-slate-800 text-amber-300'
                            }`}
                          >
                            {stat?.transportLabel ?? 'Đang kết nối...'}
                          </span>
                        </div>
                        {stat && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 font-mono">
                            <span>
                              Audio: {stat.audioKbps} kbps ({stat.audioRxPackets} gói)
                            </span>
                            <span>
                              Video: {stat.videoKbps} kbps ({stat.videoFramesDecoded} f)
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-5xl items-center justify-center sm:justify-between gap-2">
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 min-w-0">
            <span className="size-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              {currentUser.fullName} · {isTeacher ? 'Giảng viên chủ phòng' : 'Sinh viên'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void toggleMic()}
              disabled={isTogglingMic}
              data-testid="toggle-mic-btn"
              title={micOn ? 'Tắt Micro' : 'Bật Micro'}
              aria-label={micOn ? 'Tắt Micro' : 'Bật Micro'}
              className={`inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl px-3 sm:px-3.5 text-xs font-semibold transition cursor-pointer ${
                micOn
                  ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                  : 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/30'
              }`}
            >
              {micOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}
              <span className="hidden sm:inline">{micOn ? 'Tắt Mic' : 'Bật Mic'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleCamera()}
              disabled={isTogglingCam}
              data-testid="toggle-cam-btn"
              title={camOn ? 'Tắt Camera' : 'Bật Camera'}
              aria-label={camOn ? 'Tắt Camera' : 'Bật Camera'}
              className={`inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl px-3 sm:px-3.5 text-xs font-semibold transition cursor-pointer ${
                camOn
                  ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                  : 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/30'
              }`}
            >
              {camOn ? <Video className="size-4" /> : <VideoOff className="size-4" />}
              <span className="hidden sm:inline">{camOn ? 'Tắt Cam' : 'Bật Cam'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              disabled={isTogglingScreen}
              data-testid="toggle-screen-btn"
              title={screenSharing ? 'Dừng trình chiếu' : 'Trình chiếu màn hình'}
              aria-label={screenSharing ? 'Dừng trình chiếu' : 'Trình chiếu màn hình'}
              className={`inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl px-3 sm:px-3.5 text-xs font-semibold transition cursor-pointer ${
                screenSharing
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/30'
                  : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
              }`}
            >
              {screenSharing ? (
                <MonitorOff className="size-4" />
              ) : (
                <MonitorUp className="size-4" />
              )}
              <span className="hidden md:inline">
                {screenSharing ? 'Dừng chiếu' : 'Trình chiếu'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDeviceMenuOpen((o) => !o);
                void collectPeerNetworkTelemetry();
              }}
              data-testid="device-settings-btn"
              title="Thiết bị & Thông tin mạng"
              aria-label="Thiết bị & Thông tin mạng"
              className={`inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition cursor-pointer ${
                deviceMenuOpen
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
              }`}
            >
              <Settings2 className="size-4" />
              <span className="hidden lg:inline">Thiết bị</span>
            </button>

            <button
              type="button"
              onClick={() => setSidePanel((p) => (p === 'chat' ? 'none' : 'chat'))}
              data-testid="toggle-chat-btn"
              title="Trò chuyện lớp học"
              aria-label="Trò chuyện lớp học"
              className={`relative inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl px-3 sm:px-3.5 text-xs font-semibold transition cursor-pointer ${
                sidePanel === 'chat'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
              }`}
            >
              <MessageSquare className="size-4" />
              <span className="hidden sm:inline">Chat</span>
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 grid min-w-5 h-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>

            {isTeacher ? (
              <button
                type="button"
                onClick={() => setConfirmEndOpen(true)}
                data-testid="end-class-btn"
                className="inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 sm:px-4 text-xs font-bold text-white shadow-sm shadow-rose-600/30 transition cursor-pointer"
              >
                <PhoneOff className="size-4" />
                <span>Kết thúc lớp học</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleLeaveRoom()}
                disabled={isLeavingRoom}
                data-testid="leave-room-btn"
                className="inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 sm:px-4 text-xs font-bold text-white shadow-sm shadow-rose-600/30 transition cursor-pointer"
              >
                <LogOut className="size-4" />
                <span>Rời phòng</span>
              </button>
            )}
          </div>

          <div className="hidden md:block w-24" aria-hidden="true" />
        </div>
      </footer>

      {/* ── MODAL CHẾ ĐỘ TRÌNH CHIẾU TRÊN ĐIỆN THOẠI (KHI TRÌNH DUYỆT DI ĐỘNG KHÔNG HỖ TRỢ getDisplayMedia) ── */}
      {mobilePresentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chọn chế độ trình chiếu trên thiết bị di động"
            data-testid="mobile-present-modal"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0F1B2E] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MonitorUp className="size-5 text-emerald-400" />
                <h2 className="text-base font-bold text-white">Chế độ trình chiếu</h2>
              </div>
              <button
                type="button"
                onClick={() => setMobilePresentModalOpen(false)}
                aria-label="Đóng chọn trình chiếu"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Chọn nguồn nội dung bạn muốn chia sẻ trực tiếp tới cả lớp học:
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                data-testid="mobile-present-whiteboard-btn"
                onClick={() => void startMobileWhiteboardShare()}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 p-3.5 text-left transition cursor-pointer"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <PenTool className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">Bảng trắng trực tiếp</p>
                  <p className="text-xs text-slate-400">
                    Viết, vẽ minh họa theo thời gian thực cho cả lớp cùng xem
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="mobile-present-slides-btn"
                onClick={() => slideFileInputRef.current?.click()}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 p-3.5 text-left transition cursor-pointer"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-500/15 text-blue-400">
                  <ImagePlus className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">Trình chiếu Slide / Ảnh</p>
                  <p className="text-xs text-slate-400">
                    Chọn 1 hoặc nhiều ảnh bài giảng, bài tập từ thư viện máy
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="mobile-present-rearcam-btn"
                onClick={() => void startMobileRearCameraShare()}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 p-3.5 text-left transition cursor-pointer"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Camera className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">Chiếu tài liệu qua Camera sau</p>
                  <p className="text-xs text-slate-400">
                    Quay trực tiếp vở ghi, giáo trình hoặc bảng phấn rõ nét
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL XÁC NHẬN KẾT THÚC LỚP HỌC (CHỈ GIẢNG VIÊN) ── */}
      {confirmEndOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận kết thúc lớp học trực tuyến"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0F1B2E] p-6 shadow-2xl space-y-4"
          >
            <h2 className="text-base font-bold text-white">
              Kết thúc lớp học trực tuyến?
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Toàn bộ sinh viên đang học sẽ được đóng phòng tự động và hệ thống sẽ chốt thời lượng, danh sách điểm danh vào SQL Server.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmEndOpen(false)}
                disabled={isEndingSession}
                className="border-slate-600 bg-transparent text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmEndSession()}
                disabled={isEndingSession}
                data-testid="confirm-end-class-btn"
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer gap-1.5"
              >
                {isEndingSession && <LoaderCircle className="size-4 animate-spin" />}
                <span>Kết thúc lớp & Lưu điểm danh</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
