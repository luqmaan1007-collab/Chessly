
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  plugins: {
    SocialLogin: {
      providers: {
        google: true,
        facebook: false,
        apple: false,
        twitter: false,
      },
      logLevel: 1,
    },
  },  },
  appId: 'com.chessly.app',
  appName: 'Chessly',
  webDir: 'dist',
  bundledWebRuntime: false
};

export default config;
