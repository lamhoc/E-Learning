'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  MonitorUp,
  Pin,
  PinOff,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getInitials, type LiveClassRole } from '@/lib/live-classes/types';

/**
 * Đo mức âm lượng theo thời gian thực (Web Audio API) để hiển thị viền sóng âm người đang nói.
 * Tự động giải phóng AudioContext khi unmount hoặc đổi track để không rò rỉ tài nguyên.
 */
export function useAudioLevel(
  stream: MediaStream | null,
  audioTrackId: string | null,
  enabled: boolean,
): { level: number; isSpeaking: boolean } {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!enabled || !stream || !audioTrackId || typeof window === 'undefined') {
      setLevel(0);
      return;
    }

    const audioTrack = stream
      .getAudioTracks()
      .find((t) => t.id === audioTrackId && t.readyState === 'live');
    if (!audioTrack) {
      setLevel(0);
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setLevel(0);
      return;
    }

    let ctx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    try {
      ctx = new AudioCtx();
      const singleTrackStream = new MediaStream([audioTrack]);
      source = ctx.createMediaStreamSource(singleTrackStream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const data = new Uint8Array(analyser.frequencyBinCount);
      timer = setInterval(() => {
        if (!analyser || audioTrack.readyState !== 'live' || !audioTrack.enabled) {
          setLevel(0);
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sumSquares = 0;
        for (let i = 0; i < data.length; i++) {
          const normalized = (data[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / data.length);
        const clamped = Math.min(1, rms * 3.2);
        setLevel((prev) => (Math.abs(prev - clamped) > 0.03 ? clamped : prev));
      }, 250);
    } catch {
      setLevel(0);
    }

    return () => {
      if (timer) clearInterval(timer);
      try {
        source?.disconnect();
        analyser?.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    };
  }, [stream, audioTrackId, enabled]);

  return {
    level,
    isSpeaking: enabled && level > 0.045,
  };
}

type RemoteAudioPlayerProps = {
  peerId: string;
  peerName: string;
  stream: MediaStream | null;
  audioTrackId: string | null;
  playbackNonce: number;
  onAutoplayBlocked: () => void;
  registerMediaEl: (key: string, el: HTMLMediaElement | null) => void;
};

/**
 * Thành phần phát âm thanh ĐỘC LẬP cho từng người tham gia từ xa.
 * Luôn được mount xuyên suốt buổi học (kể cả khi đối phương tắt Camera hoặc đổi bố cục Grid/Spotlight)
 * để giọng nói không bao giờ bị ngắt.
 */
export function RemoteAudioPlayer({
  peerId,
  peerName,
  stream,
  audioTrackId,
  playbackNonce,
  onAutoplayBlocked,
  registerMediaEl,
}: RemoteAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const audioOnlyStream = useMemo(() => {
    if (!stream || !audioTrackId) return null;
    const tracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
    if (tracks.length === 0) return null;
    return new MediaStream(tracks);
  }, [stream, audioTrackId]);

  useEffect(() => {
    const el = audioRef.current;
    const regKey = `audio:${peerId}`;
    registerMediaEl(regKey, el);
    return () => {
      registerMediaEl(regKey, null);
    };
  }, [peerId, registerMediaEl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    el.muted = false;
    el.volume = 1.0;

    if (!audioOnlyStream) {
      if (el.srcObject) el.srcObject = null;
      return;
    }

    if (el.srcObject !== audioOnlyStream) {
      el.srcObject = audioOnlyStream;
    }

    const attemptPlay = () => {
      el.muted = false;
      el.volume = 1.0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError') {
            onAutoplayBlocked();
          }
        });
      }
    };

    attemptPlay();
    el.onloadedmetadata = attemptPlay;

    return () => {
      el.onloadedmetadata = null;
    };
  }, [audioOnlyStream, audioTrackId, playbackNonce, onAutoplayBlocked]);

  return (
    <audio
      ref={audioRef}
      autoPlay
      playsInline
      muted={false}
      aria-label={`Âm thanh của ${peerName}`}
      data-live-remote-audio={peerId}
      className="sr-only"
    />
  );
}

export type VideoTileProps = {
  tileKey: string;
  stream: MediaStream | null;
  videoTrackId: string | null;
  audioTrackId: string | null;
  showVideo: boolean;
  isLocal: boolean;
  mirror?: boolean;
  objectFit?: 'cover' | 'contain';
  name: string;
  subtitle?: string | null;
  role: LiveClassRole;
  camOn: boolean;
  micOn: boolean;
  screenSharing: boolean;
  connectionState?: RTCIceConnectionState | 'idle';
  isPinned?: boolean;
  onTogglePin?: () => void;
  compact?: boolean;
  playbackNonce: number;
  onAutoplayBlocked?: () => void;
  registerMediaEl?: (key: string, el: HTMLMediaElement | null) => void;
};

/**
 * Ô hiển thị Video / Avatar dùng chung cho cả Spotlight và Grid.
 * - Local video: `muted={true}` chống hú vang vọng mic.
 * - Remote video: chỉ gắn video track với `muted={false}`, `volume = 1.0` (audio phát qua RemoteAudioPlayer
 *   để tránh phát đúp và không bao giờ mất tiếng khi đối phương tắt cam hoặc đổi bố cục).
 * - Luôn gán lại `srcObject` và gọi `play()` mỗi khi stream, trackId hoặc trạng thái bật cam thay đổi.
 */
export function VideoTile({
  tileKey,
  stream,
  videoTrackId,
  audioTrackId,
  showVideo,
  isLocal,
  mirror = false,
  objectFit = 'cover',
  name,
  subtitle,
  role,
  camOn,
  micOn,
  screenSharing,
  connectionState = 'idle',
  isPinned = false,
  onTogglePin,
  compact = false,
  playbackNonce,
  onAutoplayBlocked,
  registerMediaEl,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { level, isSpeaking } = useAudioLevel(stream, audioTrackId, micOn);

  const effectiveVideoStream = useMemo(() => {
    if (!stream || !showVideo) return null;
    const liveVideoTracks = stream.getVideoTracks().filter((t) => t.readyState === 'live');
    if (liveVideoTracks.length === 0) return null;
    return isLocal ? stream : new MediaStream(liveVideoTracks);
  }, [stream, videoTrackId, showVideo, isLocal]);

  const shouldRenderVideo = Boolean(showVideo && effectiveVideoStream);

  useEffect(() => {
    const el = videoRef.current;
    if (!registerMediaEl || isLocal) return;
    const regKey = `video:${tileKey}`;
    registerMediaEl(regKey, el);
    return () => {
      registerMediaEl(regKey, null);
    };
  }, [tileKey, isLocal, shouldRenderVideo, registerMediaEl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    el.muted = isLocal;
    el.volume = isLocal ? 0 : 1.0;

    if (!shouldRenderVideo || !effectiveVideoStream) {
      if (el.srcObject) el.srcObject = null;
      return;
    }

    if (el.srcObject !== effectiveVideoStream) {
      el.srcObject = effectiveVideoStream;
    }

    const attemptPlay = () => {
      el.muted = isLocal;
      el.volume = isLocal ? 0 : 1.0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'NotAllowedError' && !isLocal) {
            onAutoplayBlocked?.();
          }
        });
      }
    };

    attemptPlay();
    el.onloadedmetadata = attemptPlay;
    el.oncanplay = attemptPlay;

    return () => {
      el.onloadedmetadata = null;
      el.oncanplay = null;
    };
  }, [effectiveVideoStream, videoTrackId, shouldRenderVideo, isLocal, playbackNonce, onAutoplayBlocked]);

  const isConnecting =
    !isLocal && (connectionState === 'new' || connectionState === 'checking');
  const isRecovering =
    !isLocal && (connectionState === 'disconnected' || connectionState === 'failed');

  return (
    <div
      data-live-tile={tileKey}
      data-is-local={isLocal ? 'true' : 'false'}
      data-cam-on={camOn ? 'true' : 'false'}
      data-mic-on={micOn ? 'true' : 'false'}
      className={`group relative flex h-full w-full min-w-0 items-center justify-center overflow-hidden rounded-2xl border bg-[#0F1B2E] transition-all duration-200 ${
        isSpeaking && micOn
          ? 'border-emerald-400 ring-2 ring-emerald-400/75 shadow-[0_0_24px_rgba(16,185,129,0.32)]'
          : isPinned
            ? 'border-blue-500/80 ring-1 ring-blue-500/40'
            : 'border-slate-700/80'
      }`}
    >
      {shouldRenderVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          data-live-video={isLocal ? 'local' : tileKey}
          className={`h-full w-full bg-slate-950 ${
            objectFit === 'contain' ? 'object-contain' : 'object-cover'
          } ${mirror ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 p-4 text-center select-none">
          <div
            className={`relative grid place-items-center rounded-full font-bold text-white shadow-lg transition-transform duration-150 ${
              compact ? 'size-12 text-sm' : 'size-20 sm:size-24 text-xl sm:text-2xl'
            } ${
              role === 'teacher'
                ? 'bg-gradient-to-br from-blue-600 to-indigo-700'
                : 'bg-gradient-to-br from-slate-600 to-slate-800'
            } ${isSpeaking && micOn ? 'ring-4 ring-emerald-400/70 scale-105' : 'ring-2 ring-white/15'}`}
          >
            {getInitials(name)}
          </div>
          {!compact && (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-white truncate max-w-[220px]">{name}</p>
              <p className="text-[11px] text-slate-400">
                {camOn && !isLocal ? 'Đang tải hình ảnh camera...' : 'Camera đang tắt'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Nhãn góc trên trái: vai trò + trạng thái trình chiếu / kết nối WebRTC */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-3.5rem)]">
        {role === 'teacher' && (
          <span className="inline-flex items-center rounded-md bg-blue-600/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs backdrop-blur-xs">
            GIẢNG VIÊN
          </span>
        )}
        {screenSharing && (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs backdrop-blur-xs">
            <MonitorUp className="size-3" />
            <span>Đang trình chiếu</span>
          </span>
        )}
        {isConnecting && (
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-amber-300 border border-amber-400/30 backdrop-blur-xs">
            <Wifi className="size-3 animate-pulse" />
            <span>Đang kết nối...</span>
          </span>
        )}
        {isRecovering && (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-950/85 px-2 py-0.5 text-[10px] font-medium text-rose-200 border border-rose-500/40 backdrop-blur-xs">
            <WifiOff className="size-3" />
            <span>Đang khôi phục...</span>
          </span>
        )}
      </div>

      {/* Nút Ghim Spotlight góc trên phải */}
      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          title={isPinned ? 'Bỏ ghim khung hình' : 'Ghim lên màn hình chính'}
          aria-label={isPinned ? 'Bỏ ghim khung hình' : 'Ghim lên màn hình chính'}
          className={`absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-lg border text-white transition cursor-pointer backdrop-blur-xs ${
            isPinned
              ? 'border-blue-400/70 bg-blue-600/90 opacity-100'
              : 'border-white/15 bg-slate-900/70 opacity-85 hover:opacity-100 hover:bg-slate-800/90'
          }`}
        >
          {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
        </button>
      )}

      {/* Thanh tên + chỉ báo Mic & sóng âm góc dưới trái */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs text-white backdrop-blur-xs border border-white/10">
          {micOn ? (
            <span className="inline-flex items-center gap-1 shrink-0">
              <Mic
                className={`size-3.5 ${
                  isSpeaking ? 'text-emerald-400' : 'text-slate-200'
                }`}
              />
              {isSpeaking && (
                <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                  <span
                    className="w-0.5 rounded-full bg-emerald-400 transition-all duration-100"
                    style={{ height: `${Math.max(30, Math.round(level * 100))}%` }}
                  />
                  <span
                    className="w-0.5 rounded-full bg-emerald-300 transition-all duration-100"
                    style={{ height: `${Math.max(50, Math.min(100, Math.round(level * 135)))}%` }}
                  />
                  <span
                    className="w-0.5 rounded-full bg-emerald-400 transition-all duration-100"
                    style={{ height: `${Math.max(35, Math.round(level * 90))}%` }}
                  />
                </span>
              )}
            </span>
          ) : (
            <MicOff className="size-3.5 shrink-0 text-rose-400" data-mic-muted="true" />
          )}

          <span className="truncate font-medium">
            {name}
            {isLocal ? ' (Bạn)' : ''}
          </span>
          {!compact && subtitle && (
            <span className="hidden sm:inline truncate text-[11px] text-slate-300">
              · {subtitle}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
