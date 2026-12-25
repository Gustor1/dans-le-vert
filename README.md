# Dans le vert

Petit jeu web en français : 20 ans pour rembourser des panneaux solaires et une batterie, ou pas.
Site statique (Vite, TypeScript), sans serveur, sans compte, sans IA.

```bash
npm install
npm run dev       # jeu en local (?etape=3 pour la partie complète en cours)
npm test          # moteur, événements, phrases
npm run simuler   # compare les stratégies
npm run build
```

- `src/donnees.ts` : tous les chiffres réels, avec source et date
- `src/moteur/` : calcul, sans affichage
- `src/scene/`, `src/ui/`, `src/fin/` : affichage
- `docs/CONCEPTION.md`, `docs/SOURCES.md` : règles du jeu et sources

Ce jeu simplifie la réalité. Ce n'est pas un conseil financier.
