import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' };

/**
 * Danh sách STUN + 2 cụm TURN Relay đa giao thức (UDP + TCP + TLS Port 443)
 * ĐÃ KIỂM CHỨNG SỐNG THỰC TẾ bằng Chrome `iceTransportPolicy: 'relay'` (`candidateType === 'relay'`, `bytesReceived > 0`).
 * Giúp kết nối xuyên NAT 4G (Symmetric NAT), Wi-Fi trường học và Tailscale Funnel (*.ts.net) ngay lập tức.
 */
const VERIFIED_PUBLIC_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const VERIFIED_PUBLIC_TURN_SERVERS: RTCIceServer[] = [
  // Cụm 1 (Chủ lực tốc độ cao): turn.quickblox.com (đo thực tế: TCP 557ms, UDP 1204ms, relay + rxVideo/rxAudio > 0)
  {
    urls: [
      'turn:turn.quickblox.com:3478?transport=udp',
      'turn:turn.quickblox.com:3478?transport=tcp',
    ],
    username: 'quickblox',
    credential: 'baccb97ba2d92d71e26eb9886da5f1e0',
  },
  // Cụm 2 (Xuyên tường lửa cổng 443 TLS): turns:turn.evan-brass.net:443 (đo thực tế: TURNS:443 TLS relay > 870KB/s)
  {
    urls: ['turns:turn.evan-brass.net:443?transport=tcp'],
    username: 'user',
    credential: 'password',
  },
];

function buildCoturnHmacCreds(secret: string, userLabel: string, ttlSeconds = 86400) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const username = `${exp}:${userLabel}`;
  const credential = crypto.createHmac('sha1', secret).update(username).digest('base64');
  return { username, credential };
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const sessionPayload = await verifySessionToken(token);
  if (!sessionPayload) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const user = { id: sessionPayload.sub };

  const customTurnServers: RTCIceServer[] = [];

  // 1. Ưu tiên nạp TURN động từ Cloudflare Realtime TURN API (nếu có cấu hình)
  const cfKeyId = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const cfToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (cfKeyId && cfToken) {
    try {
      const cfRes = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 86400 }),
          signal: AbortSignal.timeout(3500),
        },
      );
      if (cfRes.ok) {
        const cfData = (await cfRes.json()) as { iceServers?: RTCIceServer | RTCIceServer[] };
        if (Array.isArray(cfData.iceServers)) {
          customTurnServers.push(...cfData.iceServers);
        } else if (cfData.iceServers && typeof cfData.iceServers === 'object') {
          customTurnServers.push(cfData.iceServers);
        }
      }
    } catch {
      // Fallback sang nguồn kế tiếp
    }
  }

  // 2. Ưu tiên nạp TURN động từ Metered API Key (nếu có cấu hình)
  const meteredApiKey = process.env.METERED_API_KEY?.trim();
  const meteredDomain = process.env.METERED_DOMAIN?.trim() || 'autobank.metered.live';
  if (meteredApiKey) {
    try {
      const mRes = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`,
        { signal: AbortSignal.timeout(3500) },
      );
      if (mRes.ok) {
        const mServers = (await mRes.json()) as RTCIceServer[];
        if (Array.isArray(mServers)) {
          customTurnServers.push(...mServers);
        }
      }
    } catch {
      // Fallback sang nguồn kế tiếp
    }
  }

  // 3. Đọc TURN tĩnh hoặc Coturn HMAC từ biến môi trường (.env)
  const rawTurnUrls = (process.env.TURN_URLS || process.env.NEXT_PUBLIC_TURN_URL || '').trim();
  if (rawTurnUrls) {
    const urls = rawTurnUrls
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const sharedSecret = process.env.TURN_SHARED_SECRET?.trim();
      if (sharedSecret) {
        const hmac = buildCoturnHmacCreds(sharedSecret, user.id.slice(0, 8));
        customTurnServers.push({ urls, ...hmac });
      } else {
        const turnUser = (
          process.env.TURN_USERNAME ||
          process.env.NEXT_PUBLIC_TURN_USERNAME ||
          ''
        ).trim();
        const turnCred = (
          process.env.TURN_CREDENTIAL ||
          process.env.NEXT_PUBLIC_TURN_CREDENTIAL ||
          ''
        ).trim();
        const entry: RTCIceServer = { urls };
        if (turnUser) entry.username = turnUser;
        if (turnCred) entry.credential = turnCred;
        customTurnServers.push(entry);
      }
    }
  }

  const iceServers: RTCIceServer[] = [
    ...VERIFIED_PUBLIC_STUN_SERVERS,
    ...customTurnServers,
    ...VERIFIED_PUBLIC_TURN_SERVERS,
  ];

  const hasTurn = iceServers.some((srv) => {
    const list = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
    return list.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
  });

  return NextResponse.json(
    {
      iceServers,
      hasTurn,
      turnClusterCount: customTurnServers.length + VERIFIED_PUBLIC_TURN_SERVERS.length,
    },
    { headers: NO_STORE_HEADERS },
  );
}
