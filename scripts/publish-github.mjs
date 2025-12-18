import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const API_BASE = "https://api.github.com";

function fail(message) {
  // eslint-disable-next-line no-console
  console.error(message);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    stdio: "pipe",
    encoding: "utf8",
    ...opts,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    const out = [res.stdout, res.stderr].filter(Boolean).join("\n").trim();
    throw new Error(out || `${cmd} ${args.join(" ")} failed (exit ${res.status})`);
  }
  return res.stdout.trim();
}

async function ghFetch(token, url, init) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { ok: res.ok, status: res.status, data };
}

function ensureFile(p) {
  if (!fs.existsSync(p)) fail(`Missing required file: ${p}`);
}

function readJson(p) {
  ensureFile(p);
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function writeAskPassScript(tmpDir) {
  const p = path.join(tmpDir, "git-askpass.sh");
  const content = `#!/bin/sh
case "$1" in
  *Username*) echo "x-access-token" ;;
  *Password*) echo "$GITHUB_TOKEN" ;;
  *) echo "$GITHUB_TOKEN" ;;
esac
`;
  fs.writeFileSync(p, content, { mode: 0o700 });
  return p;
}

async function main() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) {
    fail(
      [
        "Missing GitHub token.",
        "Set one of:",
        "- GITHUB_TOKEN (recommended)",
        "- GH_TOKEN",
        "",
        "Example:",
        '  GITHUB_TOKEN="YOUR_TOKEN" npm run github:publish',
      ].join("\n"),
    );
  }

  const manifest = readJson(path.join(process.cwd(), "manifest.json"));
  const version = String(manifest.version || "").trim();
  if (!version) fail("Could not read version from manifest.json");

  const tag = `v${version}`;
  const repoName = (process.env.GITHUB_REPO || "smart-auto-refresh").trim();
  const visibility = (process.env.GITHUB_VISIBILITY || "public").trim();
  if (!["public", "private"].includes(visibility)) {
    fail('GITHUB_VISIBILITY must be "public" or "private".');
  }

  // Identify authenticated user (also validates token).
  const me = await ghFetch(token, `${API_BASE}/user`, {});
  if (!me.ok) fail(`GitHub auth failed (HTTP ${me.status}). Check your token permissions.`);
  const myLogin = me.data?.login;
  if (typeof myLogin !== "string" || !myLogin) fail("Could not determine authenticated GitHub user.");

  const owner = (process.env.GITHUB_OWNER || myLogin).trim();

  // Create repo if missing.
  const existing = await ghFetch(token, `${API_BASE}/repos/${owner}/${repoName}`, {});
  if (!existing.ok && existing.status !== 404) {
    fail(`Failed to check repo existence (HTTP ${existing.status}).`);
  }

  if (existing.status === 404) {
    const ownerInfo = await ghFetch(token, `${API_BASE}/users/${owner}`, {});
    if (!ownerInfo.ok) fail(`Could not resolve owner "${owner}" (HTTP ${ownerInfo.status}).`);
    const ownerType = ownerInfo.data?.type;

    const createEndpoint =
      owner === myLogin && ownerType === "User"
        ? `${API_BASE}/user/repos`
        : `${API_BASE}/orgs/${owner}/repos`;

    const payload = {
      name: repoName,
      description: "Smart Auto Refresh (Chrome Extension, MV3) — privacy-first auto refresh utilities.",
      homepage: "https://earif.com",
      private: visibility === "private",
      has_issues: true,
      has_projects: false,
      has_wiki: false,
      auto_init: false,
      default_branch: "main",
    };

    const created = await ghFetch(token, createEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!created.ok) {
      const msg = created.data?.message ? `: ${created.data.message}` : "";
      fail(`Failed to create repo (HTTP ${created.status})${msg}`);
    }
  }

  const remoteUrl = `https://github.com/${owner}/${repoName}.git`;

  // Ensure origin remote.
  let hasOrigin = true;
  try {
    run("git", ["remote", "get-url", "origin"]);
  } catch {
    hasOrigin = false;
  }
  if (!hasOrigin) run("git", ["remote", "add", "origin", remoteUrl]);
  run("git", ["remote", "set-url", "origin", remoteUrl]);

  // Ensure tag exists locally.
  try {
    run("git", ["rev-parse", "--verify", tag]);
  } catch {
    fail(`Missing git tag ${tag}. Create it first: git tag ${tag}`);
  }

  // Push (non-interactive) using GIT_ASKPASS so the token never enters the remote URL.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sar-gh-"));
  const askPass = writeAskPassScript(tmpDir);
  try {
    const env = {
      ...process.env,
      GITHUB_TOKEN: token,
      GIT_ASKPASS: askPass,
      GIT_TERMINAL_PROMPT: "0",
    };

    run("git", ["push", "-u", "origin", "main"], { env });
    run("git", ["push", "--tags"], { env });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Create GitHub release + upload dist ZIP (idempotent).
  const releaseNotesPath = path.join(process.cwd(), "release", `RELEASE_NOTES_${tag}.md`);
  const zipPath = path.join(process.cwd(), "release", `smart-auto-refresh-${version}-dist.zip`);
  ensureFile(releaseNotesPath);
  ensureFile(zipPath);

  const existingRelease = await ghFetch(token, `${API_BASE}/repos/${owner}/${repoName}/releases/tags/${tag}`, {});
  let release = existingRelease.ok ? existingRelease.data : null;

  if (!release) {
    const body = fs.readFileSync(releaseNotesPath, "utf8");
    const created = await ghFetch(token, `${API_BASE}/repos/${owner}/${repoName}/releases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tag_name: tag,
        name: `Smart Auto Refresh ${tag}`,
        body,
        draft: false,
        prerelease: false,
      }),
    });
    if (!created.ok) fail(`Failed to create release (HTTP ${created.status}).`);
    release = created.data;
  }

  const uploadUrlTemplate = release?.upload_url;
  if (typeof uploadUrlTemplate !== "string" || !uploadUrlTemplate.includes("{?name")) {
    fail("Could not determine GitHub release upload URL.");
  }

  const assetName = path.basename(zipPath);

  // Skip upload if already present.
  const assetsRes = await ghFetch(token, `${API_BASE}/repos/${owner}/${repoName}/releases/${release.id}/assets`, {});
  const existingAsset = Array.isArray(assetsRes.data)
    ? assetsRes.data.find((a) => a?.name === assetName)
    : null;

  if (!existingAsset) {
    const uploadUrl = uploadUrlTemplate.replace("{?name,label}", `?name=${encodeURIComponent(assetName)}`);
    const buf = fs.readFileSync(zipPath);
    const up = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/zip",
      },
      body: buf,
    });
    if (!up.ok) fail(`Failed to upload release asset (HTTP ${up.status}).`);
  }

  // eslint-disable-next-line no-console
  console.log(`✅ Published: https://github.com/${owner}/${repoName}`);
}

void main();

