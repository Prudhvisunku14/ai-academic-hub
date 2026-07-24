import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      // Allow all hosts during development to support ngrok tunnels
      ...(isDev && {
        allowedHosts: true,
      }),
    },
  };
});

