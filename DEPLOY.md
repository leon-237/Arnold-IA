# Déploiement, abonnements et budget

## 1. Variables d'environnement (Vercel → Settings → Environment Variables)

| Variable | Rôle |
|---|---|
| `ANTHROPIC_KEY` | Clé API Anthropic (serveur uniquement, jamais `VITE_…`) |
| `ALLOWED_ORIGIN` | Seul site autorisé à appeler l'API, ex. `https://ton-domaine.fr` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Stockage des abonnements et quotas (obligatoire) |
| `CAMPAY_USERNAME` / `CAMPAY_PASSWORD` | Identifiants API Campay (dashboard Campay) |
| `CAMPAY_BASE_URL` | `https://demo.campay.net` en test, `https://www.campay.net` en production |
| `CAMPAY_CURRENCY` | Défaut `XAF` |
| `CAMPAY_AUTH_SCHEME` | Défaut `Token` — à confirmer avec la doc Campay |
| `ADMIN_TOKEN` | Jeton pour les analyses automatiques par championnat |
| `LIMIT_AUTO_PER_LEAGUE` | Analyses automatiques par grand championnat et par jour (défaut 4) |
| `LIMIT_GLOBAL_PER_DAY` | Plafond budgétaire quotidien, tout le site (défaut 100 000) |
| `CLAUDE_MODEL` | Optionnel, défaut `claude-haiku-4-5-20251001` |

Sans Upstash, le serveur répond 503 : il ne sert rien plutôt que de laisser l'accès sans limite.

## 2. Offres et quotas (`lib/plans.js`)

Chaque offre a **une seule réserve** qui compte **toutes** les analyses (réelles et FC) pendant la durée de l'abonnement.

| Offre | Durée | Prix (XAF) | Réserve |
|---|---|---|---|
| Hebdomadaire | 7 jours | 1 000 | 3 000 |
| Mensuel | 30 jours | 3 000 | 12 000 |
| Annuel | 365 jours | 25 000 | 45 000 |

Prix et réserve annuelle sont des propositions à confirmer. Le plafond quotidien (`LIMIT_GLOBAL_PER_DAY`) ne doit jamais être inférieur à la somme des réserves actives, sinon il bloque des abonnés.

## 3. Mobile Money (Campay)

- Flux : le client choisit une offre et son numéro → `POST /api/subscribe` demande le paiement sur le téléphone → le client interroge `GET /api/payment-status` → le serveur vérifie le statut **auprès de Campay** et crée le code d'abonnement.
- Le montant est vérifié : un paiement inférieur au prix ne donne pas d'abonnement.
- **Points à vérifier avant la mise en production** : les chemins (`/token/`, `/collect/`, `/api/utilities/transaction/{ref}/`) et le schéma d'authentification ont été repris d'un SDK communautaire (campay-go-sdk v0.0.16), pas de la documentation officielle. Teste d'abord sur `demo.campay.net`.
- Un webhook Campay serait plus propre que l'interrogation, mais demande une URL publique et la clé de signature.

## 4. Clé API Anthropic

- Clé **dédiée** à ce projet, avec une **limite de dépense mensuelle** dans la console Anthropic.
- Ne jamais la mettre dans `src/` ni dans une variable `VITE_*`.

## 5. Domaine et hébergement

- Domaine chez un registraire (OVH, Gandi, Namecheap…), relié au projet Vercel, puis mis dans `ALLOWED_ORIGIN`.
- **Vercel Hobby** est réservé à un usage non commercial. Une app vendue demande le plan **Pro** (vérifie le tarif actuel).
- **Upstash** : le plan gratuit suffit pour démarrer.

## 6. Limites connues

- L'abonnement est identifié par un code secret stocké sur l'appareil (pas de compte utilisateur). Perdre le code = repayer.
- Le paiement reste « en attente » si le client ne valide pas dans les ~3 minutes : il faudra relancer la vérification plus tard.
- Les analyses réelles ne sont pas encore réactivées dans l'interface : elles compteront dans la même réserve quand elles le seront.
