import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { publicEvidence } from './server/public-evidence.ts'

export default defineConfig({
  base: './',
  plugins: [react(), publicEvidence(fileURLToPath(new URL('.', import.meta.url)))],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.trustai/**', '**/server/**', '**/experiments/public-capture.json'] },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'fluent-ui', test: /node_modules\/@(?:fluentui|griffel)\// }],
        },
      },
    },
  },
})
