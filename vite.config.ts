import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: {
    port: 4173, 
    host: true, // Ensures the server listens on all IPs (0.0.0.0)
    allowedHosts: [
      'documed-gzgfftgqbrb6gsae.israelcentral-01.azurewebsites.net'
    ]
  }
})