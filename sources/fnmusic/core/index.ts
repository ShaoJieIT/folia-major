import type { FoliumSourceDef } from '@folia/folium';
import { connectFnMusicWebEnv, type FnMusicWebEnv } from './fnmusicTransport';
import { createFnMusicSource, type FnMusicSourceEnv } from './fnmusicProvider';

// sources/fnmusic/core/index.ts
// 飞牛音乐音源的 core：createSource(env) 交回音源定义。桌面版模组的 client 和网页版 web/fnmusic.ts 都用它。
// core 的 provider 与桌面版 client/fnmusicProvider.ts 是同一份逻辑，唯一差别在 transport：
// 桌面走主进程 RPC，网页走同源 /fnmusic/ 反代（浏览器里设不了 Cookie 头，也没法跨域读 NAS）。

export type { FnMusicSourceEnv } from './fnmusicProvider';
export type { FnMusicWebEnv, FnMusicBridgeStatus, FnMusicWebSession } from './fnmusicTransport';

/** createSource 的环境：桌面的 client env，网页版再带 pageStore/error 给 transport。 */
export type FnMusicCoreEnv = FnMusicSourceEnv & Partial<FnMusicWebEnv>;

/** 创建音源定义。 */
export const createSource = (env: FnMusicCoreEnv): FoliumSourceDef => {
    if (env.pageStore && env.error) {
        connectFnMusicWebEnv({ pageStore: env.pageStore, error: env.error });
    }
    return createFnMusicSource(env);
};
