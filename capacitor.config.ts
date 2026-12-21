import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ng.projectsignal.app',
  appName: 'Project Signal',
  webDir: 'dist',
  backgroundColor: '#102f2d',
  server: { hostname: 'localhost', androidScheme: 'https' },
  android: {
    allowMixedContent: false,
  },
};

export default config;
