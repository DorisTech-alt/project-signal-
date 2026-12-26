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
  plugins: {
    SystemBars: {
      // The app top bar is a light surface in both themes, so the status bar
      // must always draw dark icons ('LIGHT' style = dark icons on light bars).
      // DEFAULT would follow the device theme and leave light icons on the
      // light top bar inside the app.
      style: 'LIGHT',
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
