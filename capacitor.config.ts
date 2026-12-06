
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  plugins: {
    FirebaseAuthentication: {
      authDomain: 'chey-c2f06.firebaseapp.com',
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
  appId: 'com.chessly.app',
  appName: 'Chessly',
  webDir: 'dist',
  bundledWebRuntime: false
};

export default config;
