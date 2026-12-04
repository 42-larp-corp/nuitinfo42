# Équipe 42 — La Nuit de l'Info 2026

Application web construite en une nuit, du **3 décembre 2026 16h39** au **4 décembre 2026 08h01**.

## Défi Decathlon — La Description Produit Caméléon

Les données produits (`data/velo.json`, `data/chaussettes.json`) sont servies par l'API,
et l'interface adapte la description au produit choisi.
Pour ajouter un équipement : déposer un `.json` dans `data/`, il apparaît automatiquement.

Lien du défi : https://www.nuitdelinfo.com/defis/01a1d3ab-7a58-7620-8e3b-b460b643ae18

## Stack

- [Bun](https://bun.sh/) : serveur, bundling du front, TypeScript, sans build ni dépendance runtime
- HTML + TypeScript + CSS
- Docker (`oven/bun`)
- GitHub Actions (CI : typecheck)

## Démarrer

```bash
bun install
bun run dev        # http://localhost:3000 (rechargement à chaud)
```

Autres commandes :

```bash
bun run start      # comme en production
bun run typecheck  # vérification TypeScript
bun run format     # formater avec Prettier
```

## Structure

```
.
├── index.html        # page (Bun bundle le TS/CSS référencés)
├── src/
│   ├── main.ts       # serveur Bun (point d'entrée du Dockerfile) : routes
│   ├── cli.ts        # choix de l'écran texte, vote par curl, animation ?anim
│   ├── terminal.ts   # rendu texte/ANSI sur 80 colonnes
│   ├── etat.ts       # état partagé : les notes (curl + site web)
│   ├── donnees.ts    # lecture de data/*.json
│   ├── client.ts     # code navigateur
│   └── style.css
├── data/             # produits en JSON (1 fichier = 1 produit)
├── public/           # favicon, icônes
└── Dockerfile
```

## Version terminal (curl)

Le même serveur détecte le client : un navigateur reçoit le site, `curl` reçoit une version texte
(UTF-8, 80 colonnes, couleurs ANSI, aucune balise HTML).

| Palier         | Commande                                                         |
| -------------- | ---------------------------------------------------------------- |
| Accueil        | `curl https://nuitinfo.exelo.dev`                                |
| Parcours       | `/velo`, `/chaussettes`, `/velo/details`, `/velo/entretien`, `/velo/avis`, `/comparer` |
| Interaction    | `curl -d note=5 https://nuitinfo.exelo.dev/velo/avis`            |
| Panache        | couleurs, tableaux, histogramme, dessins ASCII, `?anim`          |

```bash
curl https://nuitinfo.exelo.dev                              # accueil
curl https://nuitinfo.exelo.dev/velo                         # fiche
curl -d "note=4&commentaire=Top" https://nuitinfo.exelo.dev/velo/avis   # voter
curl "https://nuitinfo.exelo.dev/velo/details?anim"          # apparition animée (6 s max)
curl "https://nuitinfo.exelo.dev/?plain"                     # sans couleurs
curl "https://nuitinfo.exelo.dev/?format=html"               # forcer le HTML
```

L'action `POST .../avis` modifie l'état : la note apparaît dans `/velo/avis` côté terminal
**et** sur la fiche du site (section « Avis », rafraîchie toutes les 5 s). Le vote fonctionne aussi
en JSON (`-H 'Content-Type: application/json' -d '{"note":5}'`) ou avec juste `-d 5`.
Les notes sont gardées en mémoire et recopiées dans `/tmp/equipe42-etat.json` (variable `ETAT_FILE`).

## Images de la frise

```bash
bun add -d sharp && node scripts/fetch-images.mjs
```

Le script remplit `public/images/timeline/` et `src/data/timeline-image-sizes.json`. Une carte
n'affiche une image que si son fichier est présent. Crédits : `/credits` et `docs/CREDITS.md`.

## Guide produit et comparatif

- `/frise/velo/guide`, `/frise/chaussettes/guide` (`?niveau=debutant|regulier|expert`) : profil technique ou simple,
  taille, accessoires, mise en situation, durée de vie, modes de lecture. Règles écrites par l'équipe, pas une IA.
- `/comparer` : tableau des produits.

## API

- `GET /api/status`
- `GET /api/produits` : liste des produits
- `GET /api/produits/:id` : fiche complète (ex. `velo`)
- `GET /api/produits/:id/avis` : statistiques d'avis ; `POST` avec `{"note":5,"commentaire":"..."}` pour voter

## Docker

```bash
docker build -t equipe-42 .
docker run --rm -p 3000:3000 equipe-42
```

## Notes

- Ne jamais commiter `.env` (voir `.env.example`).
- Commits fréquents recommandés (défi TPS / qualité).
- 42 

## Usage de l'IA

- Claude pour le TypeScript et l'html/css
- Image

## Difficulté rencontré
- Setup bun pour et l'hebergement
- DOCKER

## Choix Artistique

Nous avons décidé de fusionner le challenge Curl et le challenge Décathlon afin d’innover et de proposer une expérience unique permettant 
de découvrir vos produits grâce à des terminaux interactifs.

De plus, nous avons veillé à ce que les descriptions des produits directement sur le site soient les plus détaillées possible. C’est pourquoi 
nous avons choisi de créer des sous-catégories en fonction du niveau de pratique : Débutant, Régulier et Expert.

Enfin, les autres boutons ont été conçus pour favoriser l’accessibilité et permettre à tous les utilisateurs de profiter pleinement de l’expérience.