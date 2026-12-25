# Dans le vert

Petit jeu web en français : 20 ans pour rembourser des panneaux solaires et une batterie, ou pas.
Tu choisis une famille, puis l'heure de chaque appareil, avec de vraies heures creuses et de vrais prix.
Site statique (Vite, TypeScript), sans serveur ni compte.

```bash
npm install
npm run dev       # jeu en local
npm test          # moteur, événements, phrases, stratégies
npm run simuler   # compare les stratégies
npm run build
```

- `src/donnees.ts` : les chiffres réels, avec source et date
- `src/moteur/` : le calcul, sans affichage
- `src/scene/`, `src/ui/`, `src/fin/` : l'affichage
- [docs/CONCEPTION.md](docs/CONCEPTION.md) : règles du jeu ; [docs/SOURCES.md](docs/SOURCES.md) : sources et ce qui reste à vérifier

Ce jeu simplifie la réalité. Ce n'est pas un conseil financier.
