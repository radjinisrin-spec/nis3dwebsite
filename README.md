# nis3dwebsite : créer des sites web 3D immersifs, étape par étape

Un plugin pour Claude Code. Tu lui décris le site à créer (le client, ce que tu veux, tes inspirations) et il
t'accompagne étape par étape jusqu'au site en ligne :

0. vérification de ta machine
1. le brief
2. l'analyse de tes inspirations
3. la direction artistique (tu valides avant qu'il construise)
4. l'histoire, les chapitres et la construction (Three.js + GSAP + Lenis, FR/EN)
5. la vérification visuelle : captures, tests de vitesse, tests sur mobile
6. la livraison (GitHub + Netlify)

Le plugin contient aussi les 26 skills spécialisés dont la méthode a besoin (Three.js, GSAP, design, qualité web).
Tu n'as rien d'autre à installer côté skills.

## Installation (5 minutes)

### 1. Ce qu'il te faut

- **Claude Code** installé et connecté (https://claude.com/claude-code), dans un terminal ou dans VS Code.
- **Git** et **Python 3.11 ou plus récent**.

### 2. Installer le plugin

Dans Claude Code, tape ces deux commandes :

```
/plugin marketplace add radjinisrin-spec/nis3dwebsite
/plugin install nis3dwebsite@nis-studio
```

Choisis la portée « user » (pour tous tes projets) quand Claude Code te le demande, puis tape `/reload-plugins`
ou redémarre Claude Code.

Autre méthode, en dehors de Claude Code (dans un terminal, Node.js requis) :

```bash
npx skills add https://github.com/radjinisrin-spec/nis3dwebsite
```

Sélectionne **tous** les skills de la liste : `nis3dwebsite` a besoin des autres pour fonctionner.

### 3. Les outils de test (une seule fois)

```bash
python -m pip install playwright pillow imageio-ffmpeg
python -m playwright install chromium
```

Au premier usage, le skill vérifie tout seul ta machine et te dit ce qui manque.

## Utilisation

Ouvre un dossier vide pour ton projet dans Claude Code, puis écris simplement par exemple :

> Je veux créer un site 3D immersif pour un studio de céramique à Lyon. Voici leur site actuel : … et mes
> inspirations : …

Le skill se déclenche tout seul. Tu peux aussi l'appeler directement avec `/nis3dwebsite:nis3dwebsite`.
Il te pose ses questions en un seul message, puis avance étape par étape et s'arrête pour ton accord aux moments
clés. Pour aller vite : « fais une V1 directement ».

## Mettre à jour

```
/plugin marketplace update nis-studio
```

## Licences

Le skill `nis3dwebsite` est libre d'usage pour créer des sites ; il n'a pas encore de licence open source. Les skills tiers inclus restent sous leurs propres licences
(MIT / Apache 2.0) : voir [THIRD_PARTY.md](THIRD_PARTY.md).
