# Vercel deployments for 6Pack

## Project and source

The Vercel project `vos-sixpack` builds from `Vital-OS/6pack-dev`. Its production branch is `master`, and the repository root (`.`) is the correct build root for that branch: `master` has the root `package.json` used by the app.

## 2026-12-29 failures

Vercel recorded four failed builds from branch `dashboard` (commits `32e6b2b`, `50ac8b5`, `a0c2d04`, and `13d0069`). Every build cloned `github.com/Vital-OS/6pack-dev` successfully, then failed with:

```
ERR_PNPM_NO_IMPORTER_MANIFEST_FOUND
No package.json ... was found in "/vercel/build".
```

The `dashboard` branch has no root `package.json`, so running the app install/build command from `.` cannot work there. Three `master` deployments on the same day completed successfully. These logs show a branch/build-root mismatch, not a GitHub or Vercel identity rejection: authentication and cloning had already succeeded.

Repeated retries do not help. Each new commit on the incompatible branch starts the same failing build again.

## Prevention

- Keep `vos-sixpack` connected to `Vital-OS/6pack-dev`, production branch `master`, and root directory `.`.
- Do not trigger Vercel builds for `dashboard`. Disable that branch in the Vercel project's Git deployment settings, or make its build explicitly skip before install. Do not change the root directory to accommodate a branch that has no app manifest.
- Before a manual deployment, check the selected Git repository and branch and confirm that the selected branch has a root `package.json`.
- Treat identity errors separately. If a deployment says the commit author cannot deploy or fails before the clone step, check that Vercel's Git connection is the account with access to `Vital-OS/6pack-dev` and that the commit author is allowed on the Vercel project. Do not repeat deployment retries until that access is corrected.
- If the log shows a successful clone followed by `ERR_PNPM_NO_IMPORTER_MANIFEST_FOUND`, fix the branch/build-root selection; changing account identity will not fix that error.
