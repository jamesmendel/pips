# Deploying

The app is live at **https://jamesmendel.com/pips/**. Every push to `main` on
[jamesmendel/pips](https://github.com/jamesmendel/pips) publishes it.

## Publish a change

1. Work on a branch, and check everything. GitHub only runs the type check, unit
   tests and build, so the browser and whole-game tests have to be run here.

   ```bash
   npm run check
   ```

2. Commit, then bring the branch into `main` and push.

   ```bash
   git switch main && git pull --ff-only && git merge --ff-only <branch>
   ```

   ```bash
   git push origin main
   ```

3. Wait for GitHub to publish it, which takes a minute or two.

   ```bash
   gh run watch -R jamesmendel/pips --exit-status "$(gh run list -R jamesmendel/pips --workflow publish.yml -L1 --json databaseId --jq '.[0].databaseId')"
   ```

4. Try the published app. This scans a drawn hand in Chrome's and Safari's engines, online and offline.

   ```bash
   npm run check:live
   ```

Phones that already have the app keep the old version until every tab and
home-screen copy of it has been closed and it is opened again.

## Undo a change

Take the commit back and push. The previous version is published the same way.

```bash
git revert <commit> && git push origin main
```

## How it is hosted

- `jamesmendel.com` is set on the `jamesmendel.github.io` repository. GitHub serves
  any other repository's Pages site under that domain at `/<repository name>/`, so
  **the repository must stay named `pips`**. The website's own repository is not involved.
- `.github/workflows/publish.yml` checks, builds and publishes `dist/`.
- `base: './'` in `vite.config.ts` lets the app run in any folder.
- Saved games live in each phone's browser, under the key `pipcounter.game` (the app's
  first name). A new version must still be able to read them.

## Keep out of the repository

It is public. Git ignores all of these:

- `reference/`: the domino maker's product photo.
- `photos/`: your own photos of hands.
- `.cert/`: the private key for `npm run phone`.

## Setting it up again from nothing

Only needed for a new repository.

1. Create it and push `main` **before** turning on Pages.

   ```bash
   gh repo create jamesmendel/pips --public --source . --remote origin --push
   ```

2. Turn on Pages, published by the workflow.

   ```bash
   gh api -X POST repos/jamesmendel/pips/pages -f build_type=workflow
   ```

3. Run the workflow again, because its first run had no Pages site to publish to.

   ```bash
   gh workflow run publish.yml -R jamesmendel/pips --ref main
   ```

4. Send `http://` visitors to `https://`, which the camera needs. It can take a while to start working.

   ```bash
   gh api -X PUT repos/jamesmendel/pips/pages -F https_enforced=true
   ```

If publishing fails with *Branch "main" is not allowed to deploy to github-pages*,
Pages was turned on while the repository was empty, and GitHub assumed the branch
was called `master`. In the repository's **Settings → Environments → github-pages**,
change the allowed branch to `main`, then run the workflow again.
