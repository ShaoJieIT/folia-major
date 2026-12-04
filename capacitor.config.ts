import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Folia iOS (Capacitor) 配置
 *
 * 采用「原生壳 + 远程加载」模式：
 * - folia 的飞牛音源依赖 /fnmusic/ 同源反代（192.168.1.24:5666），
 *   file:// 协议下无法工作；
 * - SPA 使用 history 路由，file:// 下刷新/深链会 404；
 * - 远程加载让服务端更新即时生效，无需重发 IPA。
 */
const config: CapacitorConfig = {
  appId: 'top.nianlunjia.folia',
  appName: 'Folia',
  webDir: 'dist',
  server: {
    url: 'https://folia.nianlunjia.top',
    cleartext: true, // 允许 http 局域网调试；生产走 https
  },
  ios: {
    contentInset: 'always',
    // 远程加载跨域导航需要关闭 App Bound Domains 限制
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: '#09090b',
      showSpinner: false,
    },
  },
};

export default config;
