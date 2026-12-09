'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LoaderCircle,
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

    const audioTrack =
      stream.getAudioTracks().find((t) => t.id === audioTrackId && t.readyState === 'live') ??
      stream.getAudioTracks().find((t) => t.readyState === 'live') ??
      null;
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
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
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
  audioStream: MediaStream | null;
  audioTrackId: string | null;
  playbackNonce: number;
  onAutoplayBlocked: () => void;
  registerMediaEl: (key: string, el: HTMLMediaElement | null) => void;
};

/**
 * Thành phần phát âm thanh ĐỘC LẬP cho từng người tham gia từ xa.
 * Luôn được mount cố định xuyên suốt buổi học (hoàn toàn tách khỏi thẻ <video>)
 * để kể cả khi đối phương tắt Camera, đang Trình chiếu màn hình hoặc đổi bố cục,
 * giọng nói vẫn phát liên tục không bị gián đoạn.
 */
export function RemoteAudioPlayer({
  peerId,
  peerName,
  audioStream,
  audioTrackId,
  playbackNonce,
  onAutoplayBlocked,
  registerMediaEl,
}: RemoteAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const attachedTrackIdRef = useRef<string | null>(null);
  const srcAssignCountRef = useRef<number>(0);

  const liveAudioTrack = useMemo(() => {
    if (!audioStream) return null;
    if (audioTrackId) {
      const exact = audioStream
        .getAudioTracks()
        .find((t) => t.id === audioTrackId && t.readyState === 'live');
      if (exact) return exact;
    }
    return audioStream.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
  }, [audioStream, audioTrackId]);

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

    if (!liveAudioTrack) {
      if (attachedTrackIdRef.current !== null) {
        attachedTrackIdRef.current = null;
        if (el.srcObject) el.srcObject = null;
      }
      return;
    }

    // TUYỆT ĐỐI chỉ gán lại `srcObject` khi ID track âm thanh thực sự thay đổi (chống ngắt tiếng mỗi chu kỳ polling/re-render!)
    if (attachedTrackIdRef.current !== liveAudioTrack.id || !el.srcObject) {
      attachedTrackIdRef.current = liveAudioTrack.id;
      srcAssignCountRef.current += 1;
      el.dataset.srcAssignCount = String(srcAssignCountRef.current);
      el.srcObject = new MediaStream([liveAudioTrack]);
    }

    const attemptPlay = () => {
      el.muted = false;
      el.volume = 1.0;
      if (!el.paused) return;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'NotAllowedError') {
            onAutoplayBlocked();
          }
        });
      }
    };

    attemptPlay();
    el.onloadedmetadata = attemptPlay;
    el.oncanplay = attemptPlay;

    const handleUnmute = () => attemptPlay();
    liveAudioTrack.addEventListener?.('unmute', handleUnmute);

    return () => {
      el.onloadedmetadata = null;
      el.oncanplay = null;
      liveAudioTrack.removeEventListener?.('unmute', handleUnmute);
    };
  }, [liveAudioTrack, playbackNonce, onAutoplayBlocked]);

  return (
    <audio
      ref={audioRef}
      autoPlay
      playsInline
      muted={false}
      aria-label={`Âm thanh của ${peerName}`}
      data-live-remote-audio={peerId}
      data-src-assign-count="0"
      className="sr-only"
    />
  );
}

type LiveMicVuMeterProps = {
  stream: MediaStream | null;
  audioTrackId: string | null;
  micOn: boolean;
};

/**
 * Thanh đo mức âm lượng Micro trực tiếp (Live VU Meter) trong popup Thiết bị,
 * giúp người dùng PC/Laptop kiểm tra ngay micro đã chọn có thực sự thu tiếng hay không.
 */
export function LiveMicVuMeter({ stream, audioTrackId, micOn }: LiveMicVuMeterProps) {
  const { level } = useAudioLevel(stream, audioTrackId, micOn);
  const percent = micOn ? Math.min(100, Math.round(level * 100)) : 0;
  const activeBars = micOn ? Math.round((percent / 100) * 12) : 0;

  return (
    <div
      data-testid="live-mic-vu-meter"
      data-audio-level={String(percent)}
      className="rounded-lg border border-slate-800 bg-slate-950/75 px-2.5 py-2 space-y-1.5"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
          {micOn ? (
            <Mic className={`size-3.5 ${percent > 3 ? 'text-emerald-400' : 'text-slate-400'}`} />
          ) : (
            <MicOff className="size-3.5 text-rose-400" />
          )}
          <span>Kiểm tra âm lượng Micro</span>
        </span>
        <span
          className={`text-[10px] font-semibold ${
            !micOn
              ? 'text-rose-300'
              : percent > 3
                ? 'text-emerald-300'
                : 'text-slate-400'
          }`}
        >
          {!micOn
            ? 'Micro đang tắt'
            : percent > 3
              ? 'Đang thu tiếng tốt'
              : 'Hãy nói thử để kiểm tra'}
        </span>
      </div>
      <div className="grid grid-cols-12 gap-1 h-2 items-end" aria-hidden="true">
        {Array.from({ length: 12 }).map((_, idx) => {
          const lit = idx < activeBars;
          const barColor =
            idx >= 10
              ? 'bg-rose-400'
              : idx >= 7
                ? 'bg-amber-400'
                : 'bg-emerald-400';
          return (
            <span
              key={idx}
              className={`h-full rounded-xs transition-colors duration-75 ${
                lit ? barColor : 'bg-slate-800'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

function readDecodedVideoFrameCount(el: HTMLVideoElement | null): number {
  if (!el) return 0;
  if (typeof el.getVideoPlaybackQuality === 'function') {
    return el.getVideoPlaybackQuality().totalVideoFrames || 0;
  }
  const wk = (el as unknown as { webkitDecodedFrameCount?: number }).webkitDecodedFrameCount;
  return typeof wk === 'number' ? wk : 0;
}

export type VideoTileProps = {
  tileKey: string;
  stream: MediaStream | null;
  audioStream?: MediaStream | null;
  videoTrackId: string | null;
  audioTrackId: string | null;
  isLocal: boolean;
  mirror?: boolean;
  objectFit?: 'cover' | 'contain';
  name: string;
  subtitle?: string | null;
  role: LiveClassRole;
  camOn: boolean;
  micOn: boolean;
  screenSharing: boolean;
  fallbackScreenFrameUrl?: string | null;
  connectionState?: RTCIceConnectionState | 'idle';
  showRecoveringBadge?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
  compact?: boolean;
  playbackNonce: number;
};

/**
 * Ô hiển thị Video / Màn hình trình chiếu / Avatar dùng chung cho cả Spotlight và Grid.
 * - Thẻ `<video autoPlay playsInline muted />` LUÔN ĐƯỢC GIỮ CỐ ĐỊNH TRONG DOM (không bao giờ unmount),
 *   `muted={true}` ở cả Local lẫn Remote để không xung đột với `RemoteAudioPlayer` trên Chrome Android / Safari iOS.
 * - Hiển thị hình ảnh ngay khi `screenSharing === true` HOẶC `camOn === true` HOẶC có luồng video thực đang giải mã khung hình mới.
 * - Tuyệt đối KHÔNG BAO GIỜ đè nhãn `"Camera đang tắt"` lên màn hình đang trình chiếu (`screenSharing === true`),
 *   kể cả khi người trình chiếu đang tắt Camera!
 */
export function VideoTile({
  tileKey,
  stream,
  audioStream,
  videoTrackId,
  audioTrackId,
  isLocal,
  mirror = false,
  objectFit = 'cover',
  name,
  subtitle,
  role,
  camOn,
  micOn,
  screenSharing,
  fallbackScreenFrameUrl = null,
  connectionState = 'idle',
  showRecoveringBadge = false,
  isPinned = false,
  onTogglePin,
  compact = false,
  playbackNonce,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { level, isSpeaking } = useAudioLevel(audioStream ?? stream, audioTrackId, micOn);

  const [hasDecodedFrames, setHasDecodedFrames] = useState(false);
  const [hasFreshUnannouncedFrames, setHasFreshUnannouncedFrames] = useState(false);
  const baselineFrameCountRef = useRef<number>(0);

  const liveVideoTrack = useMemo(() => {
    if (!stream) return null;
    if (videoTrackId) {
      const exact = stream
        .getVideoTracks()
        .find((t) => t.id === videoTrackId && t.readyState === 'live');
      if (exact) return exact;
    }
    return stream.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
  }, [stream, videoTrackId]);

  const localVideoActive = !isLocal || camOn || screenSharing;
  const effectiveVideoStream = useMemo(() => {
    if (!liveVideoTrack || !localVideoActive) return null;
    return new MediaStream([liveVideoTrack]);
  }, [liveVideoTrack, localVideoActive]);

  const mediaFlagsRef = useRef({ camOn, screenSharing });
  mediaFlagsRef.current = { camOn, screenSharing };

  // Khi camOn hoặc screenSharing chuyển về false -> chốt lại mốc frame hiện tại để không giữ khung hình đóng băng cũ,
  // nhưng nếu đối phương thực sự đang truyền frame RTP mới (kể cả khi mediaState đến trễ) thì vẫn tự động bật hiển thị!
  useEffect(() => {
    baselineFrameCountRef.current = readDecodedVideoFrameCount(videoRef.current);
    setHasFreshUnannouncedFrames(false);
  }, [camOn, screenSharing, videoTrackId]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    el.muted = true;
    el.defaultMuted = true;

    if (!effectiveVideoStream || !liveVideoTrack) {
      if (el.srcObject) el.srcObject = null;
      setHasDecodedFrames(false);
      setHasFreshUnannouncedFrames(false);
      return;
    }

    if (el.srcObject !== effectiveVideoStream) {
      setHasDecodedFrames(false);
      el.srcObject = effectiveVideoStream;
    }

    const syncDimensionsAndPlay = () => {
      el.muted = true;
      if (el.videoWidth > 0 && el.videoHeight > 0) {
        setHasDecodedFrames(true);
      }
      if (el.paused) {
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    };

    syncDimensionsAndPlay();

    const handleLoaded = () => syncDimensionsAndPlay();
    const handleTrackUnmute = () => syncDimensionsAndPlay();
    const handleTrackMute = () => {
      const { camOn: curCam, screenSharing: curScreen } = mediaFlagsRef.current;
      if (!isLocal && !curCam && !curScreen) {
        setHasFreshUnannouncedFrames(false);
      }
    };

    el.addEventListener('loadedmetadata', handleLoaded);
    el.addEventListener('loadeddata', handleLoaded);
    el.addEventListener('canplay', handleLoaded);
    el.addEventListener('playing', handleLoaded);
    el.addEventListener('resize', handleLoaded);
    liveVideoTrack.addEventListener?.('unmute', handleTrackUnmute);
    liveVideoTrack.addEventListener?.('mute', handleTrackMute);

    const frameCheckTimer = setInterval(() => {
      if (!videoRef.current) return;
      const { camOn: curCam, screenSharing: curScreen } = mediaFlagsRef.current;
      if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
        setHasDecodedFrames(true);
        if (!isLocal && !curCam && !curScreen && liveVideoTrack.readyState === 'live' && !liveVideoTrack.muted) {
          const currentFrames = readDecodedVideoFrameCount(videoRef.current);
          if (currentFrames - baselineFrameCountRef.current >= 4) {
            setHasFreshUnannouncedFrames(true);
          }
        }
      }
      if (videoRef.current.paused && (curCam || curScreen || !liveVideoTrack.muted)) {
        void videoRef.current.play().catch(() => {});
      }
    }, 250);

    return () => {
      clearInterval(frameCheckTimer);
      el.removeEventListener('loadedmetadata', handleLoaded);
      el.removeEventListener('loadeddata', handleLoaded);
      el.removeEventListener('canplay', handleLoaded);
      el.removeEventListener('playing', handleLoaded);
      el.removeEventListener('resize', handleLoaded);
      liveVideoTrack.removeEventListener?.('unmute', handleTrackUnmute);
      liveVideoTrack.removeEventListener?.('mute', handleTrackMute);
    };
  }, [effectiveVideoStream, liveVideoTrack, isLocal, playbackNonce]);

  const isVideoVisible = isLocal
    ? Boolean((screenSharing || camOn) && effectiveVideoStream)
    : Boolean(
        effectiveVideoStream &&
          hasDecodedFrames &&
          (screenSharing || camOn || hasFreshUnannouncedFrames),
      );

  const showFallbackScreenImage = Boolean(
    !isLocal && screenSharing && !isVideoVisible && fallbackScreenFrameUrl,
  );

  const isConnected = connectionState === 'connected' || connectionState === 'completed';
  const isRecovering = !isLocal && !isConnected && showRecoveringBadge;
  const isConnecting =
    !isLocal &&
    !isConnected &&
    !isRecovering &&
    (connectionState === 'new' ||
      connectionState === 'checking' ||
      connectionState === 'disconnected');

  return (
    <div
      data-live-tile={tileKey}
      data-is-local={isLocal ? 'true' : 'false'}
      data-cam-on={camOn ? 'true' : 'false'}
      data-mic-on={micOn ? 'true' : 'false'}
      data-screen-sharing={screenSharing ? 'true' : 'false'}
      className={`group relative flex h-full w-full min-w-0 items-center justify-center overflow-hidden rounded-2xl border bg-[#0F1B2E] transition-all duration-200 ${
        isSpeaking && micOn
          ? 'border-emerald-400 ring-2 ring-emerald-400/75 shadow-[0_0_24px_rgba(16,185,129,0.32)]'
          : screenSharing
            ? 'border-emerald-500/80 ring-1 ring-emerald-500/40'
            : isPinned
              ? 'border-blue-500/80 ring-1 ring-blue-500/40'
              : 'border-slate-700/80'
      }`}
    >
      {/* Thẻ <video> LUÔN MOUNT CỐ ĐỊNH TRONG DOM — không bao giờ unmount để không mất luồng WebRTC */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        data-live-video={isLocal ? 'local' : tileKey}
        data-video-active={isVideoVisible ? 'true' : 'false'}
        className={`h-full w-full transition-opacity duration-150 ${
          screenSharing ? 'bg-black object-contain' : objectFit === 'contain' ? 'bg-black object-contain' : 'bg-slate-950 object-cover'
        } ${mirror ? '-scale-x-100' : ''} ${
          isVideoVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Tầng dự phòng khung hình JPEG khi người kia đang Trình chiếu mà WebRTC đang xuyên tường lửa */}
      {showFallbackScreenImage && fallbackScreenFrameUrl && (
        <img
          src={fallbackScreenFrameUrl}
          alt={`Màn hình trình chiếu của ${name}`}
          data-live-screen-fallback={tileKey}
          className="absolute inset-0 h-full w-full bg-black object-contain"
        />
      )}

      {/* Lớp phủ khi chưa có khung hình hiển thị — TUYỆT ĐỐI KHÔNG ĐÈ "Camera đang tắt" KHI screenSharing === true */}
      {!isVideoVisible && !showFallbackScreenImage && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0F1B2E] p-4 text-center select-none">
          {screenSharing ? (
            <>
              <div className="grid size-14 sm:size-16 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/30">
                <LoaderCircle className="size-7 animate-spin" />
              </div>
              {!compact && (
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-white truncate max-w-[240px]">
                    {name} đang trình chiếu
                  </p>
                  <p className="text-[11px] text-emerald-300/90">
                    Đang đồng bộ màn hình trình chiếu...
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      )}

      {/* Nhãn góc trên trái: vai trò + trạng thái trình chiếu / kết nối WebRTC */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-3.5rem)]">
        {role === 'teacher' && (
          <span className="inline-flex items-center rounded-md bg-blue-600/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs backdrop-blur-xs">
            GIẢNG VIÊN
          </span>
        )}
        {screenSharing && (
          <span
            data-testid={`badge-screen-sharing-${tileKey}`}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs backdrop-blur-xs"
          >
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
          className={`absolute top-2.5 right-2.5 z-10 grid size-8 place-items-center rounded-lg border text-white transition cursor-pointer backdrop-blur-xs ${
            isPinned
              ? 'border-blue-400/70 bg-blue-600/90 opacity-100'
              : 'border-white/15 bg-slate-900/70 opacity-85 hover:opacity-100 hover:bg-slate-800/90'
          }`}
        >
          {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
        </button>
      )}

      {/* Thanh tên + chỉ báo Mic & sóng âm góc dưới trái */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 flex items-center justify-between gap-2">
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
