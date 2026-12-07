import { defineConfig } from 'vite'
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, symlinkSync, unlinkSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

// Keep a single local media directory for dev and preview. A detached build can
// be deployed by mounting the same media at /local-media on its static host.
function localAssets() {
  let outDir
  return {
    name: 'train-local-assets',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    writeBundle() {
      const exportsDir = join(outDir, 'exports')
      mkdirSync(exportsDir, { recursive: true })
      copyFileSync('exports/carriage_phase1.glb', join(exportsDir, 'carriage_phase1.glb'))
      cpSync('public/assets', join(outDir, 'assets'), { recursive: true })

      const source = resolve('public/local-media')
      const destination = join(outDir, 'local-media')
      if (!existsSync(source)) return
      const existing = lstatSync(destination, { throwIfNoEntry: false })
      if (existing?.isSymbolicLink()) unlinkSync(destination)
      if (!existing || existing.isSymbolicLink()) symlinkSync(relative(outDir, source), destination, 'junction')
    }
  }
}

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/PresenceLab-Train/' : './',
  plugins: [localAssets()],
  build: {
    copyPublicDir: false,
    rollupOptions: {
      output: { manualChunks: { three: ['three'], react: ['react', 'react-dom', '@react-three/fiber'] } }
    }
  }
}))
