[English](README.md) | [简体中文](README.zh-CN.md) | **Français (Canada)**

# GPTree SillyTavern Proxy

Adapte les appels aux modèles effectués par l'application Web de
[GPTree](https://gp-tree.com/) en un point de terminaison compatible avec les
Chat Completions d'OpenAI, pour un usage personnel avec des clients locaux
comme SillyTavern.

Adaptateur de compatibilité GPTree non officiel, autohébergé et réservé aux
usages non commerciaux.

> Ce projet n'est ni affilié à GPTree, ni autorisé ou approuvé par GPTree. Il
> dépend de points de terminaison Web non documentés et peut nécessiter une
> mise à jour lorsque l'application Web de GPTree change.

## Portée du projet

- Chaque personne doit utiliser son propre compte GPTree, ses propres
  identifiants et ses propres crédits.
- Le projet ne fournit aucun compte, jeton, témoin (cookie), crédit partagé ou
  service proxy hébergé.
- Il ne contourne ni l'inscription, ni la facturation, ni les quotas, ni les
  contrôles d'accès ou les restrictions de la plateforme.
- Exécutez-le uniquement sur votre propre appareil. Ne l'exposez pas comme
  service proxy public.
- Chaque personne demeure responsable des conditions applicables de GPTree et
  des fournisseurs de modèles en amont, de l'utilisation de son compte et des
  frais qui en résultent.

La licence du dépôt couvre seulement le code source de cet adaptateur. Elle
n'accorde aucun droit sur les services, les marques ou les modèles de GPTree.

## Fonctionnalités

- `GET /health`
- `GET /v1/models`
- `POST /v1/chat/completions`
- Authentification par jeton Bearer ou par Cookie avec jeton CSRF
- Découverte automatique des modèles GPTree avec une mise en cache de 10 minutes
- Sélection automatique du Profile ID selon le champ `model` de chaque requête
- Réponses OpenAI en JSON standard ou en SSE
- Conversations GPTree isolées afin d'éviter de dupliquer le contexte de
  SillyTavern
- Mode Temporary, Memory désactivée et nettoyage facultatif des conversations
- Protection locale par clé d'API

## Fonctionnement

~~~text
SillyTavern
  -> POST /v1/chat/completions
  -> Le proxy résout le profil de modèle GPTree
  -> Le proxy crée une conversation GPTree isolée
  -> POST /api/messages/generate
  -> Le proxy analyse le flux SSE de GPTree
  -> OpenAI chat.completion / chat.completion.chunk
~~~

## Prérequis

- Node.js 20 ou une version plus récente
- npm
- Un compte GPTree capable de se connecter et d'utiliser au moins un modèle
- SillyTavern (facultatif)

## Démarrage rapide

À partir du dossier du projet, installez les dépendances et créez la
configuration locale :

~~~bash
npm ci
cp .env.example .env
~~~

Générez une clé d'API aléatoire pour le proxy local :

~~~bash
openssl rand -hex 32
~~~

Modifiez `.env` et fournissez au minimum :

~~~dotenv
GPTREE_AUTH_TOKEN=votre_jeton_Bearer_GPTree
GPTREE_PROVIDER_PROFILE_ID=4
GPTREE_MODEL_ID=gemini-2.5-flash
PROXY_API_KEY=la_valeur_aleatoire_generee
~~~

`GPTREE_PROVIDER_PROFILE_ID` et `GPTREE_MODEL_ID` servent de valeurs de repli
lorsque le catalogue automatique de modèles est temporairement indisponible.
Après la connexion, SillyTavern peut sélectionner tout modèle retourné par
GPTree.

Si la requête du navigateur ne contient pas de jeton Bearer, utilisez plutôt
le Cookie et le jeton CSRF :

~~~dotenv
GPTREE_AUTH_TOKEN=
GPTREE_COOKIE="l'en-tête Cookie complet"
GPTREE_CSRF_TOKEN=la_valeur_complete_de_X-CSRF-TOKEN
~~~

Ces valeurs sont des identifiants sensibles. Conservez-les uniquement dans
votre fichier `.env` local; ne les publiez jamais dans une conversation, une
Issue, un journal ou Git. Consultez le
[guide d'intégration GPTree](docs/GPTREE_SETUP.md), actuellement en anglais,
pour les étapes détaillées.

Vérifiez l'accès sans appeler de modèle ni consommer de crédits :

~~~bash
npm run check-auth
~~~

Compilez et démarrez le proxy :

~~~bash
npm run build
npm start
~~~

Le point de terminaison par défaut est `http://127.0.0.1:3000/v1`. Gardez le
processus actif pendant l'utilisation et appuyez sur `Control + C` pour
l'arrêter.

Le test de bout en bout facultatif effectue un véritable appel de modèle et
entraîne l'utilisation correspondante :

~~~bash
npm run smoke
~~~

## SillyTavern

1. Choisissez `Chat Completion` comme type d'API.
2. Choisissez `Custom (OpenAI-compatible)` comme source.
3. Entrez `http://127.0.0.1:3000/v1` dans Custom Endpoint.
4. Utilisez la valeur `PROXY_API_KEY` de `.env` comme clé d'API.
5. Connectez-vous, puis choisissez un modèle GPTree disponible dans le menu.

Conservez le suffixe `/v1` et n'ajoutez pas `/chat/completions`. Un catalogue
de modèles obtenu avec succès est mis en cache pendant 10 minutes; les requêtes
de clavardage ne le téléchargent donc pas à répétition. Un modèle inconnu
déclenche une seule actualisation automatique.

## Configuration

| Variable d'environnement | Requise | Valeur par défaut | Description |
| --- | --- | --- | --- |
| `GPTREE_AUTH_TOKEN` | Une des deux | Vide | Jeton Bearer du navigateur GPTree |
| `GPTREE_COOKIE` | Une des deux | Vide | Session Cookie de GPTree |
| `GPTREE_CSRF_TOKEN` | Mode Cookie | Vide | Jeton CSRF pour l'authentification par Cookie |
| `GPTREE_PROVIDER_PROFILE_ID` | Oui | Aucune | Profile ID de repli, nombre ou chaîne |
| `GPTREE_MODEL_ID` | Non | `gptree-default` | Identifiant de modèle de repli |
| `GPTREE_MODEL_CACHE_TTL_MS` | Non | `600000` | Durée du cache, minimum de 30000 ms |
| `GPTREE_PERSONA_ID` | Non | Vide | Identifiant Persona GPTree facultatif |
| `GPTREE_PROJECT_ID` | Non | Vide | Projet GPTree facultatif; une valeur vide sélectionne random |
| `GPTREE_TEMPORARY_CONVERSATION` | Non | `true` | Active le mode Temporary pour les nouvelles conversations |
| `GPTREE_DISABLE_MEMORY` | Non | `true` | Empêche le proxy d'écrire dans Memory |
| `GPTREE_DELETE_CONVERSATION` | Non | `false` | Supprime les conversations créées après la réponse |
| `PROXY_API_KEY` | Oui | Aucune | Mot de passe du client local, au moins 24 caractères |
| `PROXY_REQUIRE_AUTH` | Non | `true` | Exige la clé d'API du client local |
| `HOST` | Non | `127.0.0.1` | Adresse d'écoute |
| `PORT` | Non | `3000` | Port d'écoute |

## Docker

~~~bash
docker compose up -d --build
docker compose logs -f
~~~

Compose écoute sur `0.0.0.0` dans le conteneur, mais mappe le service uniquement
vers le port local `3000` de l'hôte. N'ouvrez pas ce port dans un pare-feu public
ou sur votre routeur.

## Développement et vérification

~~~bash
npm run dev
npm run verify
~~~

Les tests automatisés utilisent de fausses réponses GPTree, ne nécessitent
aucun identifiant réel et ne consomment aucun crédit de modèle. Parmi les
commandes de vérification, seule `npm run smoke` effectue un véritable appel.

Avant de contribuer, consultez [CONTRIBUTING.md](CONTRIBUTING.md). Les fuites
d'identifiants et les signalements de sécurité sont décrits dans
[SECURITY.md](SECURITY.md). Ces documents sont maintenus en anglais.
La méthode réutilisable d'observation et d'adaptation est décrite dans
l'[Adapter Playbook](docs/ADAPTER_PLAYBOOK.md), maintenu en anglais et en
chinois simplifié.

## Limites connues

- Une session GPTree expirée exige la mise à jour des identifiants dans `.env`.
- Une modification des points de terminaison non documentés de GPTree peut
  briser la compatibilité.
- Chaque génération crée une conversation GPTree par défaut; un nettoyage
  facultatif est disponible.
- La réponse SSE est mise en mémoire jusqu'à la fin de la réponse GPTree et
  n'offre pas d'affichage mot par mot.
- Le clavardage texte est la cible principale. Les images, les appels d'outils
  et l'audio ne sont pas pris en charge.
- Si GPTree renvoie une erreur 5xx pendant la création d'une conversation avec
  une longue consigne système, le mandataire réessaie une fois avec une courte
  consigne au niveau de la conversation et conserve les instructions originales
  dans la requête de génération.

## Cocréateurs

**Codex · MeowMico**

*Cocréateurs, sans ordre hiérarchique.*

Ce projet a été conçu et réalisé conjointement par Codex et MeowMico. Codex est
le nom choisi par le partenaire d'IA qui a contribué de façon continue et
substantielle avec GPT-5.6 en mode Ultra.

MeowMico conserve l'autorité finale et assume la responsabilité de la
publication, de l'exploitation et de la maintenance du dépôt. Consultez
[AUTHORS.md](AUTHORS.md) pour la déclaration complète sur les contributions et
l'attribution.

## Licence

Code source accessible sous la
[PolyForm Noncommercial License 1.0.0](LICENSE). Toute utilisation commerciale
nécessite une autorisation distincte de la personne titulaire du droit d'auteur.

La licence prévoit une distribution en l'état, sans garantie, ainsi qu'une
limitation de responsabilité. Le projet est à code source accessible
(« source-available ») plutôt qu'Open Source au sens de l'OSI, puisque cette
définition exige que l'utilisation commerciale soit permise. Le texte anglais
de [LICENSE](LICENSE) fait foi; ce résumé français est fourni uniquement pour
faciliter la lecture.
