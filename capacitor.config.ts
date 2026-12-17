import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.salarypulse.app',
  appName: 'MoneyNest',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_moneynest',
      iconColor: '#10B981',
    },
  },
};

export default config;
