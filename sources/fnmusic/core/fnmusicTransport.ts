import type { FoliumSourceError, FoliumSourceErrorCode, FoliumSourceErrorDetails } from '@folia/folium';

// sources/fnmusic/core/fnmusicTransport.ts
// 飞牛音乐 Web 版的请求层：浏览器里没有主进程桥，也不允许设置 Cookie 头，所有请求走同源的 /fnmusic/ 反代
// （nginx 把 /fnmusic/ 转发到用户的 fnOS 音乐服务 {base}/music/api/v1/，并透传 music-token）。
// 与桌面版 client/fnmusicTransport.ts 导出同一组函数，provider 因此可以两边共用。

/** 浏览器端的登录会话，存在 pageStore（localStorage）里，只存 base/token/user，不存明文密码。 */
export interface FnMusicWebSession {
    base: string;
    token: string;
    userId: string | null;
    nickname: string | null;
}

const SESSION_KEY = 'fnmusic-web-session';

/** 每个 core 实例的环境：页面存储与宿主错误工厂，由 core/index.ts 注入。 */
export interface FnMusicWebEnv {
    pageStore(sourceId: string): {
        get(key: string): string | null;
        set(key: string, value: string | null): void;
    };
    error(code: FoliumSourceErrorCode, message: string, details?: FoliumSourceErrorDetails): FoliumSourceError;
}

let env: FnMusicWebEnv | null = null;

/** 由 createSource 连接宿主环境。 */
export const connectFnMusicWebEnv = (next: FnMusicWebEnv): void => {
    env = next;
};

const host = (): FnMusicWebEnv => {
    if (!env) throw new Error('[FnMusic] the web source was not created (createSource)');
    return env;
};

const store = () => host().pageStore('fnmusic');

/** 宿主的 error 工厂。 */
export const fnMusicError = (code: FoliumSourceErrorCode, message: string, cause?: unknown): FoliumSourceError => (
    host().error(code, message, cause === undefined ? undefined : { cause })
);

const text = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

/**
 * 纯 JS SHA-256（UTF-8 → 十六进制）。
 * 不能用 Web Crypto：局域网明文 HTTP（如 http://192.168.1.24:18080）不是安全上下文，
 * crypto.subtle / crypto.randomUUID 在这些页面上根本不存在，会直接抛错让表单显示通用错误。
 * 实现按 FIPS 180-4，支持任意 Unicode 输入（先用 TextEncoder 转 UTF-8 字节）。
 */
const sha256Hex = (input: string): string => {
    const K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const bytes = new TextEncoder().encode(input);
    const bitLen = bytes.length * 8;
    // 填充：0x80 + 若干个 0，直到长度 ≡ 56 (mod 64)，末尾 8 字节是大端 bit 长度
    const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
    dv.setUint32(padded.length - 4, bitLen >>> 0);

    const h = new Uint32Array([
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ]);
    const w = new Uint32Array(64);
    const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < padded.length; off += 64) {
        for (let i = 0; i < 16; i += 1) w[i] = dv.getUint32(off + i * 4);
        for (let i = 16; i < 64; i += 1) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let [a, b, c, d, e, f, g, hh] = h;
        for (let i = 0; i < 64; i += 1) {
            const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            const ch = (e & f) ^ (~e & g);
            const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
            const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const t2 = (S0 + maj) >>> 0;
            hh = g; g = f; f = e; e = (d + t1) >>> 0;
            d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
        h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    return Array.from(h, value => value.toString(16).padStart(8, '0')).join('');
};

/** 生成 32 位十六进制 deviceId，不依赖 randomUUID（非安全上下文不可用）。 */
const randomDeviceId = (): string => {
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
};

/** 读取会话；没有登录返回 null。存储的值都是 JSON 字符串。 */
export const readSession = (): FnMusicWebSession | null => {
    try {
        const raw = store().get(SESSION_KEY);
        if (!raw) return null;
        const session = JSON.parse(raw) as FnMusicWebSession;
        if (!session || typeof session !== 'object' || !text(session.base) || !text(session.token)) return null;
        return session;
    } catch {
        return null;
    }
};

/** 保存会话（不保存密码）。 */
const writeSession = (session: FnMusicWebSession): void => {
    store().set(SESSION_KEY, JSON.stringify(session));
};

/** 清除会话（set null 即删除）。 */
const clearSession = (): void => {
    store().set(SESSION_KEY, null);
};

/** 规范化服务器地址：只接受 http(s)，去掉尾斜杠。 */
const normalizeBase = (base: string): string => {
    const trimmed = text(base).trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(trimmed)) throw fnMusicError('unavailable', '服务器地址必须是 http:// 或 https:// 开头的完整地址');
    return trimmed;
};

/** 编码成传给同源 nginx 的头：nginx 用它决定上游是谁。 */
const BASE_HEADER = 'X-FnMusic-Base';
const TOKEN_HEADER = 'X-FnMusic-Token';

type Envelope = { code?: number | string; msg?: string; data?: unknown };

/** 发一次请求。path 是完整 API 路径（如 /music/api/v1/album/list）。 */
export async function fnmusicRequest(
    path: string,
    params?: Record<string, string | number | boolean | undefined>,
    options?: { method?: 'GET' | 'POST'; body?: Record<string, unknown> },
): Promise<unknown> {
    const session = readSession();
    if (!session) throw fnMusicError('auth-required', '请先登录飞牛音乐');
    const url = new URL(`/fnmusic${path}`, window.location.origin);
    Object.entries(params ?? {}).forEach(([key, value]) => {
        if (value !== undefined) url.searchParams.set(key, String(value));
    });
    const method = options?.method ?? 'GET';
    let response: Response;
    try {
        response = await fetch(url.toString(), {
            method,
            credentials: 'include',
            headers: {
                [BASE_HEADER]: session.base,
                ...(session.token ? { [TOKEN_HEADER]: session.token } : {}),
                ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
            },
            ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
        });
    } catch (cause) {
        throw fnMusicError('network', '连不上飞牛音乐服务器，检查地址与网络', cause);
    }
    if (response.status === 401 || response.status === 403) {
        throw fnMusicError('auth-required', `飞牛音乐登录已失效（HTTP ${response.status}），请重新登录`);
    }
    if (!response.ok) {
        throw fnMusicError('invalid-response', `飞牛音乐 ${path} 请求失败（HTTP ${response.status}）`);
    }
    const raw = await response.json().catch(() => null) as Envelope | null;
    if (!raw || typeof raw !== 'object') throw fnMusicError('invalid-response', `飞牛音乐 ${path} 返回的不是 JSON`);
    const code = Number(raw.code);
    if (!Number.isFinite(code) || (code !== 0 && code !== 200)) {
        const msg = text(raw.msg) || `业务错误(code=${text(raw.code)})`;
        if (code === 120001) throw fnMusicError('auth-required', '账号或密码错误，请核对飞牛音乐账号');
        throw fnMusicError('invalid-response', `飞牛音乐 ${path} 失败：${msg}`);
    }
    return raw.data;
}

/** 播放地址：同源代理的 stream 路由（nginx 透传 Range 与 token）。 */
export async function fnMusicStreamSource(trackId: string): Promise<string> {
    if (!readSession()) throw fnMusicError('auth-required', '请先登录飞牛音乐');
    const url = new URL('/fnmusic/_media/stream', window.location.origin);
    url.searchParams.set('guid', trackId);
    return url.toString();
}

/** 封面地址：同源代理的 cover 路由。 */
export function fnMusicCoverUrl(coverId: string, size = 600): string {
    if (!coverId) return '';
    const url = new URL('/fnmusic/_media/cover', window.location.origin);
    url.searchParams.set('coverId', coverId);
    url.searchParams.set('size', String(size));
    return url.toString();
}

/** Web 版会话状态（provider 的 getLoginStatus / checkLogin 用）。 */
export interface FnMusicBridgeStatus {
    available: boolean;
    configured: boolean;
    authenticated: boolean;
    base: string | null;
    username: string | null;
    userId: string | null;
    nickname: string | null;
}

/** 读登录状态：Web 版直接看本地会话，不请求服务器。 */
export async function fnMusicBridgeStatus(): Promise<FnMusicBridgeStatus | null> {
    const session = readSession();
    if (!session) return null;
    return {
        available: true,
        configured: true,
        authenticated: Boolean(session.token),
        base: session.base,
        username: session.userId,
        userId: session.userId,
        nickname: session.nickname,
    };
}

/** Web 版登录：浏览器 sha256 密码 → 同源代理转发 password-login → 存会话。 */
export async function fnMusicLogin(config: { base: string; username: string; password: string }): Promise<{ user: unknown }> {
    const base = normalizeBase(config.base);
    if (!text(config.username) || !text(config.password)) {
        throw fnMusicError('auth-required', '请填写账号和密码');
    }
    // 纯 JS sha256：局域网明文 HTTP 下 crypto.subtle 不存在，不能用
    const password = sha256Hex(config.password);
    const deviceId = readSession()?.userId ?? randomDeviceId();

    const url = new URL('/fnmusic/_auth/login', window.location.origin);
    let response: Response;
    try {
        response = await fetch(url.toString(), {
            method: 'POST',
            credentials: 'include',
            headers: { [BASE_HEADER]: base, 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: config.username, password, deviceId }),
        });
    } catch (cause) {
        throw fnMusicError('network', '连不上飞牛音乐服务器，检查地址与网络', cause);
    }
    if (!response.ok) throw fnMusicError('invalid-response', `登录失败（HTTP ${response.status}）`);
    const raw = await response.json().catch(() => null) as Envelope | null;
    const code = Number(raw?.code);
    if (raw && (code === 0 || code === 200)) {
        const data = raw.data as { userToken?: unknown; user?: Record<string, unknown> } | undefined;
        const token = text(data?.userToken);
        if (!token) throw fnMusicError('invalid-response', '登录响应缺少 userToken');
        const user = data?.user ?? {};
        writeSession({
            base,
            token,
            userId: text(user.guid ?? user.id) || null,
            nickname: text(user.name ?? user.nickname) || null,
        });
        return { user };
    }
    const msg = text(raw?.msg);
    if (code === 120001) throw fnMusicError('auth-required', '账号或密码错误，请核对飞牛音乐账号');
    throw fnMusicError('invalid-response', msg || `登录失败（code=${text(raw?.code)}）`);
}

/** 登出：清本地会话。 */
export async function fnMusicLogout(): Promise<void> {
    clearSession();
}
