# Déploiement, clés et budget

## 1. Variables d'environnement (Vercel → Settings → Environment Variables)

| Variable | Rôle | Exemple |
|---|---|---|
| `ANTHROPIC_KEY` | Clé API (serveur uniquement, jamais `VITE_…`) | `sk-ant-…` |
| `ALLOWED_ORIGIN` | Seul site autorisé à appeler `/api/arnold` | `https://ton-domaine.fr` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Compteurs de quotas partagés (obligatoire) | depuis upstash.com |
| `ADMIN_TOKEN` | Jeton pour les analyses automatiques de championnat | chaîne aléatoire longue |
| `LIMIT_FC_PER_IP_PER_DAY` | Analyses FC par visiteur et par jour (défaut 3) | `3` |
| `LIMIT_AUTO_PER_LEAGUE` | Analyses automatiques par grand championnat et par jour (défaut 4) | `4` |
| `LIMIT_GLOBAL_PER_DAY` | Plafond d'appels IA par jour, tout le site (défaut 150) | `150` |
| `CLAUDE_MODEL` | Modèle (optionnel) | `claude-haiku-4-5-20251001` |

Sans `UPSTASH_*`, le proxy répond 503 : il refuse plutôt que d'appeler l'API sans limite.

## 2. Clé API

- Crée une clé **dédiée à ce projet** dans la console Anthropic (un workspace séparé si possible).
- Dans la console, fixe une **limite de dépense mensuelle** (ex. 50 €). Si elle est atteinte, les appels échouent : c'est la sécurité ultime.
- Ne mets jamais la clé dans `src/` ni dans une variable `VITE_*` : elle serait visible par tout visiteur.

## 3. Nom de domaine

- Achète-le chez un registraire (OVH, Gandi, Namecheap…). Un `.fr` ou `.com` coûte en général quelques euros à une dizaine d'euros par an (vérifie le prix au moment de l'achat).
- Relie-le au projet Vercel (Settings → Domains), puis mets son URL dans `ALLOWED_ORIGIN`.

## 4. Hébergement

- **Vercel Hobby** est gratuit mais réservé à un usage non commercial. Si l'app est vendue ou monétisée, il faut le plan **Pro** (payant, facturé en dollars, vérifie le tarif actuel).
- **Upstash Redis** : le plan gratuit suffit pour démarrer.

## 5. Budget indicatif de 100 €

| Poste | Estimation | Remarque |
|---|---|---|
| Nom de domaine | ~10–15 €/an | selon extension |
| Vercel Pro (si commercial) | à vérifier | sinon 0 € en Hobby |
| Upstash | 0 € | plan gratuit |
| Crédits API Anthropic | le reste (~50–70 €) | limité par la limite de dépense |
| Réserve | ~10 € | imprévus |

Coût maximal d'une journée = `LIMIT_GLOBAL_PER_DAY` × coût d'une analyse. Calcule-le avec la grille tarifaire Anthropic actuelle et règle `LIMIT_GLOBAL_PER_DAY` en conséquence.

## 6. Limites connues

- Le quota est par **IP** : un visiteur peut changer d'IP. Pour une vraie limite par utilisateur, il faudra une authentification.
- Les analyses automatiques par championnat (4 max) sont gérées côté serveur (`kind: "auto-league"`, jeton admin), mais l'app ne les déclenche pas encore : il n'existe pas de fonction d'analyse automatique dans le code actuel.
