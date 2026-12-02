# GitHub Workflow

Canonical repository: `https://github.com/niatphysicalai/lab_inventory_portal`. It should be **private**; the product owner is changing it from public.

## 1. Rules (CLAUDE.md §10)
- **`main` is what Replit deploys.** Nothing goes to `main` without the product owner's explicit authorization.
- **Work on a feature branch;** one branch per phase or change.
- **Commit only when asked.** Push only when authorized.
- **Never commit** `.env*` (except `.env.example`), passwords, keys, database dumps or real student records. Seed and fixture data are fictional (`example.org`).
- **Every change passes `npm run verify` locally** and CI on GitHub before merging.

## 2. Branch names
`phase/<name>` for a phase (e.g. `phase/deployment-readiness`) · `fix/<short-description>` · `docs/<short-description>`.

## 3. Day-to-day
```bash
git switch main && git pull                  # start from the latest main
git switch -c phase/<name>                   # new branch
# … work …
npm run verify                               # must pass
git status                                   # check: no .env.local, storage/, *.dump
git add <files> && git commit -m "<what and why>"
git push -u origin phase/<name>              # only when authorized
```
Then open a pull request into `main` on GitHub. CI (`.github/workflows/ci.yml`) runs `npm ci`, then format check, lint, typecheck, tests and build.
- **Merge** only when CI is green and the product owner has approved.
- **Prefer "Squash and merge"** for small fixes. Use "Create a merge commit" for phases, so the phase history stays readable.

## 4. Releasing to Replit
1. Merge to `main` (authorized).
2. In the Replit Shell, run `git pull` and then `npm ci`.
3. Follow `REPLIT_DEPLOYMENT.md` §6, which includes migrations before Publish.
4. **Tag the release** on GitHub: `git tag -a v<x.y.z> -m "<summary>" && git push origin v<x.y.z>`. That gives an exact rollback target.

## 5. Recommended GitHub settings (product owner)
- **Visibility:** Private.
- **Branch protection on `main`:**
  - require a pull request;
  - require the `verify` CI check;
  - block force-pushes and deletion.
- **Access:** only the people who need it. Remove anyone who leaves.
- **Secret scanning and push protection:** turn on. These are free for public repositories; for private repositories they depend on the plan.

## 6. Current state (2026-12-02)
| Item | State |
|---|---|
| `main` on GitHub | `043fb81`, pushed with authorization on 2026-12-02 |
| CI on `043fb81` | **Failed at typecheck**, because route types weren't generated in a fresh clone. Fixed in this phase (`typecheck` now runs `next typegen` first) and verified on a fresh clone. Not pushed yet |
| Deployment-readiness changes | Local, **not committed** (awaiting review) |
| Visibility | Public at the time of writing. The product owner will make it private |
