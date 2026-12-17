import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.salarypulse.app',
  appName: 'SalaryPulse',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_salarypulse',
      iconColor: '#10B981',
    },
  },
};

export default config;
