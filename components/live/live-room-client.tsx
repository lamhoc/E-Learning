'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  Clock3,
  Copy,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Settings2,
  ShieldAlert,
  SquareSplitHorizontal,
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
import { RemoteAudioPlayer, VideoTile } from './media-player';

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

type PeerEntry = {
  pc: RTCPeerConnection;
  ctrlChannel: RTCDataChannel | null;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  remoteInstanceId?: string;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  iceRestartCount: number;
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

function buildRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
  ];

  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl) {
    const urls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const turnServer: RTCIceServer = { urls };
      const turnUser = process.env.NEXT_PUBLIC_TURN_USERNAME?.trim();
      const turnCred = process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim();
      if (turnUser) turnServer.username = turnUser;
      if (turnCred) turnServer.credential = turnCred;
      iceServers.push(turnServer);
    }
  }

  return {
    iceServers,
    iceCandidatePoolSize: 4,
  };
}

const RTC_CONFIG: RTCConfiguration = buildRtcConfiguration();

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
  };
}

function buildVideoConstraints(deviceId?: string): MediaTrackConstraints {
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
    width: { ideal: 640, max: 1280 },
    height: { ideal: 480, max: 720 },
    frameRate: { ideal: 24, max: 30 },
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
  const [localDisplayStream, setLocalDisplayStream] = useState<MediaStream | null>(null);
  const [localVideoTrackId, setLocalVideoTrackId] = useState<string | null>(null);
  const [localAudioTrackId, setLocalAudioTrackId] = useState<string | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [secureContextWarning, setSecureContextWarning] = useState<string | null>(null);
  const [isTogglingCam, setIsTogglingCam] = useState(false);
  const [isTogglingMic, setIsTogglingMic] = useState(false);
  const [isTogglingScreen, setIsTogglingScreen] = useState(false);

  // ── Device Selector State ──
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [videoDevices, setVideoDevices] = useState<DeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<DeviceOption[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string>('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>('');

  // ── Remote WebRTC Media & Connection State ──
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerConnStates, setPeerConnStates] = useState<
    Record<string, RTCIceConnectionState>
  >({});
  const [remoteMediaOverrides, setRemoteMediaOverrides] = useState<
    Record<string, RemoteMediaOverride>
  >({});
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

  // ── Core Mutable Refs (WebRTC, Streams, Concurrency Locks, StrictMode safety) ──
  const clientInstanceIdRef = useRef<string>(createClientInstanceId());
  const localMediaSeqRef = useRef<number>(0);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenAudioMixCtxRef = useRef<AudioContext | null>(null);
  const mixedAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const camOnRef = useRef(false);
  const micOnRef = useRef(false);
  const screenSharingRef = useRef(false);
  const selectedVideoDeviceIdRef = useRef('');
  const selectedAudioDeviceIdRef = useRef('');

  const peerMapRef = useRef<Map<string, PeerEntry>>(new Map());
  const remoteStreamMapRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceMapRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const outgoingIceBatchRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const outgoingIceTimerRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const remoteMediaRegistryRef = useRef<Map<string, HTMLMediaElement>>(new Map());

  const isPollingSignalsRef = useRef(false);
  const isPollingMessagesRef = useRef(false);
  const hasCleanedUpRef = useRef(false);
  const hasExplicitlyExitedRef = useRef(false);
  const pendingUnmountLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidePanelRef = useRef(sidePanel);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const knownMessageIdsRef = useRef<Set<string>>(new Set(initialMessages.map((m) => m.id)));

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

  // ── Auto-dismiss toast notice after 6s ──
  useEffect(() => {
    if (!mediaNotice) return;
    const t = setTimeout(() => setMediaNotice(null), 6500);
    return () => clearTimeout(t);
  }, [mediaNotice]);

  // ── Live Session Clock (ticks every 1s) ──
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

  // ── Media Element Registry (for synchronous user-gesture audio unlock) ──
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
    setAudioAutoplayBlocked(false);
    remoteMediaRegistryRef.current.forEach((el) => {
      el.muted = false;
      el.volume = 1.0;
      void el.play().catch(() => {});
    });
    setPlaybackNonce((n) => n + 1);
  }, []);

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
      // Ignore device enumeration errors in restricted environments
    }
  }, []);

  // ── Signal Sending Helpers ──
  const sendSignal = useCallback(
    async (
      signalType: 'offer' | 'answer' | 'ice' | 'media-state',
      toUserId: string,
      payload: Record<string, unknown>,
    ) => {
      if (hasCleanedUpRef.current) return;
      if (signalType !== 'media-state' && toUserId.toLowerCase() === normalizedMyId) return;

      try {
        await fetch(`/api/live-classes/${initialSession.id}/signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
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

      // 1. Truyền tức thì qua kênh P2P RTCDataChannel tới mọi peer đang mở (< 50ms)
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

      // 2. Lưu bền vững trên SQL Server ở nền (KHÔNG chặn nút Cam/Mic)
      void sendSignal('media-state', '*', payload);
    },
    [sendSignal],
  );

  // ── Remote Stream Publishing (NEVER overwrites audio with video or vice versa!) ──
  const publishRemoteStream = useCallback((peerUserId: string) => {
    const persistent = remoteStreamMapRef.current.get(peerUserId);
    if (!persistent) {
      setRemoteStreams((prev) => {
        if (!(peerUserId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerUserId];
        return copy;
      });
      return;
    }

    const liveTracks = persistent.getTracks().filter((t) => t.readyState === 'live');
    setRemoteStreams((prev) => ({
      ...prev,
      [peerUserId]: new MediaStream(liveTracks),
    }));
  }, []);

  // ── Clean Peer Teardown ──
  const closePeer = useCallback((peerUserId: string) => {
    const entry = peerMapRef.current.get(peerUserId);
    if (entry) {
      if (entry.disconnectTimer) {
        clearTimeout(entry.disconnectTimer);
        entry.disconnectTimer = null;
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
    pendingIceMapRef.current.delete(peerUserId);
    outgoingIceBatchRef.current.delete(peerUserId);
    const iceTimer = outgoingIceTimerRef.current.get(peerUserId);
    if (iceTimer) {
      clearTimeout(iceTimer);
      outgoingIceTimerRef.current.delete(peerUserId);
    }

    setRemoteStreams((prev) => {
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

    setPeerConnStates((prev) => {
      if (!(peerUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });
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
            // Ignore if transceiver is already stopped
          }
        }

        if (transceiver.sender.track !== track) {
          try {
            await transceiver.sender.replaceTrack(track);
          } catch {
            // Ignore replaceTrack error if peer closed concurrently
          }
        }
      };

      await syncKind('audio', activeAudio);
      await syncKind('video', activeVideo);
    },
    [getActiveLocalAudioTrack, getActiveLocalVideoTrack],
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

  // ── Forward declarations via ref for mutual recursion (ICE restart / offer creation) ──
  const sendOfferToPeerRef = useRef<
    (peerUserId: string, options?: { iceRestart?: boolean; remoteInstanceId?: string }) => Promise<void>
  >(async () => {});

  // ── Create / Retrieve RTCPeerConnection Entry ──
  const createPeerEntry = useCallback(
    (peerUserId: string, remoteInstanceId?: string): PeerEntry => {
      const existing = peerMapRef.current.get(peerUserId);
      if (existing) {
        if (remoteInstanceId && !existing.remoteInstanceId) {
          existing.remoteInstanceId = remoteInstanceId;
        }
        return existing;
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const polite = normalizedMyId > peerUserId.toLowerCase();

      // Kênh P2P DataChannel thỏa thuận sẵn (id: 0) để đồng bộ trạng thái Cam/Mic/Trình chiếu tức thì (< 50ms)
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

      const entry: PeerEntry = {
        pc,
        ctrlChannel,
        polite,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        remoteInstanceId,
        disconnectTimer: null,
        iceRestartCount: 0,
      };

      peerMapRef.current.set(peerUserId, entry);
      setPeerConnStates((prev) => ({ ...prev, [peerUserId]: pc.iceConnectionState }));

      // 1. Gom nhóm Trickle ICE candidates (batch 140ms) để giảm ~90% HTTP POST song song tới server
      const flushOutgoingIceBatch = () => {
        const timer = outgoingIceTimerRef.current.get(peerUserId);
        if (timer) {
          clearTimeout(timer);
          outgoingIceTimerRef.current.delete(peerUserId);
        }
        const batch = outgoingIceBatchRef.current.get(peerUserId);
        if (!batch || batch.length === 0 || hasCleanedUpRef.current) return;
        outgoingIceBatchRef.current.delete(peerUserId);
        void sendSignal('ice', peerUserId, { candidates: batch });
      };

      pc.onicecandidate = (event) => {
        if (hasCleanedUpRef.current) return;
        if (event.candidate) {
          const batch = outgoingIceBatchRef.current.get(peerUserId) ?? [];
          batch.push(event.candidate.toJSON());
          outgoingIceBatchRef.current.set(peerUserId, batch);
          if (!outgoingIceTimerRef.current.has(peerUserId)) {
            const t = setTimeout(flushOutgoingIceBatch, 140);
            outgoingIceTimerRef.current.set(peerUserId, t);
          }
        } else {
          // Gathering complete -> flush ngay gói còn lại
          flushOutgoingIceBatch();
        }
      };

      // 2. Receive remote Audio & Video tracks WITHOUT ever overwriting existing tracks
      pc.ontrack = (event) => {
        const track = event.track;
        let persistent = remoteStreamMapRef.current.get(peerUserId);
        if (!persistent) {
          persistent = new MediaStream();
          remoteStreamMapRef.current.set(peerUserId, persistent);
        }

        // Remove stale tracks of the same kind with a different ID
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

      // 3. Monitor ICE Connection State + Automatic ICE Restart Recovery
      pc.oniceconnectionstatechange = () => {
        const currentEntry = peerMapRef.current.get(peerUserId);
        if (!currentEntry || currentEntry.pc !== pc) return;

        const state = pc.iceConnectionState;
        setPeerConnStates((prev) => ({ ...prev, [peerUserId]: state }));

        if (state === 'connected' || state === 'completed') {
          if (currentEntry.disconnectTimer) {
            clearTimeout(currentEntry.disconnectTimer);
            currentEntry.disconnectTimer = null;
          }
          currentEntry.iceRestartCount = 0;
          publishRemoteStream(peerUserId);
          return;
        }

        if (state === 'disconnected') {
          if (!currentEntry.disconnectTimer && !hasCleanedUpRef.current) {
            currentEntry.disconnectTimer = setTimeout(() => {
              const latest = peerMapRef.current.get(peerUserId);
              if (!latest || latest.pc !== pc || hasCleanedUpRef.current) return;
              if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
                if (latest.iceRestartCount < 2) {
                  latest.iceRestartCount += 1;
                  void sendOfferToPeerRef.current(peerUserId, { iceRestart: true });
                } else {
                  const savedInst = latest.remoteInstanceId;
                  closePeer(peerUserId);
                  if (!latest.polite) {
                    void sendOfferToPeerRef.current(peerUserId, { remoteInstanceId: savedInst });
                  }
                }
              }
            }, 5000);
          }
          return;
        }

        if (state === 'failed' && !hasCleanedUpRef.current) {
          if (currentEntry.disconnectTimer) {
            clearTimeout(currentEntry.disconnectTimer);
            currentEntry.disconnectTimer = null;
          }
          if (currentEntry.iceRestartCount < 2) {
            currentEntry.iceRestartCount += 1;
            void sendOfferToPeerRef.current(peerUserId, { iceRestart: true });
          } else {
            const savedInst = currentEntry.remoteInstanceId;
            closePeer(peerUserId);
            if (!currentEntry.polite) {
              void sendOfferToPeerRef.current(peerUserId, { remoteInstanceId: savedInst });
            }
          }
        }
      };

      // 4. Bắt sự kiện onnegotiationneeded theo chuẩn Perfect Negotiation khi có transceiver thực sự cần thương lượng lại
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

        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          await sendSignal('offer', peerUserId, {
            sdp: {
              type: pc.localDescription.type,
              sdp: pc.localDescription.sdp,
            },
          });
        }
      } catch {
        // Ignore transient glare / close race safely
      } finally {
        entry.makingOffer = false;
      }
    },
    [createPeerEntry, ensureBidirectionalTransceivers, normalizedMyId, sendSignal],
  );

  useEffect(() => {
    sendOfferToPeerRef.current = sendOfferToPeer;
  }, [sendOfferToPeer]);

  // ── Push Updated Local Track to ALL Active Peers Dynamically (Cam / Mic / Screen / Device Switch) ──
  const syncOutgoingTrackToAllPeers = useCallback(
    async (kind: 'audio' | 'video', nextTrack: MediaStreamTrack | null) => {
      const entries = Array.from(peerMapRef.current.entries());
      for (const [peerId, entry] of entries) {
        const pc = entry.pc;
        if (pc.signalingState === 'closed') continue;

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

          await transceiver.sender.replaceTrack(nextTrack);

          if (
            nextTrack &&
            transceiver.currentDirection &&
            transceiver.currentDirection !== 'sendrecv' &&
            transceiver.currentDirection !== 'sendonly'
          ) {
            needsRenegotiation = true;
          }

          if (needsRenegotiation && pc.signalingState === 'stable') {
            void sendOfferToPeer(peerId);
          }
        } catch {
          // Ignore if peer closed concurrently
        }
      }
    },
    [sendOfferToPeer],
  );

  const syncAllOutgoingTracksToAllPeers = useCallback(async () => {
    const activeAudio = getActiveLocalAudioTrack();
    const activeVideo = getActiveLocalVideoTrack();
    const entries = Array.from(peerMapRef.current.entries());

    for (const [peerId, entry] of entries) {
      const pc = entry.pc;
      if (pc.signalingState === 'closed') continue;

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
          if (
            track &&
            transceiver.currentDirection &&
            transceiver.currentDirection !== 'sendrecv' &&
            transceiver.currentDirection !== 'sendonly'
          ) {
            needsRenegotiation = true;
          }
        }

        if (needsRenegotiation && pc.signalingState === 'stable') {
          void sendOfferToPeer(peerId);
        }
      } catch {
        // Ignore if peer closed concurrently
      }
    }
  }, [getActiveLocalAudioTrack, getActiveLocalVideoTrack, sendOfferToPeer]);

  // ── Handle Incoming WebRTC Signal (Perfect Negotiation + F5 Instance Detection) ──
  const handleIncomingSignal = useCallback(
    async (sig: LiveClassSignalItem) => {
      if (hasCleanedUpRef.current) return;
      if (processedSignalIdsRef.current.has(sig.id)) return;
      processedSignalIdsRef.current.add(sig.id);
      if (processedSignalIdsRef.current.size > 600) {
        const oldest = Array.from(processedSignalIdsRef.current).slice(0, 200);
        oldest.forEach((id) => processedSignalIdsRef.current.delete(id));
      }

      const fromUserId = sig.fromUserId.toLowerCase();
      if (!fromUserId || fromUserId === normalizedMyId) return;

      const remoteInstanceId =
        typeof sig.payload.instanceId === 'string' && sig.payload.instanceId.trim()
          ? sig.payload.instanceId.trim()
          : undefined;

      try {
        if (sig.signalType === 'offer') {
          const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
          if (!sdp?.type || !sdp?.sdp) return;

          // Nếu peer vừa F5 reload (đổi instanceId) hoặc kết nối cũ đã failed/closed -> dựng lại RTCPeerConnection mới sạch sẽ
          const existing = peerMapRef.current.get(fromUserId);
          if (
            existing &&
            ((remoteInstanceId &&
              existing.remoteInstanceId &&
              existing.remoteInstanceId !== remoteInstanceId) ||
              existing.pc.iceConnectionState === 'failed' ||
              existing.pc.signalingState === 'closed')
          ) {
            closePeer(fromUserId);
          }

          const entry = createPeerEntry(fromUserId, remoteInstanceId);
          const pc = entry.pc;
          if (remoteInstanceId) {
            entry.remoteInstanceId = remoteInstanceId;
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

          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          // Nâng cấp 2 transceiver từ offer sang sendrecv & gắn local audio/video track ngay trước khi tạo Answer
          await ensureBidirectionalTransceivers(pc, false);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            await sendSignal('answer', fromUserId, {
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
          if (
            remoteInstanceId &&
            entry.remoteInstanceId &&
            entry.remoteInstanceId !== remoteInstanceId
          ) {
            // Bỏ qua answer cũ từ tab đã đóng trước F5
            return;
          }

          const pc = entry.pc;
          if (pc.signalingState !== 'have-local-offer') {
            return;
          }

          try {
            entry.isSettingRemoteAnswerPending = true;
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            if (remoteInstanceId) {
              entry.remoteInstanceId = remoteInstanceId;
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
        // Never allow malformed or raced signaling packets to throw unhandled errors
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

  // ── Stop ALL Hardware Tracks & Close ALL Peer Connections ──
  const stopAllHardwareAndPeers = useCallback(() => {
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

    setCamOn(false);
    setMicOn(false);
    setScreenSharing(false);
    setLocalDisplayStream(null);
    setLocalVideoTrackId(null);
    setLocalAudioTrackId(null);

    const peerIds = Array.from(peerMapRef.current.keys());
    peerIds.forEach((pid) => closePeer(pid));
    remoteStreamMapRef.current.clear();
    pendingIceMapRef.current.clear();
  }, [closePeer]);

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
        // Thử tách riêng từng thiết bị để nếu máy chỉ có Micro (không có Webcam) vẫn nghe nói được bình thường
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
          const audStream = await navigator.mediaDevices.getUserMedia({
            audio: buildAudioConstraints(),
          });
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
          const audStream = await navigator.mediaDevices.getUserMedia({
            audio: buildAudioConstraints(),
          });
          if (audStream.getAudioTracks().length > 0) {
            micStreamRef.current = audStream;
            acquiredMic = true;
          }
        } catch (err) {
          setMediaNotice(classifyMediaErrorMessage(err, 'Micro'));
        }
      }
    }

    camOnRef.current = acquiredCam;
    micOnRef.current = acquiredMic;
    setCamOn(acquiredCam);
    setMicOn(acquiredMic);
    rebuildLocalDisplayStream();
    await refreshMediaDevices();

    return { cam: acquiredCam, mic: acquiredMic };
  }, [rebuildLocalDisplayStream, refreshMediaDevices]);

  // ── Bootstrap Room (POST /join NGAY LẬP TỨC song song với khởi tạo Camera/Micro để không bao giờ đứng phòng chờ thiết bị) ──
  useEffect(() => {
    // Hủy timer leave giả do React StrictMode double-mount gây ra
    if (pendingUnmountLeaveTimerRef.current) {
      clearTimeout(pendingUnmountLeaveTimerRef.current);
      pendingUnmountLeaveTimerRef.current = null;
    }

    let cancelled = false;
    let roomEnded = false;
    hasCleanedUpRef.current = false;
    hasExplicitlyExitedRef.current = false;
    clientInstanceIdRef.current = createClientInstanceId();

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
          setParticipants(data.participants);
        }
      } catch {
        // Polling sẽ tự đồng bộ tiếp
      }

      if (!cancelled && !roomEnded) {
        setIsRoomJoined(true);
      }
    })();

    const mediaPromise = (async () => {
      const { cam, mic } = await acquireInitialMedia();
      if (cancelled || roomEnded) {
        stopAllHardwareAndPeers();
        return;
      }

      // Đảm bảo POST /join đã hoàn tất trước khi phát broadcastMediaState để không bị join ghi đè camOn: false
      await joinPromise;
      if (cancelled || roomEnded) {
        stopAllHardwareAndPeers();
        return;
      }

      await syncAllOutgoingTracksToAllPeers();
      broadcastMediaState({
        camOn: cam,
        micOn: mic,
        screenSharing: false,
      });
    })();

    void Promise.allSettled([joinPromise, mediaPromise]);

    const handleDeviceChange = () => {
      void refreshMediaDevices();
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

      // Chỉ gửi /leave khi điều hướng rời khỏi trang phòng học thật sự (tránh bắn /leave ở StrictMode remount)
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
    initialSession.id,
    refreshMediaDevices,
    stopAllHardwareAndPeers,
    syncAllOutgoingTracksToAllPeers,
  ]);

  // ── Signaling & Presence Polling Loop (1000ms, In-Flight Lock, Starts ONLY after Bootstrap) ──
  useEffect(() => {
    if (!isRoomJoined || sessionStatus !== 'live') return;
    let active = true;

    const pollSignals = async () => {
      if (!active || hasCleanedUpRef.current || isPollingSignalsRef.current) return;
      isPollingSignalsRef.current = true;

      try {
        const res = await fetch(`/api/live-classes/${initialSession.id}/signal`, {
          cache: 'no-store',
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
        setParticipants(onlineList);

        // 1. Đóng các RTCPeerConnection của người đã rời phòng
        const onlineIds = new Set(onlineList.map((p) => p.userId.toLowerCase()));
        for (const existingPeerId of Array.from(peerMapRef.current.keys())) {
          if (!onlineIds.has(existingPeerId)) {
            closePeer(existingPeerId);
          }
        }

        // 2. Xử lý các tín hiệu WebRTC đến trước (offer / answer / ice)
        const incomingSignals = data.signals ?? [];
        for (const sig of incomingSignals) {
          if (!active || hasCleanedUpRef.current) break;
          await handleIncomingSignal(sig);
        }

        // 3. Đối soát từng thành viên online: phát hiện F5 reload (đổi instanceId) & khởi tạo Offer theo thứ tự định danh tất định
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
            // Peer vừa F5 reload -> đóng kết nối WebRTC cũ ngay để thiết lập lại kết nối mới 2 chiều
            closePeer(peerId);
          }

          const latestEntry = peerMapRef.current.get(peerId);
          if (!latestEntry) {
            const isInitiator = normalizedMyId < peerId;
            if (isInitiator) {
              await sendOfferToPeer(peerId, { remoteInstanceId: remoteInst });
            }
          } else if (remoteInst && !latestEntry.remoteInstanceId) {
            latestEntry.remoteInstanceId = remoteInst;
          }
        }
      } catch {
        // Ignore transient poll errors
      } finally {
        isPollingSignalsRef.current = false;
      }
    };

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

    const scheduleNextPoll = () => {
      if (!active || hasCleanedUpRef.current) return;
      const peers = Array.from(peerMapRef.current.values());
      const allPeersConnected =
        peers.length > 0 &&
        peers.every(
          (e) =>
            e.pc.iceConnectionState === 'connected' ||
            e.pc.iceConnectionState === 'completed',
        );
      // Nhanh 1000ms khi đang bắt tay/khôi phục, 2000ms khi mọi peer đã ổn định để giảm tải SQL/CPU
      const delayMs = allPeersConnected ? 2000 : 1000;
      timeoutHandle = setTimeout(() => {
        void runPollCycle();
      }, delayMs);
    };

    const runPollCycle = async () => {
      await pollSignals();
      scheduleNextPoll();
    };

    void runPollCycle();

    return () => {
      active = false;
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
            if (msg.senderId.toLowerCase() !== normalizedMyId) {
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
        // Tắt Camera thật sự -> dừng track phần cứng (tắt đèn webcam) và thay track trên WebRTC bằng null (hoặc giữ screen track nếu đang trình chiếu)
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
          await syncOutgoingTrackToAllPeers('video', newVideoTrack);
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

  // ── Toggle Microphone Dynamically (Supports Instant Mute & Late Permission Acquisition) ──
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
          await refreshMediaDevices();
        }

        trackToUse.enabled = true;
        micOnRef.current = true;
        setMicOn(true);
        rebuildLocalDisplayStream();
        await syncOutgoingTrackToAllPeers('audio', trackToUse);
        broadcastMediaState({ micOn: true });
      }
    } catch (err) {
      setMediaNotice(classifyMediaErrorMessage(err, 'Micro'));
    } finally {
      setIsTogglingMic(false);
    }
  }, [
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
          await syncOutgoingTrackToAllPeers('video', newTrack);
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
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: buildAudioConstraints(deviceId || undefined),
        });
        const newTrack = newStream.getAudioTracks()[0];
        if (!newTrack) return;

        newTrack.enabled = micOnRef.current;
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
        micStreamRef.current = new MediaStream([newTrack]);
        rebuildLocalDisplayStream();
        await syncOutgoingTrackToAllPeers('audio', newTrack);
      } catch (err) {
        setMediaNotice(classifyMediaErrorMessage(err, 'Micro đã chọn'));
      }
    },
    [rebuildLocalDisplayStream, syncOutgoingTrackToAllPeers],
  );

  // ── Screen Share (Start / Stop / Browser Native Stop Button Restoring Camera & Mic Seamlessly) ──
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
    setScreenSharing(false);

    const restoredCamTrack = camOnRef.current
      ? (camStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null)
      : null;

    rebuildLocalDisplayStream();
    await syncOutgoingTrackToAllPeers('video', restoredCamTrack);
    if (hadMixedAudio) {
      const restoredMicTrack =
        micStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      await syncOutgoingTrackToAllPeers('audio', restoredMicTrack);
    }
    broadcastMediaState({ screenSharing: false });
  }, [broadcastMediaState, cleanupScreenAudioMix, rebuildLocalDisplayStream, syncOutgoingTrackToAllPeers]);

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

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaNotice('Trình duyệt hiện tại chưa hỗ trợ chia sẻ màn hình (getDisplayMedia).');
      return;
    }

    setIsTogglingScreen(true);
    try {
      let displayStream: MediaStream;
      try {
        // Hỗ trợ chia sẻ âm thanh tab trình duyệt nếu người dùng chọn
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: true,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof Error ? firstErr.name : '';
        if (errName === 'NotAllowedError' || errName === 'AbortError') {
          throw firstErr;
        }
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: false,
        });
      }

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      screenSharingRef.current = true;
      setScreenSharing(true);
      setPinnedUserId(normalizedMyId);

      // Nếu tab trình chiếu có kèm âm thanh -> trộn mượt cùng Micro qua Web Audio để không làm mất giọng nói
      const screenAudioTrack = displayStream.getAudioTracks()[0] ?? null;
      if (screenAudioTrack && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          try {
            cleanupScreenAudioMix();
            const ctx = new AudioCtx();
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
      }

      screenTrack.onended = () => {
        void stopScreenShare();
      };

      rebuildLocalDisplayStream();
      await syncOutgoingTrackToAllPeers('video', screenTrack);
      broadcastMediaState({ screenSharing: true });
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName !== 'NotAllowedError' && errName !== 'AbortError') {
        setMediaNotice('Không thể chia sẻ màn hình. Vui lòng thử lại.');
      }
    } finally {
      setIsTogglingScreen(false);
    }
  }, [
    broadcastMediaState,
    cleanupScreenAudioMix,
    isTogglingScreen,
    normalizedMyId,
    rebuildLocalDisplayStream,
    stopScreenShare,
    syncOutgoingTrackToAllPeers,
  ]);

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
    videoTrackId: string | null;
    audioTrackId: string | null;
    showVideo: boolean;
    camOn: boolean;
    micOn: boolean;
    screenSharing: boolean;
    connectionState: RTCIceConnectionState | 'idle';
  };

  const remoteParticipants = useMemo(
    () => participants.filter((p) => p.userId.toLowerCase() !== normalizedMyId),
    [normalizedMyId, participants],
  );

  const tiles = useMemo<RoomTileItem[]>(() => {
    const localTile: RoomTileItem = {
      userId: normalizedMyId,
      fullName: currentUser.fullName,
      subtitle: currentUser.studentCode,
      role: currentUser.role,
      isLocal: true,
      stream: localDisplayStream,
      videoTrackId: localVideoTrackId,
      audioTrackId: localAudioTrackId,
      showVideo: Boolean((camOn || screenSharing) && localVideoTrackId),
      camOn,
      micOn,
      screenSharing,
      connectionState: 'connected',
    };

    const remoteTiles: RoomTileItem[] = remoteParticipants.map((p) => {
      const peerId = p.userId.toLowerCase();
      const stream = remoteStreams[peerId] ?? null;
      const liveVideoTrack =
        stream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
      const liveAudioTrack =
        stream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;

      const serverState = p.mediaState;
      const p2pOverride = remoteMediaOverrides[peerId];
      const useP2pOverride = Boolean(
        p2pOverride &&
          (!serverState?.instanceId ||
            !p2pOverride.instanceId ||
            p2pOverride.instanceId === serverState.instanceId) &&
          Date.now() - p2pOverride.updatedAt < 25_000,
      );
      const mediaState = useP2pOverride ? p2pOverride : serverState;
      const remoteCamOn = mediaState ? Boolean(mediaState.camOn) : Boolean(liveVideoTrack && !liveVideoTrack.muted);
      const remoteMicOn = mediaState ? Boolean(mediaState.micOn) : Boolean(liveAudioTrack && !liveAudioTrack.muted);
      const remoteScreen = Boolean(mediaState?.screenSharing);

      const showVideo = mediaState
        ? Boolean((remoteCamOn || remoteScreen) && liveVideoTrack)
        : Boolean(liveVideoTrack && !liveVideoTrack.muted);

      return {
        userId: peerId,
        fullName: p.fullName,
        subtitle: p.studentCode,
        role: p.role,
        isLocal: false,
        stream,
        videoTrackId: liveVideoTrack?.id ?? null,
        audioTrackId: liveAudioTrack?.id ?? null,
        showVideo,
        camOn: remoteCamOn,
        micOn: remoteMicOn,
        screenSharing: remoteScreen,
        connectionState: peerConnStates[peerId] ?? 'new',
      };
    });

    // Sắp xếp: Giảng viên luôn ưu tiên lên đầu, sau đó đến bản thân và các sinh viên khác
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
    localAudioTrackId,
    localDisplayStream,
    localVideoTrackId,
    micOn,
    normalizedMyId,
    peerConnStates,
    remoteMediaOverrides,
    remoteParticipants,
    remoteStreams,
    screenSharing,
  ]);

  // Spotlight priority: Pinned user -> Active screen sharer -> Teacher -> Remote peer -> Local
  const spotlightTile = useMemo(() => {
    if (pinnedUserId) {
      const pinned = tiles.find((t) => t.userId === pinnedUserId);
      if (pinned) return pinned;
    }
    const sharer = tiles.find((t) => t.screenSharing);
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
      {/* ── TẦNG PHÁT ÂM THANH ĐỘC LẬP CHO MỌI PEER TỪ XA (KHÔNG BAO GIỜ UNMOUNT KHI TẮT CAM / ĐỔI LAYOUT) ── */}
      <div aria-hidden="true" className="sr-only">
        {remoteParticipants.map((p) => {
          const peerId = p.userId.toLowerCase();
          const stream = remoteStreams[peerId] ?? null;
          const audioTrack =
            stream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
          return (
            <RemoteAudioPlayer
              key={peerId}
              peerId={peerId}
              peerName={p.fullName}
              stream={stream}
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

      {/* ── THANH CẢNH BÁO TỰ PHÁT ÂM THANH / HTTPS / THIẾT BỊ ── */}
      {audioAutoplayBlocked && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 border-b border-amber-500/40 bg-amber-500/20 px-4 py-2 text-xs sm:text-sm text-amber-100">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Volume2 className="size-4 text-amber-300 shrink-0" />
            <span>Trình duyệt đang tạm chặn tự phát âm thanh lớp học.</span>
          </span>
          <button
            type="button"
            onClick={handleUnlockAudio}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950 shadow-sm cursor-pointer transition"
          >
            <Volume2 className="size-3.5" />
            <span>Bấm để bật âm thanh lớp học</span>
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

      {/* ── KHU VỰC SÂN KHẤU VIDEO + BẢNG CHAT / THÀNH VIÊN ── */}
      <div className="relative flex flex-1 min-h-0 min-w-0 overflow-hidden">
        {/* Sân khấu Video chính */}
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
                <div key={tile.userId} className="min-h-0 min-w-0 h-full">
                  <VideoTile
                    tileKey={tile.userId}
                    stream={tile.stream}
                    videoTrackId={tile.videoTrackId}
                    audioTrackId={tile.audioTrackId}
                    showVideo={tile.showVideo}
                    isLocal={tile.isLocal}
                    mirror={tile.isLocal && !tile.screenSharing}
                    objectFit={tile.screenSharing ? 'contain' : 'cover'}
                    name={tile.fullName}
                    subtitle={tile.subtitle}
                    role={tile.role}
                    camOn={tile.camOn}
                    micOn={tile.micOn}
                    screenSharing={tile.screenSharing}
                    connectionState={tile.connectionState}
                    isPinned={pinnedUserId === tile.userId}
                    onTogglePin={() => {
                      setPinnedUserId((prev) => (prev === tile.userId ? null : tile.userId));
                      setLayoutMode('spotlight');
                    }}
                    playbackNonce={playbackNonce}
                    onAutoplayBlocked={handleAutoplayBlocked}
                    registerMediaEl={registerMediaEl}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-full w-full min-h-0 min-w-0 flex-col lg:flex-row gap-2.5 sm:gap-3">
              {/* Khung Spotlight chính */}
              {spotlightTile && (
                <div className="flex-1 min-h-0 min-w-0">
                  <VideoTile
                    tileKey={spotlightTile.userId}
                    stream={spotlightTile.stream}
                    videoTrackId={spotlightTile.videoTrackId}
                    audioTrackId={spotlightTile.audioTrackId}
                    showVideo={spotlightTile.showVideo}
                    isLocal={spotlightTile.isLocal}
                    mirror={spotlightTile.isLocal && !spotlightTile.screenSharing}
                    objectFit={spotlightTile.screenSharing ? 'contain' : 'cover'}
                    name={spotlightTile.fullName}
                    subtitle={spotlightTile.subtitle}
                    role={spotlightTile.role}
                    camOn={spotlightTile.camOn}
                    micOn={spotlightTile.micOn}
                    screenSharing={spotlightTile.screenSharing}
                    connectionState={spotlightTile.connectionState}
                    isPinned={pinnedUserId === spotlightTile.userId}
                    onTogglePin={() =>
                      setPinnedUserId((prev) =>
                        prev === spotlightTile.userId ? null : spotlightTile.userId,
                      )
                    }
                    playbackNonce={playbackNonce}
                    onAutoplayBlocked={handleAutoplayBlocked}
                    registerMediaEl={registerMediaEl}
                  />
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
                        videoTrackId={tile.videoTrackId}
                        audioTrackId={tile.audioTrackId}
                        showVideo={tile.showVideo}
                        isLocal={tile.isLocal}
                        mirror={tile.isLocal && !tile.screenSharing}
                        objectFit={tile.screenSharing ? 'contain' : 'cover'}
                        name={tile.fullName}
                        subtitle={tile.subtitle}
                        role={tile.role}
                        camOn={tile.camOn}
                        micOn={tile.micOn}
                        screenSharing={tile.screenSharing}
                        connectionState={tile.connectionState}
                        isPinned={pinnedUserId === tile.userId}
                        onTogglePin={() =>
                          setPinnedUserId((prev) => (prev === tile.userId ? null : tile.userId))
                        }
                        compact
                        playbackNonce={playbackNonce}
                        onAutoplayBlocked={handleAutoplayBlocked}
                        registerMediaEl={registerMediaEl}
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
        {/* Popover chọn thiết bị Camera & Micro */}
        {deviceMenuOpen && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-[min(calc(100vw-1.25rem),360px)] rounded-2xl border border-slate-700 bg-[#0F1B2E] p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Settings2 className="size-4 text-blue-400" />
                <span>Thiết bị Camera & Micro</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void refreshMediaDevices()}
                  title="Làm mới danh sách thiết bị"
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

              <div className="space-y-1">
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
              </div>
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-5xl items-center justify-center sm:justify-between gap-2">
          {/* Thông tin phụ bên trái trên Desktop */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 min-w-0">
            <span className="size-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              {currentUser.fullName} · {isTeacher ? 'Giảng viên chủ phòng' : 'Sinh viên'}
            </span>
          </div>

          {/* Nhóm nút trung tâm: Mic, Cam, Share, Thiết bị, Chat, Kết thúc/Rời */}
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
              onClick={() => setDeviceMenuOpen((o) => !o)}
              data-testid="device-settings-btn"
              title="Chọn Camera & Micro"
              aria-label="Chọn Camera & Micro"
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
