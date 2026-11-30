import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Deployed to GitHub Pages at https://shine-5705.github.io/draftlab/
export default defineConfig({
  base: '/draftlab/',
  plugins: [react()],
})
