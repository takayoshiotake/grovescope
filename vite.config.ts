import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  define: {
    __CHECK__: JSON.stringify(readFileSync('public/release-check.canvas', 'utf8')),
    __GANTT__: JSON.stringify(readFileSync('public/gantt-plan.canvas', 'utf8')),
    __ROADMAP__: JSON.stringify(readFileSync('public/grovescope-history.canvas', 'utf8')),
  },
  base: './',
  plugins: [viteSingleFile()],
})
