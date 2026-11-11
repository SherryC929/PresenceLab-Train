import {defineConfig} from 'vite'
import {copyFileSync, mkdirSync} from 'node:fs'
// Serve the existing export directly in development; copy it once for portable builds.
export default defineConfig({plugins:[{name:'train-export', closeBundle(){mkdirSync('dist/exports',{recursive:true});copyFileSync('exports/carriage_phase1.glb','dist/exports/carriage_phase1.glb')}}],build:{rollupOptions:{output:{manualChunks:{three:['three'],react:['react','react-dom','@react-three/fiber']}}}}})
