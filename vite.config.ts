import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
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
