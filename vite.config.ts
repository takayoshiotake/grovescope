import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const check = readFileSync('examples/release-check.canvas', 'utf8')
const gantt = readFileSync('examples/gantt-plan.canvas', 'utf8')
const roadmap = readFileSync('docs/grovescope-history.canvas', 'utf8')

export default defineConfig({
  define: {
    __CHECK__: JSON.stringify(check),
    __GANTT__: JSON.stringify(gantt),
    __ROADMAP__: JSON.stringify(roadmap),
  },
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'publish-canvases',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'release-check.canvas', source: check })
        this.emitFile({ type: 'asset', fileName: 'gantt-plan.canvas', source: gantt })
        this.emitFile({ type: 'asset', fileName: 'grovescope-history.canvas', source: roadmap })
      },
    },
  ],
})
