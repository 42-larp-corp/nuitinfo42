// État partagé : les repères « épinglés » par les visiteurs, depuis curl OU depuis le site.
// Un visiteur (identifié par son adresse IP, gardée hachée) épingle ou désépingle : c'est un
// interrupteur, pas un compteur. Gardé en mémoire et recopié dans un fichier temporaire
// (survit à un redémarrage du conteneur, mais pas à sa recréation : c'est voulu, c'est une démo).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const FICHIER = process.env.ETAT_FILE ?? join(tmpdir(), 'humanity-2046-epingles.json')

// id du repère → liste des visiteurs (empreintes) qui l'ont épinglé
const epingles: Record<string, string[]> = charger()

function charger(): Record<string, string[]> {
  try {
    const brut = JSON.parse(readFileSync(FICHIER, 'utf8')) as Record<string, unknown>
    const propre: Record<string, string[]> = {}
    for (const [id, liste] of Object.entries(brut)) {
      if (Array.isArray(liste)) propre[id] = liste.filter((x): x is string => typeof x === 'string')
    }
    return propre
  } catch {
    return {}
  }
}

function sauver(): void {
  try {
    writeFileSync(FICHIER, JSON.stringify(epingles))
  } catch (err) {
    console.error('Sauvegarde de l’état impossible :', err)
  }
}

// Empreinte anonyme du visiteur (l'adresse IP elle-même n'est jamais stockée)
export const empreinte = (adresse: string): string =>
  createHash('sha256').update(`humanity-2046:${adresse}`).digest('hex').slice(0, 16)

// Bascule : épingle si ce visiteur ne l'avait pas fait, sinon retire son épingle.
export function basculer(id: string, client: string): { actif: boolean; total: number } {
  const liste = (epingles[id] ??= [])
  const i = liste.indexOf(client)
  if (i >= 0) liste.splice(i, 1)
  else liste.push(client)
  sauver()
  return { actif: i < 0, total: liste.length }
}

export function lireVotes(): Record<string, number> {
  const comptes: Record<string, number> = {}
  for (const [id, liste] of Object.entries(epingles)) if (liste.length > 0) comptes[id] = liste.length
  return comptes
}

export const mesEpingles = (client: string): string[] =>
  Object.entries(epingles).filter(([, l]) => l.includes(client)).map(([id]) => id)
