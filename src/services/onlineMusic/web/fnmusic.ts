import source from 'virtual:folia-source/fnmusic';
import { createSource } from '../../../../sources/fnmusic/core';
import { registerFoliumWebSource } from './foliumWebSource';

// src/services/onlineMusic/web/fnmusic.ts
// 飞牛音乐在 Web 版的注册：用 sources/fnmusic/core 的 createSource，env 由 foliumWebSource 拼好（含 pageStore 与
// error 工厂，core 的 transport 据此读写会话）。请求走同源 /fnmusic/ 反代到用户的 fnOS 音乐服务。

/** Registers the source on the web; hands back its host ids. */
export const registerWebSource = (): string[] => registerFoliumWebSource({
    package: source,
    create: env => createSource(env),
});
