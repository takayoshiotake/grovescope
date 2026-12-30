import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const roadmap = readFileSync('docs/grovescope-history.canvas', 'utf8')

export default defineConfig({
  define: {
    __CHECK__: JSON.stringify(readFileSync('public/release-check.canvas', 'utf8')),
    __GANTT__: JSON.stringify(readFileSync('public/gantt-plan.canvas', 'utf8')),
    __ROADMAP__: JSON.stringify(roadmap),
  },
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'publish-development-map',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'grovescope-history.canvas', source: roadmap })
      },
    },
  ],
})
