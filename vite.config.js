import { defineConfig } from 'vite'
import { update } from './scripts/update.mjs'

// While the site is being served from this computer, refresh live.json on start and every 30 minutes.
const autoUpdate = server => {
  const run = () => update(m => server.config.logger.info(m)).catch(e => server.config.logger.warn('update failed: ' + e.message))
  run(); const t = setInterval(run, 30 * 60e3); server.httpServer?.on('close', () => clearInterval(t))
}
export default defineConfig({
  base: './',
  plugins: [{ name: 'auto-update', configureServer: autoUpdate }],
  server: { watch: { ignored: ['**/public/live.json*'] } },
})
