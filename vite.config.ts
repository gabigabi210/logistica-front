import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// No desenvolvimento o front chama /api/<serviço> e o Vite repassa para o serviço local
// (portas do docker compose da Logística). Assim não há CORS no navegador.
const destino = (porta: number) => ({
  target: `http://127.0.0.1:${porta}`,
  changeOrigin: true,
  rewrite: (caminho: string) => caminho.replace(/^\/api\/[a-z]+/, ''),
})

const proxy = {
  '/api/frota': destino(8010),
  '/api/tracking': destino(8011),
  '/api/despacho': destino(8012),
}

export default defineConfig({
  plugins: [react()],
  // A Identidade só aceita voltar para http://localhost:5173/oauth/callback: a porta é fixa.
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}', 'src/vite-env.d.ts'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 75, statements: 75, functions: 75, branches: 75 },
    },
  },
})
