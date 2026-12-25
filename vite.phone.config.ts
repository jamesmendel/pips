import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Serves the finished app to phones on the same network: npm run phone */
export default defineConfig({
  preview: {
    host: '0.0.0.0',
    port: 4443,
    strictPort: true,
    https: { key: readFileSync('.cert/key.pem'), cert: readFileSync('.cert/cert.pem') },
  },
});
