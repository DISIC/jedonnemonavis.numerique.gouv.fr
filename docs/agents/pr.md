# Pull requests

The project's conventions for the generic `/pr` skill: naming, tickets, what always counts as a one-way door, how a reviewer tests. The skill holds the process and the body template; this file holds what is specific to JDMA.

## Language

PR titles and bodies are written in French.

## Branches

| Branch | Role | Receives |
| --- | --- | --- |
| `staging` | préprod, **base branch** | every feature and fix PR, Dependabot version updates |
| `main` | prod (Clever Cloud) | release PRs from `staging`, `hotfix/*` branches, Dependabot security updates |

- Release title: `MEP`, merged with a merge commit, never squashed.
- A hotfix starts from `main`; once merged, `main` is merged back into `staging`.
- Feature and fix PRs: squash merge.

## Nomenclature

Not enforced by any check.

- **Types**: `feat`, `fix`, `chore`, `ci`, `docs`, `refactor`, `style`, `test`.
- **Scopes**: free, short, lowercase (`form`, `api`, `export`, `a11y`, `deps`, `open-api`…). Omitted when the change spans the app.
- **Branch**: `type/short-description`, lowercase, dash-separated; `hotfix/short-description` for a hotfix.
- **Title**: `type(scope): short meaningful sentence`, ≤ 80 characters, no final period.
- Examples: `fix/limite-envoi-avis` → `fix(form): limite de débit sur la mise à jour des avis`; `hotfix/legacy-xwiki-form-404` → `fix(form): cibler le formulaire d'avis sur les liens hérités`.

## Tickets

Tickets live in Notion. When the PR answers one, the body starts with `Ticket : <Notion link>`; otherwise no line. Never invent a ticket: take it from the commits or the conversation, otherwise ask the author.

## Always one-way doors

On top of the skill's defaults:

- SQL in `webapp-backoffice/prisma/custom_migrations/`: run by hand at release. Flag it with a `⚠️` block at the top of the body and in *Notes de déploiement*.
- Public form routes `/Demarches/{productId}` and `/Demarches/avis/{id}`, and the widget script `jdma-modal-widget.js`: embedded by third parties, only optional query params may be added.
- Partner API (`routers/open-api/`, `/api/open-api/*`): its contract is consumed elsewhere.

## How a reviewer tests

- **Where**: locally on the branch (`yarn dev` in `webapp-backoffice` on port 3000 and `webapp-form` on port 3001); « staging, après merge » for what cannot be tested locally. There is no per-PR environment.
- **Data**: `docker compose up -d`, then `npm run db:reset` in `webapp-backoffice` (migrations and seed).
- **Accounts**: seeded in `prisma/seeds/users.ts`: `admin@example.com` (superadmin), `user3@example.com`, `user4@example.com`. The PR names the account, never its password.
- **Emails**: Mailhog on `http://localhost:8025`. **Exports**: `yarn worker:export:dev`.

## UI checks

When the UI changes, the Evidence says whether keyboard navigation and visible focus were checked (RGAA) and names the components touched. Cypress runs axe on the tested pages: a violation fails the CI.

## Publishing

The CI (`ci.yml`, `tests.yml`) must be green before merging, Cypress included.
