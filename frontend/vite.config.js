import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const addConnectionOrigins = (sources, value) => {
  if (!value || value.startsWith('/')) return;
  try {
    const url = new URL(value);
    sources.add(url.origin);
    if (url.protocol === 'http:') sources.add(`ws://${url.host}`);
    if (url.protocol === 'https:') sources.add(`wss://${url.host}`);
  } catch {}
};

const createCspPlugin = (env) => ({
  name: 'cropbridge-csp',
  transformIndexHtml(html) {
    const connectSources = new Set(["'self'"]);
    addConnectionOrigins(connectSources, env.VITE_API_BASE_URL);
    addConnectionOrigins(connectSources, env.VITE_SOCKET_URL);

    const policy = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data: https://res.cloudinary.com",
      "font-src 'self' https://fonts.gstatic.com",
      `connect-src ${[...connectSources].join(' ')}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');

    return html.replace(
      '</head>',
      `    <meta http-equiv="Content-Security-Policy" content="${policy}" />\n  </head>`
    );
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss(), createCspPlugin(env)],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
        '/uploads': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
        '/socket.io': {
          target: 'http://localhost:5000',
          ws: true,
        },
      },
    },
  };
});
