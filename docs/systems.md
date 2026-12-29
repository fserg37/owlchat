# Versioned systems, previews, and community votes

OwlChat keeps versioned Workers isolated so people can test variants without replacing the live chat.

## Branch names and Worker URLs

- `major.minor` (for example `1.2`) is a stable line. Each push deploys an isolated Worker named `owlchat-major-minor`.
- `major.minor.patch` (for example `1.3.0`) is an experimental line. Each push deploys an isolated preview Worker named `owlchat-major-minor-patch`.
- Pull requests from forks can receive an isolated `owlchat-pr-N` preview after a maintainer adds the `preview-approved` label. The preview has its own Durable Object storage, no production secrets, and no Workers AI binding. Closed pull requests remove their preview Worker.
- A preview becomes eligible for community votes only after review and merge to a versioned branch. A fork cannot write to a versioned branch directly.

Versioned Worker URLs use the account's Workers subdomain, for example `https://owlchat-1-3-0.omch.workers.dev`. The production hostname remains `https://owlchat.omch.workers.dev`.

## Weekly election

The `general` room's Durable Object stores ballots for UTC weeks running Monday 00:00 through the following Monday 00:00. Each chat `authorToken` can hold one ballot per week and can change it until the week ends. The server stores only its SHA-256 hash, the selected branch, and the branch commit SHA.

At least 20 distinct author IDs must vote in a completed week. A candidate wins only with strictly more than half of all eligible ballots for that exact branch commit. If nobody qualifies, production stays on its current stable branch and the candidates remain available for the next week's election. Equal ratings sort older stable lines first; a tie is not a promotion. This is a lightweight community poll, not proof of one-person-one-vote: a person can create another local identity.

Every Monday, GitHub Actions reads the completed week's result. If an experimental line wins, the workflow merges its exact voted commit into its matching stable branch (`1.3.0` → `1.3`), runs type checks and tests, deploys that stable Worker, and then updates production. A stable branch push always updates its isolated Worker; it updates production only when that stable line is the selected one.

## Widget controls and sharing

The widget and web client show branch ratings and readiness. The web client can switch to any ready branch. In the widget, **Use** switches between the versioned Workers explicitly compiled into that `.owl` release; this protects its secret chat identity token because the launcher requires WebSocket hosts to be literal in the widget source. A ready branch not compiled into the current widget is marked **Get**: download and import that branch's widget to add its host. The menu's **Vote** action records the current chat identity's ballot. **Share** opens Android's share sheet with a link to the selected system, so people can try the web client without installing omalauncher.

The menu can offer the selected branch's `.owl` file after the user confirms. OWL widgets cannot overwrite or install their own files: Android opens the download, and the user still imports or replaces the file through the launcher. Branch selection itself only changes the server endpoint and does not replace widget code. When creating a new version line, its widget source must explicitly include that versioned Worker URL and its matching `Origin` before that build can connect to it; other clients can still view and vote for the branch.

## GitHub and Cloudflare setup

Add these repository **Actions secrets**:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare token permitted to deploy Workers in this account.
- `CLOUDFLARE_ACCOUNT_ID`: the account ID used by Wrangler.
- `SYSTEMS_DEPLOY_TOKEN`: a long random value also configured as the Worker secret below.

Set the matching Worker secret once:

```sh
cd server
npx wrangler secret put SYSTEMS_DEPLOY_TOKEN
npx wrangler secret put GITHUB_API_TOKEN
```

`GITHUB_API_TOKEN` is a fine-grained GitHub token with read-only access to this repository's contents. It prevents the public catalog from depending on GitHub's shared anonymous API rate limit. Keep it only as a Worker secret; the deploy workflows do not need it.

Create a GitHub Actions environment named `preview-deploy`, add the two Cloudflare secrets to it, and require a maintainer's approval before jobs using that environment run. The PR build job has no deployment secrets; only the separate artifact-upload job can deploy the already-built, isolated preview.

The checked-in workflows are:

- `versioned-deploy.yml`: tests and deploys stable and experimental version branches.
- `weekly-promotion.yml`: evaluates the prior UTC week and promotes a qualified winner.
- `pr-preview.yml`: builds an untrusted PR without credentials, deploys only after the preview label and environment approval, then cleans up when the PR closes.

Until the Cloudflare and promotion secrets are configured, GitHub Actions deliberately skips deployment and reports which settings are missing. Until `GITHUB_API_TOKEN` is set on production, GitHub may rate-limit branch discovery and the systems API will return an explicit catalog error. Manual local Wrangler deploys continue to use the developer's existing login.
