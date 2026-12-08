'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Clock3,
  GraduationCap,
  LoaderCircle,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Send,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

type LiveRoomClientProps = {
  initialSession: LiveClassSummary;
  initialMessages: LiveClassChatMessage[];
  currentUser: {
    id: string;
    fullName: string;
    email: string;
    studentCode: string | null;
    role: LiveClassRole;
  };
};

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

/**
 * Thẻ Video có gắn MediaStream an toàn (dùng ref để gán srcObject tránh re-render giật hình).
 */
function MediaVideoElement({
  stream,
  muted = false,
  mirrored = false,
  objectContain = false,
  className = '',
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  objectContain?: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`${objectContain ? 'object-contain' : 'object-cover'} ${
        mirrored ? '-scale-x-100' : ''
      } ${className}`}
    />
  );
}

/**
 * Thẻ người tham gia (Video hoặc Avatar chữ cái khi tắt Camera + Tên + Vai trò + trạng thái Mic).
 */
function ParticipantTile({
  name,
  role,
  studentCode,
  isLocal,
  stream,
  mediaState,
  compact = false,
}: {
  name: string;
  role: LiveClassRole;
  studentCode?: string | null;
  isLocal: boolean;
  stream: MediaStream | null;
  mediaState: LiveParticipantMediaState;
  compact?: boolean;
}) {
  const hasLiveVideoTrack = Boolean(
    stream &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );
  const showVideo = hasLiveVideoTrack && (mediaState.camOn || mediaState.screenSharing);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-300/70 dark:border-slate-700/80 bg-slate-900 text-white shadow-sm flex items-center justify-center min-w-0 ${
        compact ? 'h-28 sm:h-32 w-44 sm:w-52 shrink-0' : 'w-full h-full min-h-[200px] sm:min-h-[240px]'
      }`}
    >
      {/* Luôn mount audio cho remote peer kể cả khi tắt cam */}
      {stream && (
        <MediaVideoElement
          stream={stream}
          muted={isLocal}
          mirrored={isLocal && !mediaState.screenSharing}
          objectContain={mediaState.screenSharing}
          className={`absolute inset-0 size-full ${showVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        />
      )}

      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-2 p-4 text-center select-none">
          <div
            className={`grid place-items-center rounded-full font-bold shadow-md ${
              role === 'teacher'
                ? 'bg-gradient-to-tr from-blue-600 to-indigo-500 text-white ring-2 ring-amber-400/70'
                : 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white ring-2 ring-white/20'
            } ${compact ? 'size-11 text-sm' : 'size-16 sm:size-20 text-xl sm:text-2xl'}`}
          >
            {getInitials(name)}
          </div>
          {!compact && (
            <p className="text-xs text-slate-300 font-medium">Camera đang tắt</p>
          )}
        </div>
      )}

      {/* Badge trên góc trái nếu đang trình chiếu */}
      {mediaState.screenSharing && (
        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-blue-600/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
          <MonitorUp className="size-3" />
          <span>Đang trình chiếu</span>
        </span>
      )}

      {/* Thanh nhãn tên + vai trò + trạng thái mic phía dưới */}
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xl bg-slate-950/75 backdrop-blur-xs px-2.5 py-1.5 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold text-white truncate">
            {name}
            {isLocal ? ' (Bạn)' : ''}
          </span>
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
              role === 'teacher'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-blue-500/30 text-blue-200 border border-blue-400/30'
            }`}
          >
            {role === 'teacher' ? 'Giảng viên' : studentCode || 'Sinh viên'}
          </span>
        </div>

        <span
          className={`grid size-6 shrink-0 place-items-center rounded-full ${
            mediaState.micOn
              ? 'bg-emerald-500/25 text-emerald-300'
              : 'bg-rose-600 text-white'
          }`}
          title={mediaState.micOn ? 'Micro đang bật' : 'Micro đang tắt'}
        >
          {mediaState.micOn ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
        </span>
      </div>
    </div>
  );
}

export function LiveRoomClient({
  initialSession,
  initialMessages,
  currentUser,
}: LiveRoomClientProps) {
  const isTeacher = currentUser.role === 'teacher';
  const sessionId = initialSession.id;

  // Trạng thái phòng & đồng hồ
  const [sessionStatus, setSessionStatus] = useState<'live' | 'ended'>(initialSession.status);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(initialSession.durationSeconds);
  const [participants, setParticipants] = useState<LiveClassParticipantRecord[]>([
    {
      id: 'local-init',
      userId: currentUser.id,
      fullName: currentUser.fullName,
      email: currentUser.email,
      studentCode: currentUser.studentCode,
      role: currentUser.role,
      joinedAt: new Date().toISOString(),
      leftAt: null,
      lastHeartbeatAt: new Date().toISOString(),
      durationSeconds: 0,
      isOnline: true,
      mediaState: { camOn: false, micOn: false, screenSharing: false },
    },
  ]);

  // Trạng thái Media local
  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  // Thông báo Toast & Modal
  const [toastMessage, setToastMessage] = useState<string>('');
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [isEndingClass, setIsEndingClass] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  // Panel bên phải: Chat / Danh sách người tham gia
  const [sidePanel, setSidePanel] = useState<'none' | 'chat' | 'participants'>('chat');
  const [messages, setMessages] = useState<LiveClassChatMessage[]>(initialMessages);
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Refs dùng cho WebRTC & dọn dẹp phần cứng triệt để
  const camStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceMapRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const mediaStateRef = useRef<LiveParticipantMediaState>({
    camOn: false,
    micOn: false,
    screenSharing: false,
  });
  const sidePanelRef = useRef(sidePanel);
  const seenMessageIdsRef = useRef<Set<string>>(new Set(initialMessages.map((m) => m.id)));
  const hasCleanedUpRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const spotlightContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    sidePanelRef.current = sidePanel;
    if (sidePanel === 'chat') {
      setUnreadCount(0);
    }
  }, [sidePanel]);

  useEffect(() => {
    mediaStateRef.current = { camOn, micOn, screenSharing };
  }, [camOn, micOn, screenSharing]);

  // Mặc định đóng panel phụ trên mobile (< 1024px) lúc vừa vào để video chiếm trọn màn hình
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidePanel('none');
    }
  }, []);

  // Đồng hồ đếm thời gian buổi học trực tiếp (HH:MM:SS)
  useEffect(() => {
    if (sessionStatus !== 'live') return;
    const startMs = Date.parse(initialSession.startedAt);
    const updateClock = () => {
      if (!Number.isNaN(startMs)) {
        setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      }
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, [initialSession.startedAt, sessionStatus]);

  // Cuộn khung chat xuống tin mới nhất
  useEffect(() => {
    if (sidePanel === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sidePanel]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(''), 5500);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const sendSignal = useCallback(
    async (
      toUserId: string,
      signalType: 'offer' | 'answer' | 'ice' | 'media-state',
      payload: Record<string, unknown>,
    ) => {
      if (hasCleanedUpRef.current) return;
      try {
        await fetch(`/api/live-classes/${sessionId}/signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toUserId, signalType, payload }),
        });
      } catch {
        // Bỏ qua lỗi mạng tạm thời khi gửi tín hiệu WebRTC
      }
    },
    [sessionId],
  );

  const broadcastMediaState = useCallback(
    (next: LiveParticipantMediaState) => {
      mediaStateRef.current = next;
      setParticipants((prev) =>
        prev.map((p) => (p.userId === currentUser.id ? { ...p, mediaState: next } : p)),
      );
      void sendSignal('*', 'media-state', next);
    },
    [currentUser.id, sendSignal],
  );

  /**
   * Dừng triệt để toàn bộ Camera, Micro, Screen Share và đóng mọi kết nối RTCPeerConnection.
   */
  const stopAllHardwareAndPeers = useCallback(() => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      camStreamRef.current = null;
      setLocalCameraStream(null);
    }

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      screenStreamRef.current = null;
      setLocalScreenStream(null);
    }

    for (const pc of peerMapRef.current.values()) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.close();
      } catch {
        // ignore
      }
    }
    peerMapRef.current.clear();
    pendingIceMapRef.current.clear();
    setRemoteStreams({});
    setCamOn(false);
    setMicOn(false);
    setScreenSharing(false);
  }, []);

  /**
   * Lấy VideoTrack ưu tiên phát đi (nếu đang trình chiếu -> screenTrack, ngược lại -> cameraTrack).
   */
  const getActiveOutgoingVideoTrack = useCallback((): MediaStreamTrack | null => {
    const sTrack = screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
    if (sTrack) return sTrack;
    const cTrack = camStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
    return cTrack ?? null;
  }, []);

  const getActiveOutgoingAudioTrack = useCallback((): MediaStreamTrack | null => {
    const aTrack = camStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live');
    return aTrack ?? null;
  }, []);

  /**
   * Tạo hoặc lấy RTCPeerConnection tới một peer cụ thể trong phòng.
   */
  const getOrCreatePeerConnection = useCallback(
    (peerUserId: string): RTCPeerConnection => {
      const existing = peerMapRef.current.get(peerUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerMapRef.current.set(peerUserId, pc);

      const outgoingVideo = getActiveOutgoingVideoTrack();
      const outgoingAudio = getActiveOutgoingAudioTrack();
      const carrierStream = new MediaStream();
      if (outgoingVideo) carrierStream.addTrack(outgoingVideo);
      if (outgoingAudio) carrierStream.addTrack(outgoingAudio);

      if (outgoingVideo) {
        pc.addTrack(outgoingVideo, carrierStream);
      } else {
        // Quan trọng: thêm recvonly transceiver để máy không có webcam vẫn xem được video/trình chiếu từ GV!
        pc.addTransceiver('video', { direction: 'recvonly' });
      }

      if (outgoingAudio) {
        pc.addTrack(outgoingAudio, carrierStream);
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(peerUserId, 'ice', { candidate: event.candidate.toJSON() });
        }
      };

      pc.ontrack = (event) => {
        const incomingStream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => ({
          ...prev,
          [peerUserId]: incomingStream,
        }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (peerMapRef.current.get(peerUserId) === pc) {
            peerMapRef.current.delete(peerUserId);
          }
        }
      };

      return pc;
    },
    [getActiveOutgoingAudioTrack, getActiveOutgoingVideoTrack, sendSignal],
  );

  /**
   * Gửi lại Offer tới tất cả peers khi vừa thêm/thay track mới (VD bật cam muộn hoặc bật trình chiếu).
   */
  const syncOutgoingTrackToAllPeers = useCallback(
    async (kind: 'video' | 'audio', newTrack: MediaStreamTrack | null) => {
      for (const [peerId, pc] of peerMapRef.current.entries()) {
        try {
          const sender = pc
            .getSenders()
            .find((s) => s.track?.kind === kind) ??
            pc.getTransceivers().find((t) => t.receiver.track?.kind === kind)?.sender;

          if (sender && sender.track) {
            await sender.replaceTrack(newTrack);
          } else if (newTrack) {
            const carrier = new MediaStream([newTrack]);
            const transceiver = pc.getTransceivers().find((t) => t.receiver.track?.kind === kind);
            if (transceiver) {
              transceiver.direction = 'sendrecv';
              await transceiver.sender.replaceTrack(newTrack);
            } else {
              pc.addTrack(newTrack, carrier);
            }
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await sendSignal(peerId, 'offer', { sdp: pc.localDescription?.toJSON() });
          }
        } catch {
          // Không làm gián đoạn các peer khác
        }
      }
    },
    [sendSignal],
  );

  /**
   * Xử lý gói tín hiệu WebRTC đến (Offer / Answer / ICE).
   */
  const handleIncomingSignal = useCallback(
    async (sig: LiveClassSignalItem) => {
      const peerId = sig.fromUserId;
      if (!peerId || peerId === currentUser.id) return;

      try {
        const pc = getOrCreatePeerConnection(peerId);

        if (sig.signalType === 'offer') {
          const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
          if (!sdp) return;
          if (pc.signalingState !== 'stable') {
            await Promise.all([
              pc.setLocalDescription({ type: 'rollback' }).catch(() => {}),
              pc.setRemoteDescription(new RTCSessionDescription(sdp)),
            ]);
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          }

          const queued = pendingIceMapRef.current.get(peerId) || [];
          pendingIceMapRef.current.delete(peerId);
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(peerId, 'answer', { sdp: pc.localDescription?.toJSON() });
        } else if (sig.signalType === 'answer') {
          const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
          if (!sdp || pc.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));

          const queued = pendingIceMapRef.current.get(peerId) || [];
          pendingIceMapRef.current.delete(peerId);
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        } else if (sig.signalType === 'ice') {
          const candidate = sig.payload.candidate as RTCIceCandidateInit | undefined;
          if (!candidate) return;
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          } else {
            const list = pendingIceMapRef.current.get(peerId) || [];
            list.push(candidate);
            pendingIceMapRef.current.set(peerId, list);
          }
        }
      } catch {
        // Bỏ qua lỗi ICE/SDP lạc nhịp tạm thời
      }
    },
    [currentUser.id, getOrCreatePeerConnection, sendSignal],
  );

  /**
   * 1. Khởi tạo thiết bị Camera/Micro (Graceful Fallback) & gọi POST /join khi vào phòng.
   */
  useEffect(() => {
    let active = true;

    async function bootstrapRoom() {
      let initialCam = false;
      let initialMic = false;

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: true,
          });
          if (!active) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          camStreamRef.current = stream;
          setLocalCameraStream(stream);
          initialCam = stream.getVideoTracks().length > 0;
          initialMic = stream.getAudioTracks().length > 0;
          setCamOn(initialCam);
          setMicOn(initialMic);
        } catch {
          // Thử fallback chỉ micro
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            if (!active) {
              audioOnly.getTracks().forEach((t) => t.stop());
              return;
            }
            camStreamRef.current = audioOnly;
            setLocalCameraStream(audioOnly);
            initialMic = audioOnly.getAudioTracks().length > 0;
            setMicOn(initialMic);
            showToast('Không phát hiện Camera. Bạn đã vào phòng với Micro & chế độ xem trực tiếp.');
          } catch {
            showToast(
              'Thiết bị không có Camera/Micro hoặc chưa cấp quyền. Bạn vẫn có thể xem video, trình chiếu và nhắn tin bình thường.',
            );
          }
        }
      }

      if (!active) return;

      mediaStateRef.current = {
        camOn: initialCam,
        micOn: initialMic,
        screenSharing: false,
      };

      try {
        const res = await fetch(`/api/live-classes/${sessionId}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(mediaStateRef.current),
        });
        const data = (await res.json().catch(() => ({}))) as {
          status?: string;
          participants?: LiveClassParticipantRecord[];
        };
        if (!active) return;
        if (res.status === 410 || data.status === 'ended') {
          setSessionStatus('ended');
          stopAllHardwareAndPeers();
          return;
        }
        if (Array.isArray(data.participants)) {
          setParticipants(data.participants);
        }
      } catch {
        // Sẽ tự đồng bộ ở nhịp polling kế tiếp
      }
    }

    void bootstrapRoom();

    const handleBeforeUnload = () => {
      if (hasCleanedUpRef.current) return;
      hasCleanedUpRef.current = true;
      stopAllHardwareAndPeers();
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon(`/api/live-classes/${sessionId}/leave`, '{}');
      }
    };

    window.addEventListener('pagehide', handleBeforeUnload);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      active = false;
      window.removeEventListener('pagehide', handleBeforeUnload);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (!hasCleanedUpRef.current) {
        hasCleanedUpRef.current = true;
        stopAllHardwareAndPeers();
        void fetch(`/api/live-classes/${sessionId}/leave`, {
          method: 'POST',
          keepalive: true,
        }).catch(() => {});
      }
    };
  }, [sessionId, showToast, stopAllHardwareAndPeers]);

  /**
   * 2. Vòng lặp đồng bộ Signaling WebRTC, Heartbeat, Trạng thái kết thúc phòng (~1.5s)
   */
  useEffect(() => {
    if (sessionStatus !== 'live') return;
    let active = true;

    async function pollSignals() {
      try {
        const res = await fetch(`/api/live-classes/${sessionId}/signal`, { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          status?: 'live' | 'ended';
          participants?: LiveClassParticipantRecord[];
          signals?: LiveClassSignalItem[];
        };

        if (!active) return;

        // Đồng bộ tự động ngắt ngay lập tức khi Giảng viên kết thúc buổi học!
        if (data.status === 'ended') {
          setSessionStatus('ended');
          hasCleanedUpRef.current = true;
          stopAllHardwareAndPeers();
          if (!isTeacher) {
            window.setTimeout(() => {
              window.location.assign('/student/live-classes?ended=1');
            }, 1800);
          }
          return;
        }

        if (Array.isArray(data.participants)) {
          const merged = data.participants.map((p) =>
            p.userId === currentUser.id ? { ...p, mediaState: mediaStateRef.current } : p,
          );
          setParticipants(merged);

          const onlinePeerIds = new Set(
            merged.map((p) => p.userId).filter((uid) => uid !== currentUser.id),
          );

          // Đóng kết nối của các peer đã rời phòng
          for (const [peerId, pc] of peerMapRef.current.entries()) {
            if (!onlinePeerIds.has(peerId)) {
              try {
                pc.close();
              } catch {
                // ignore
              }
              peerMapRef.current.delete(peerId);
              setRemoteStreams((prev) => {
                if (!(peerId in prev)) return prev;
                const copy = { ...prev };
                delete copy[peerId];
                return copy;
              });
            }
          }

          // Thiết lập kết nối WebRTC tới các peer online mới (ID nhỏ hơn chủ động gửi Offer để chống glare)
          for (const peerId of onlinePeerIds) {
            if (!peerMapRef.current.has(peerId)) {
              const pc = getOrCreatePeerConnection(peerId);
              if (currentUser.id < peerId) {
                try {
                  const offer = await pc.createOffer();
                  await pc.setLocalDescription(offer);
                  await sendSignal(peerId, 'offer', { sdp: pc.localDescription?.toJSON() });
                } catch {
                  // Sẽ thử lại khi nhận tín hiệu hoặc ở nhịp sau
                }
              }
            }
          }
        }

        if (Array.isArray(data.signals) && data.signals.length > 0) {
          for (const sig of data.signals) {
            await handleIncomingSignal(sig);
          }
        }
      } catch {
        // Bỏ qua lỗi mạng thoáng qua
      }
    }

    const timer = window.setInterval(() => {
      void pollSignals();
    }, 1500);
    void pollSignals();

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [
    currentUser.id,
    getOrCreatePeerConnection,
    handleIncomingSignal,
    isTeacher,
    sendSignal,
    sessionId,
    sessionStatus,
    stopAllHardwareAndPeers,
  ]);

  /**
   * 3. Vòng lặp đồng bộ Chat lớp học thời gian thực (~2s)
   */
  useEffect(() => {
    if (sessionStatus !== 'live') return;
    let active = true;

    async function pollMessages() {
      try {
        const res = await fetch(`/api/live-classes/${sessionId}/messages`, { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          messages?: LiveClassChatMessage[];
        };
        if (!active || !Array.isArray(data.messages)) return;

        let newlyArrivedFromOthers = 0;
        for (const m of data.messages) {
          if (!seenMessageIdsRef.current.has(m.id)) {
            seenMessageIdsRef.current.add(m.id);
            if (m.senderId !== currentUser.id) {
              newlyArrivedFromOthers += 1;
            }
          }
        }

        if (newlyArrivedFromOthers > 0 && sidePanelRef.current !== 'chat') {
          setUnreadCount((c) => c + newlyArrivedFromOthers);
        }

        setMessages(data.messages);
      } catch {
        // ignore
      }
    }

    const timer = window.setInterval(() => {
      void pollMessages();
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentUser.id, sessionId, sessionStatus]);

  /**
   * Điều khiển Micro (Bật/Tắt + xin lại quyền nếu ban đầu chưa có)
   */
  async function handleToggleMic() {
    const existingAudio = camStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live');
    if (existingAudio) {
      const nextMic = !micOn;
      existingAudio.enabled = nextMic;
      setMicOn(nextMic);
      broadcastMediaState({ camOn, micOn: nextMic, screenSharing });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Trình duyệt không hỗ trợ truy cập Micro.');
      return;
    }

    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const audioTrack = audioStream.getAudioTracks()[0];
      if (!audioTrack) return;

      if (camStreamRef.current) {
        camStreamRef.current.addTrack(audioTrack);
      } else {
        camStreamRef.current = audioStream;
      }
      setLocalCameraStream(new MediaStream(camStreamRef.current.getTracks()));
      setMicOn(true);
      await syncOutgoingTrackToAllPeers('audio', audioTrack);
      broadcastMediaState({ camOn, micOn: true, screenSharing });
    } catch {
      showToast('Không thể bật Micro (thiết bị chưa gắn micro hoặc bị từ chối quyền).');
    }
  }

  /**
   * Điều khiển Camera (Bật/Tắt + xin lại quyền nếu ban đầu chưa có)
   */
  async function handleToggleCamera() {
    const existingVideo = camStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live');
    if (existingVideo) {
      const nextCam = !camOn;
      existingVideo.enabled = nextCam;
      setCamOn(nextCam);
      broadcastMediaState({ camOn: nextCam, micOn, screenSharing });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Trình duyệt không hỗ trợ truy cập Camera.');
      return;
    }

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const videoTrack = videoStream.getVideoTracks()[0];
      if (!videoTrack) return;

      if (camStreamRef.current) {
        camStreamRef.current.addTrack(videoTrack);
      } else {
        camStreamRef.current = videoStream;
      }
      setLocalCameraStream(new MediaStream(camStreamRef.current.getTracks()));
      setCamOn(true);
      if (!screenSharing) {
        await syncOutgoingTrackToAllPeers('video', videoTrack);
      }
      broadcastMediaState({ camOn: true, micOn, screenSharing });
    } catch {
      showToast('Không thể bật Camera (thiết bị không có webcam hoặc chưa được cấp quyền).');
    }
  }

  /**
   * Dừng trình chiếu màn hình & trả lại track camera
   */
  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      screenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    setScreenSharing(false);

    const camTrack = camStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
    await syncOutgoingTrackToAllPeers('video', camTrack);
    broadcastMediaState({
      camOn: mediaStateRef.current.camOn,
      micOn: mediaStateRef.current.micOn,
      screenSharing: false,
    });
  }, [broadcastMediaState, syncOutgoingTrackToAllPeers]);

  /**
   * Bật / Tắt trình chiếu màn hình (Screen Share Spotlight)
   */
  async function handleToggleScreenShare() {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast('Trình duyệt hiện tại không hỗ trợ tính năng trình chiếu màn hình.');
      return;
    }

    try {
      let displayStream: MediaStream;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      } catch {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      }

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenTrack.onended = () => {
        void stopScreenShare();
      };

      screenStreamRef.current = displayStream;
      setLocalScreenStream(displayStream);
      setScreenSharing(true);

      await syncOutgoingTrackToAllPeers('video', screenTrack);
      broadcastMediaState({ camOn, micOn, screenSharing: true });
    } catch {
      showToast('Bạn đã hủy hoặc trình duyệt từ chối quyền trình chiếu màn hình.');
    }
  }

  /**
   * Gửi tin nhắn Chat trong phòng học
   */
  async function handleSendChat(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || isSendingChat || sessionStatus !== 'live') return;

    setIsSendingChat(true);
    setChatInput('');
    try {
      const res = await fetch(`/api/live-classes/${sessionId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: LiveClassChatMessage;
        error?: string;
      };
      if (!res.ok || !data.message) {
        showToast(data.error || 'Không thể gửi tin nhắn.');
        setChatInput(trimmed);
        return;
      }
      seenMessageIdsRef.current.add(data.message.id);
      setMessages((prev) =>
        prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!],
      );
    } catch {
      showToast('Lỗi kết nối khi gửi tin nhắn.');
      setChatInput(trimmed);
    } finally {
      setIsSendingChat(false);
    }
  }

  /**
   * Rời phòng (Sinh viên hoặc Giảng viên rời tạm)
   */
  async function handleLeaveRoom() {
    if (isLeaving) return;
    setIsLeaving(true);
    hasCleanedUpRef.current = true;
    stopAllHardwareAndPeers();
    try {
      await fetch(`/api/live-classes/${sessionId}/leave`, { method: 'POST' });
    } catch {
      // ignore
    }
    window.location.assign(isTeacher ? '/teacher/live-classes' : '/student/live-classes');
  }

  /**
   * Giảng viên Kết thúc lớp học cho tất cả mọi người & chốt lịch sử điểm danh
   */
  async function handleConfirmEndClass() {
    if (isEndingClass) return;
    setIsEndingClass(true);
    setShowEndConfirm(false);
    hasCleanedUpRef.current = true;
    stopAllHardwareAndPeers();

    try {
      const res = await fetch(`/api/live-classes/${sessionId}/end`, { method: 'POST' });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(data.error || 'Không thể kết thúc lớp học.');
        setIsEndingClass(false);
        return;
      }
      setSessionStatus('ended');
      window.location.assign('/teacher/live-classes?tab=history');
    } catch {
      showToast('Lỗi kết nối khi kết thúc lớp học.');
      setIsEndingClass(false);
    }
  }

  function handleFullscreenSpotlight() {
    const el = spotlightContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  }

  // Xác định ai đang trình chiếu màn hình (nếu có -> kích hoạt chế độ Screen Share Spotlight)
  const screenSharingParticipant = useMemo(() => {
    if (screenSharing && localScreenStream) {
      return {
        userId: currentUser.id,
        fullName: `${currentUser.fullName} (Bạn)`,
        stream: localScreenStream,
        isLocal: true,
      };
    }
    const remotePresenter = participants.find(
      (p) => p.userId !== currentUser.id && p.mediaState?.screenSharing && remoteStreams[p.userId],
    );
    if (remotePresenter) {
      return {
        userId: remotePresenter.userId,
        fullName: remotePresenter.fullName,
        stream: remoteStreams[remotePresenter.userId],
        isLocal: false,
      };
    }
    return null;
  }, [currentUser.fullName, currentUser.id, localScreenStream, participants, remoteStreams, screenSharing]);

  // Đảm bảo luôn có ít nhất ô của chính mình trong lưới video
  const displayParticipants = useMemo(() => {
    const hasSelf = participants.some((p) => p.userId === currentUser.id);
    if (hasSelf) return participants;
    return [
      {
        id: 'self-fallback',
        userId: currentUser.id,
        fullName: currentUser.fullName,
        email: currentUser.email,
        studentCode: currentUser.studentCode,
        role: currentUser.role,
        joinedAt: initialSession.startedAt,
        leftAt: null,
        lastHeartbeatAt: new Date().toISOString(),
        durationSeconds: 0,
        isOnline: true,
        mediaState: { camOn, micOn, screenSharing },
      },
      ...participants,
    ];
  }, [
    camOn,
    currentUser.email,
    currentUser.fullName,
    currentUser.id,
    currentUser.role,
    currentUser.studentCode,
    initialSession.startedAt,
    micOn,
    participants,
    screenSharing,
  ]);

  const gridColsClass = useMemo(() => {
    const count = displayParticipants.length;
    if (count <= 1) return 'grid-cols-1 max-w-4xl mx-auto';
    if (count === 2) return 'grid-cols-1 md:grid-cols-2';
    if (count <= 4) return 'grid-cols-1 sm:grid-cols-2';
    return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3';
  }, [displayParticipants.length]);

  return (
    <div className="flex h-dvh w-full max-w-full flex-col overflow-hidden bg-slate-100 dark:bg-[#060B14] text-slate-900 dark:text-white">
      {/* ── 1. TOP HEADER BAR ── */}
      <header className="flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1628] px-3 sm:px-5 py-2.5 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <Badge className="gap-1.5 bg-rose-600 text-white border-0 font-bold text-[11px] px-2.5 py-0.5 shrink-0">
            <span className="size-2 rounded-full bg-white animate-ping" />
            <span>LIVE</span>
          </Badge>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {initialSession.title}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
              {initialSession.className || 'Lớp học trực tuyến mở chung'} · Mã phòng:{' '}
              <span className="font-mono font-semibold">{initialSession.roomCode}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C2D] px-2.5 py-1 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums"
            title="Thời lượng buổi học"
          >
            <Clock3 className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span suppressHydrationWarning>{formatClockTimer(elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => setSidePanel((cur) => (cur === 'participants' ? 'none' : 'participants'))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C2D] px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Xem danh sách người đang trong phòng"
          >
            <Users className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{displayParticipants.length}</span>
          </button>

          <ThemeToggle />
        </div>
      </header>

      {/* Toast thông báo nhẹ nhàng khi thiếu webcam/mic hoặc hủy share */}
      {toastMessage && (
        <div className="mx-3 sm:mx-5 mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/70 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 shrink-0 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="break-words">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer shrink-0"
            aria-label="Đóng thông báo"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* ── 2. MAIN WORKSPACE (VIDEO STAGE + SIDE PANEL) ── */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Khu vực Video & Trình chiếu */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col p-3 sm:p-4 overflow-y-auto">
          {screenSharingParticipant ? (
            /* CHẾ ĐỘ SPOTLIGHT TRÌNH CHIẾU MÀN HÌNH */
            <div className="flex flex-1 min-h-0 flex-col gap-3">
              <div
                ref={spotlightContainerRef}
                className="relative flex-1 min-h-[260px] rounded-2xl border border-blue-500/40 bg-slate-950 overflow-hidden shadow-lg flex items-center justify-center"
              >
                <MediaVideoElement
                  stream={screenSharingParticipant.stream}
                  muted={screenSharingParticipant.isLocal}
                  objectContain
                  className="size-full"
                />
                <div className="absolute top-3 left-3 flex items-center gap-2 rounded-xl bg-slate-950/80 backdrop-blur px-3 py-1.5 text-xs font-semibold text-white">
                  <MonitorUp className="size-3.5 text-blue-400" />
                  <span>{screenSharingParticipant.fullName} đang trình chiếu màn hình</span>
                </div>
                <button
                  type="button"
                  onClick={handleFullscreenSpotlight}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-900 backdrop-blur px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                  title="Phóng to toàn màn hình"
                >
                  <Maximize2 className="size-3.5" />
                  <span className="hidden sm:inline">Toàn màn hình</span>
                </button>
              </div>

              {/* Dải camera thu gọn */}
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1 shrink-0 no-scrollbar">
                {displayParticipants.map((p) => {
                  const isLocal = p.userId === currentUser.id;
                  const stream = isLocal ? localCameraStream : remoteStreams[p.userId] ?? null;
                  const mState = isLocal
                    ? { camOn, micOn, screenSharing }
                    : p.mediaState ?? { camOn: false, micOn: false, screenSharing: false };
                  return (
                    <ParticipantTile
                      key={p.userId}
                      name={p.fullName}
                      role={p.role}
                      studentCode={p.studentCode}
                      isLocal={isLocal}
                      stream={stream}
                      mediaState={mState}
                      compact
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            /* LƯỚI VIDEO TỰ CO GIÃN (RESPONSIVE VIDEO GRID) */
            <div className={`grid flex-1 min-h-0 w-full gap-3 auto-rows-fr ${gridColsClass}`}>
              {displayParticipants.map((p) => {
                const isLocal = p.userId === currentUser.id;
                const stream = isLocal ? localCameraStream : remoteStreams[p.userId] ?? null;
                const mState = isLocal
                  ? { camOn, micOn, screenSharing }
                  : p.mediaState ?? { camOn: false, micOn: false, screenSharing: false };
                return (
                  <ParticipantTile
                    key={p.userId}
                    name={p.fullName}
                    role={p.role}
                    studentCode={p.studentCode}
                    isLocal={isLocal}
                    stream={stream}
                    mediaState={mState}
                  />
                );
              })}
            </div>
          )}
        </main>

        {/* ── SIDE PANEL (CHAT LỚP / DANH SÁCH NGƯỜI TRONG PHÒNG) ── */}
        {sidePanel !== 'none' && (
          <>
            {/* Backdrop cho Mobile Drawer */}
            <button
              type="button"
              aria-label="Đóng bảng phụ"
              onClick={() => setSidePanel('none')}
              className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
            />
            <aside className="fixed inset-y-0 right-0 z-40 flex w-[calc(100vw-2rem)] max-w-sm flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1628] shadow-2xl lg:static lg:z-auto lg:w-80 xl:w-96 lg:shadow-none shrink-0">
              {/* Header chuyển giữa Chat & Thành viên */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-3 py-2.5 shrink-0">
                <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-[#111C2D] p-1">
                  <button
                    type="button"
                    onClick={() => setSidePanel('chat')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      sidePanel === 'chat'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <MessageSquare className="size-3.5" />
                    <span>Trò chuyện</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidePanel('participants')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      sidePanel === 'participants'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Users className="size-3.5" />
                    <span>Thành viên ({displayParticipants.length})</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSidePanel('none')}
                  aria-label="Đóng bảng phụ"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>

              {sidePanel === 'chat' ? (
                /* KHUNG CHAT THỜI GIAN THỰC */
                <div className="flex flex-1 min-h-0 flex-col">
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                    {messages.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center text-center px-4 py-8 text-slate-500 dark:text-slate-400">
                        <MessageSquare className="size-8 opacity-40" />
                        <p className="mt-2 text-xs font-semibold">Chưa có tin nhắn nào</p>
                        <p className="mt-1 text-[11px]">
                          Hãy gửi lời chào hoặc đặt câu hỏi trao đổi cùng cả lớp!
                        </p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.senderId === currentUser.id;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div className="flex items-center gap-1.5 mb-1 px-1">
                              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                {isMine ? 'Bạn' : msg.senderName}
                              </span>
                              {msg.senderRole === 'teacher' && (
                                <span className="rounded bg-amber-400/90 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
                                  Giảng viên
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400">
                                {formatTimeOnlyVi(msg.createdAt)}
                              </span>
                            </div>
                            <div
                              className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm leading-relaxed break-words whitespace-pre-wrap ${
                                isMine
                                  ? 'rounded-tr-xs bg-blue-600 text-white'
                                  : 'rounded-tl-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C2D] text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {msg.content}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Form nhập tin nhắn */}
                  <form
                    onSubmit={handleSendChat}
                    className="border-t border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2 shrink-0 bg-slate-50/70 dark:bg-[#09111E]"
                  >
                    <input
                      id="live-chat-input"
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendChat();
                        }
                      }}
                      disabled={sessionStatus !== 'live' || isSendingChat}
                      maxLength={2000}
                      placeholder="Nhập tin nhắn gửi cả lớp..."
                      className="flex-1 min-w-0 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C2D] px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      disabled={!chatInput.trim() || isSendingChat || sessionStatus !== 'live'}
                      aria-label="Gửi tin nhắn"
                      className="size-10 shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    >
                      {isSendingChat ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <Send className="size-4" />
                      )}
                    </Button>
                  </form>
                </div>
              ) : (
                /* DANH SÁCH NGƯỜI ĐANG CÓ MẶT TRONG PHÒNG */
                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                  {displayParticipants.map((p) => {
                    const isLocal = p.userId === currentUser.id;
                    const mState = isLocal
                      ? { camOn, micOn, screenSharing }
                      : p.mediaState ?? { camOn: false, micOn: false, screenSharing: false };
                    return (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#111C2D] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${
                              p.role === 'teacher' ? 'bg-blue-600' : 'bg-emerald-600'
                            }`}
                          >
                            {getInitials(p.fullName)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {p.fullName}
                              {isLocal ? ' (Bạn)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                              {p.role === 'teacher' ? (
                                <>
                                  <GraduationCap className="size-3 text-amber-500 shrink-0" />
                                  <span>Giảng viên chủ phòng</span>
                                </>
                              ) : (
                                <span>{p.studentCode ? `MSSV: ${p.studentCode}` : p.email}</span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {mState.screenSharing && (
                            <span
                              className="grid size-6 place-items-center rounded-md bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400"
                              title="Đang trình chiếu"
                            >
                              <MonitorUp className="size-3.5" />
                            </span>
                          )}
                          <span
                            className={`grid size-6 place-items-center rounded-md ${
                              mState.micOn
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400'
                                : 'bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {mState.micOn ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
                          </span>
                          <span
                            className={`grid size-6 place-items-center rounded-md ${
                              mState.camOn
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {mState.camOn ? <Video className="size-3.5" /> : <VideoOff className="size-3.5" />}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          </>
        )}
      </div>

      {/* ── 3. ZOOM-STYLE CONTROL DOCK ── */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1628] px-2.5 sm:px-6 py-2.5 shrink-0 z-20">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-2 sm:gap-3">
          {/* Mic */}
          <button
            type="button"
            onClick={() => void handleToggleMic()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
              micOn
                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
            }`}
            title={micOn ? 'Tắt Micro' : 'Bật Micro'}
          >
            {micOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}
            <span className="hidden sm:inline">{micOn ? 'Tắt mic' : 'Bật mic'}</span>
          </button>

          {/* Camera */}
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
              camOn
                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
            }`}
            title={camOn ? 'Tắt Camera' : 'Bật Camera'}
          >
            {camOn ? <Video className="size-4" /> : <VideoOff className="size-4" />}
            <span className="hidden sm:inline">{camOn ? 'Tắt cam' : 'Bật cam'}</span>
          </button>

          {/* Screen Share */}
          <button
            type="button"
            onClick={() => void handleToggleScreenShare()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
              screenSharing
                ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-600/30'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
            }`}
            title={screenSharing ? 'Dừng trình chiếu màn hình' : 'Trình chiếu màn hình'}
          >
            {screenSharing ? <MonitorOff className="size-4" /> : <MonitorUp className="size-4" />}
            <span className="hidden sm:inline">
              {screenSharing ? 'Dừng trình chiếu' : 'Trình chiếu'}
            </span>
          </button>

          {/* Chat */}
          <button
            type="button"
            onClick={() => setSidePanel((cur) => (cur === 'chat' ? 'none' : 'chat'))}
            className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
              sidePanel === 'chat'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
            }`}
            title="Mở / đóng khung trò chuyện"
          >
            <MessageSquare className="size-4" />
            <span className="hidden sm:inline">Chat</span>
            {unreadCount > 0 && sidePanel !== 'chat' && (
              <span className="absolute -top-1 -right-1 grid min-w-5 h-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-sm">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* Participants */}
          <button
            type="button"
            onClick={() => setSidePanel((cur) => (cur === 'participants' ? 'none' : 'participants'))}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
              sidePanel === 'participants'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
            }`}
            title="Danh sách người tham gia"
          >
            <Users className="size-4" />
            <span className="hidden sm:inline">Người tham gia</span>
            <span className="rounded-md bg-black/10 dark:bg-white/15 px-1.5 py-0.2 text-[11px]">
              {displayParticipants.length}
            </span>
          </button>

          <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block mx-0.5" />

          {/* Rời phòng / Kết thúc lớp */}
          {isTeacher ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isLeaving}
                onClick={() => void handleLeaveRoom()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap"
                title="Rời tạm thời (lớp vẫn đang mở)"
              >
                <LogOut className="size-4" />
                <span className="hidden md:inline">Rời tạm</span>
              </button>
              <button
                type="button"
                disabled={isEndingClass}
                onClick={() => setShowEndConfirm(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 sm:px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-rose-600/30 transition cursor-pointer whitespace-nowrap"
              >
                {isEndingClass ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <PhoneOff className="size-4" />
                )}
                <span>Kết thúc lớp học</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isLeaving}
              onClick={() => void handleLeaveRoom()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-rose-600/30 transition cursor-pointer whitespace-nowrap"
            >
              {isLeaving ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <PhoneOff className="size-4" />
              )}
              <span>Rời lớp</span>
            </button>
          )}
        </div>
      </footer>

      {/* ── MODAL XÁC NHẬN KẾT THÚC LỚP HỌC (CHỈ GIẢNG VIÊN) ── */}
      {showEndConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 shadow-2xl space-y-4 text-slate-900 dark:text-white"
          >
            <h3 className="text-base font-bold">Kết thúc lớp học trực tuyến?</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Kết thúc lớp học trực tuyến cho tất cả mọi người và lưu lịch sử điểm danh?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowEndConfirm(false)}
                className="cursor-pointer"
              >
                Tiếp tục dạy
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmEndClass()}
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Kết thúc & Lưu điểm danh
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── OVERLAY THÔNG BÁO KHI GIẢNG VIÊN VỪA KẾT THÚC BUỔI HỌC (PHÍA SINH VIÊN) ── */}
      {sessionStatus === 'ended' && !isTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 text-center shadow-2xl space-y-4"
          >
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <VideoOff className="size-6" />
            </span>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Giảng viên đã kết thúc buổi học trực tuyến
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Camera và micro của bạn đã được tắt tự động. Hệ thống đang chuyển về trang Lớp học trực tuyến...
            </p>
            <Button
              type="button"
              onClick={() => window.location.assign('/student/live-classes?ended=1')}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
            >
              Quay về Lớp học trực tuyến ngay
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
