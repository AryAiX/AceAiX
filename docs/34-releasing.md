# 34 — Releasing

How a change gets from a pull request to users: what ships on its own when a PR
is opened or merged, and the manual routine for a store release. It records the
way releases 2.0.6 to 2.1.1 were actually done. The submission-day checklist,
store metadata and compliance answers stay in
[`13-store-submission.md`](./13-store-submission.md).

Last release: **2.1.1**, live on both stores since 24 Nov 2026 (iOS build 31,
Android version code 21).

---

## 1. Environments

There is one long-lived branch, `main`. The old `dev` branch was folded into it
and deleted in September 2026; do not recreate it.

| | dev | prd |
|---|---|---|
| Supabase project | `dev` — ref `uvjxrimfijxmnjnbrivg` | `aceaix-v2` — ref `qrunflotvjygllgvdcvy` |
| App (Expo web export of `mobile/`) | `dev.aceaix.com` | `app.aceaix.com` |
| Admin console (`admin/`) | — | `admin.aceaix.com` |
| Deployed by | every PR from a branch in this repo, once CI is green | every push to `main`, once CI is green |
| Store builds | — | the iOS and Android apps point here |

`aceaix.com` and `www.aceaix.com` are a separate join/marketing site, not this
repository's deploy target.

Everything belongs to the AryAiX accounts: GitHub `AryAiX/AceAiX`, the AryAiX
Vercel team, the AceAiX Supabase organisation, Expo owner `toorajhelmi4`, and
Slack channel `#aceaix` (`C0B990UMHGS`) in the `aryaix` workspace. Other
Vercel and Supabase accounts exist on the same machine; check which one you are
signed in to before deploying or querying.

## 2. What CI ships by itself

`.github/workflows/ci.yml` runs four jobs on every PR and every push to `main`:
source hygiene, web, mobile, and backend (every migration from scratch, the SQL
suite, the client↔database contract, the write pipelines and a browser smoke).

When all four pass, `deploy-web`:

1. applies any migration missing from the target database
   (`tools/ci/apply-hosted-migrations.sh`) — **dev on a PR, prd on `main`**;
2. builds `mobile/` for web with Vercel and pins it to `dev.aceaix.com` or
   `app.aceaix.com`, then checks the host serves that build.

On `main` only, `deploy-admin` then builds `admin/` and pins it to
`admin.aceaix.com`.

Consequences:

- **Opening a PR changes the dev database.** A migration in a PR is applied to
  dev before anyone reviews it. Never edit a migration after it has been pushed;
  add a new one. The script applies only versions that are missing, so an edited
  file never reaches a database that already ran the old copy.
- **Merging to `main` is a production release** of the database, the web app
  and the admin console. Only the native apps wait for a store release.
- **CI does not deploy** edge functions (`supabase functions deploy <name>`),
  `web/`, or the native apps. A change to `supabase/functions/` has to be
  deployed by hand to each project.

## 3. Store release routine

Run from a clean checkout (`~/aceaix-release/AceAiX` on the release machine).
Work outside `/tmp`: macOS clears it, and a release worktree there was lost in
December 2026.

### 3.1 Review and test what is going out

- Read each contributor PR (most come from Abud, `Abud-ai`) and test the areas it
  touches before merging: locally on the simulator and the web export, then on
  `dev.aceaix.com` once the PR's CI has deployed it.
- A feature behind a switch stays off on prd until it is approved. Switches live in
  `public.platform_settings` under key `features` (today `child_profiles` and
  `invites`). To test one on dev, turn it on, test, and turn it back off.
- If something needs Abud, ask in `#aceaix` or on the PR.

### 3.2 The release PR

One branch carries the version bump and, when several PRs are going out, the
PRs themselves, so CI runs once instead of once per rebase.

```bash
git checkout main && git pull --ff-only
git checkout -b release/X.Y.Z
git merge --no-edit origin/<feature-branch>        # for each PR going out together
```

Then, on that branch:

- `mobile/app.json` → `expo.version` to `X.Y.Z`. Every store release needs a new
  version: Apple will not take a second release under one that is already live.
  Do not edit `buildNumber` or `versionCode`; EAS owns them (§3.3).
- `mobile/i18n/locales/<lang>/whatsNew.ts` → add a `vX_Y_Z` block in **all eight**
  catalogues (`en ar de es fa fr ru zh`). Mention only what users can see; leave
  out anything behind a switch that is off. The app shows the block once, on the
  first launch after updating (`mobile/lib/appVersion.ts`). Typecheck fails if a
  catalogue is missing keys.

- `cd mobile && npx expo install --fix`. CI's `npm run doctor` fails as soon as
  Expo publishes a patch newer than the installed one, even on a docs-only PR,
  so release PRs (2.0.8, 2.1.0) carry the patch updates.

Open the PR as `Release X.Y.Z`. Its body lists the PRs it carries, one line
each, and ends with `Closes #N` for each. Wait for CI, then
`gh pr merge <n> --merge --delete-branch`. That deploys prd (§2).

### 3.3 Build

```bash
git checkout main && git pull --ff-only
cd mobile
mv .env /tmp/mobile.env.bak 2>/dev/null   # never build with a local .env
eas build -p all -e production --non-interactive --no-wait
eas build:list --limit 2 --json --non-interactive   # poll until both FINISHED
```

A local `mobile/.env` points at the local or dev database, and Expo bakes it
into the binary. The production values come from the EAS `production`
environment, which holds `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_ANON_KEY`.

`EXPO_PUBLIC_WEB_APP_URL` is **not** set there, so store builds fall back to
`https://dev.aceaix.com` (`mobile/lib/webLinks.ts`). Share links for profiles,
posts, reels and opportunities therefore point at the dev app and the dev
database. Setting it to `https://app.aceaix.com` takes effect from the next
build; `tests/unit/webLinks.test.ts` asserts the dev default.

`eas.json` sets `appVersionSource: "remote"` and `autoIncrement: true`, so EAS
picks the next build number. The checked-in `buildNumber` / `versionCode` in
`app.json` are fallbacks and are expected to be behind.

Builds run on Expo's free tier, and the queue can take an hour or more. That
is normal, not a failure.

### 3.4 iOS

```bash
eas submit --platform ios --id <ios-build-id> --profile production --non-interactive
```

Then in App Store Connect (a person has to sign in, with 2FA):

1. Create version `X.Y.Z` if it does not exist.
2. Paste the What's New text, based on the `en` `vX_Y_Z` notes.
3. Attach the build, then **Add for Review → Submit**.

The app is iPhone only; do not add iPad. Approval releases automatically.

If `eas submit` fails with an App Store Connect server error, check
[Apple's system status](https://developer.apple.com/system-status/) before
retrying. An outage looks the same as a bad upload. If App Store Connect shows
the sign-in page mid-flow, reload once before asking for a new sign-in; the
session is often still valid.

### 3.5 Android

No Play service account is configured in EAS, so `eas submit -p android` does
not work. Upload by hand:

```bash
eas build:view <android-build-id> --json   # artifacts.applicationArchiveUrl is the .aab
```

In Play Console → AceAiX → **Production → Create new release**:

1. Upload the `.aab`.
2. Add the release notes and set the rollout to 100%.
3. **Send for review.** Google runs quick automated checks first.

If an upload reports a failure, it may still have reached Google. Google then
refuses that version code for ever, so start a new Android build
(`eas build -p android -e production`) rather than retrying the same file.

Known warnings that do not block a release:

- **Portrait only.** The app is portrait only, so Play's pre-review check
  flags large screens. Continue with "Publishing these changes is more
  critical than fixing this issue".
- **"Declare your trader status".** This banner is a legal declaration for the
  account owner to make, not a release step.

### 3.6 Announce

When both stores have the build in review, post one short message in
`#aceaix`, with the version, build numbers and what changed in a line or two.
Post again when it is live.

### 3.7 After it is live

Raise the latest version on prd so older installs get the update prompt:

```sql
update public.platform_settings
set value = jsonb_set(jsonb_set(value, '{ios,latest}', '"X.Y.Z"'), '{android,latest}', '"X.Y.Z"')
where key = 'app_version'
returning value;
```

Set each platform when **that** store goes live; they rarely approve the same
day. The admin console has no page for `app_version` or `features`, so both
are changed with SQL (§4). Leave `minimum` alone unless an old version must stop working: any install
below `minimum` is blocked until it updates (`decideUpdate` in
`mobile/lib/appVersion.ts`).

## 4. Running SQL against a hosted project

There is no database password on the release machine. Queries go through the
Supabase Management API with the token the Supabase CLI stores in the macOS
keychain (`supabase login` once). This helper refuses any project that is not
AceAiX's:

```bash
#!/bin/bash
# usage: sbq.sh <project-ref> "<sql>"
set -euo pipefail
ref="$1"; sql="$2"
case "$ref" in uvjxrimfijxmnjnbrivg|qrunflotvjygllgvdcvy) ;; *) echo "refusing non-AceAiX ref: $ref" >&2; exit 2 ;; esac
raw=$(security find-generic-password -s "Supabase CLI" -a supabase -w)
token=$(printf '%s' "${raw#go-keyring-base64:}" | base64 -d)
body=$(python3 -c 'import json,sys; print(json.dumps({"query": sys.argv[1]}))' "$sql")
curl -sS -X POST "https://api.supabase.com/v1/projects/$ref/database/query" \
  -H "Authorization: Bearer $token" -H "Content-Type: application/json" --data "$body"; echo
```

Queries run as `postgres`, so RLS does not apply. Read-only checks on prd are
routine. Writes on prd are limited to `platform_settings` during a release;
anything else goes through a migration. Never load `supabase/seeds/demo.sql`
into prd (see [13 §6.2](./13-store-submission.md#62-rejections-this-category-actually-gets)).

## 5. Release history

| Version | Release PR | Notes |
|---|---|---|
| 2.1.1 | [#57](https://github.com/AryAiX/AceAiX/pull/57) | Like-button tap fix, parent's own name at sign-up, child profiles (switched off) |
| 2.1.0 | [#53](https://github.com/AryAiX/AceAiX/pull/53) | Re-skin, Persian, QA-164 to QA-219 |
| 2.0.8 | [#51](https://github.com/AryAiX/AceAiX/pull/51) | QA-125 to QA-162, Expo SDK 57 patches |
| 2.0.7 | [#47](https://github.com/AryAiX/AceAiX/pull/47) | Invites hardening (switched off), parent-approval wording |
| 2.0.6 | [#45](https://github.com/AryAiX/AceAiX/pull/45) | Sport Fit, Invites (off), QA-74 to QA-124 |
