import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
const dir = path => fileURLToPath(new URL(path, import.meta.url))
export default defineConfig({
  root: dir('./'), envDir: false, publicDir: false,
  plugins: [react()],
  server: {
    host: '127.0.0.1', port: 3000, strictPort: true,
    fs: { allow: [dir('./'), dir('../src/components/anamnese/'), dir('../src/lib/clinicDate.js'), dir('../node_modules/')] },
    headers: { 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:3000; form-action 'self'; frame-ancestors 'none'" }
  },
})
