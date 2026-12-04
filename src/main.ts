import { handle } from './app'

// Serveur Bun, lancé par le Dockerfile : `bun run src/main.ts`
// - navigateur  → le site (HTML)
// - curl & co   → la version terminal (texte, 80 colonnes)
// Les deux viennent des mêmes données : contenu/*.json + data/*.json (voir src/donnees.ts).

const PORT = Number(process.env.PORT ?? 3000)

const server = Bun.serve({
  port: PORT,
  fetch: (req, serveur) => handle(req, serveur.requestIP(req)?.address),
})

console.log(`Server running at ${server.url}`)
