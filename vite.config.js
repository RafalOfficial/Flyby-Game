import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
const dependencies = ['three', '@fontsource-variable/inter', '@fontsource/barlow-condensed']
  .map((mod) => mod + '\n\n' + readFileSync('node_modules/' + mod + '/LICENSE', 'utf8'))
  .join('\n\n')
const credits = 'Flyby — Solara Coast\n\n' + readFileSync('LICENSE', 'utf8') + '\n' + dependencies
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'dependency-notices',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'credits.txt', source: credits })
      },
    },
  ],
  build: {
    target: 'es2022',
    assetsInlineLimit: 70000,
    chunkSizeWarningLimit: 900,
  },
})
