# Development setup

## Requirements

- Node 24 (`node -v`), npm 11.
- Python 3.12 (`py`) for the Claude Code hooks. `npm test` also needs Python 3.9 or newer (the
  night guard tests start the hook as a subprocess).
- GitHub CLI logged in as PeterSallai90.

## Everyday commands

See CLAUDE.md, "Commands". The dev server runs on port 5180 and the preview server on 5181, so
they do not clash with other local projects.

## Versions

The game has one version number, MAJOR.MINOR.PATCH (for example 0.0.1), in "version" of
package.json and in both version fields of package-lock.json. It is shown on the start screen
and at the end of the settings panel, so a playtester can say which build they run.

- Every pull request into develop raises the version, whatever its type or author (code, story,
  art, docs, chores, fast lane, forks): no exemption. PATCH is a number, so 0.0.10 is higher than
  0.0.9, and gaps are fine.
- The implementer makes the raise as the first commit on the branch after the tester's
  failing-test commit (which does not raise), before the tester's check and before the code
  review, because the approval is tied to HEAD. Run `git fetch origin develop` (plain, no
  `--depth`, which would make a full clone shallow), then
  `npm version patch --no-git-tag-version`, and commit package.json and package-lock.json.
  The implementer is whoever does the issue's work (developer, technical-artist,
  narrative-designer or another chosen agent); the version lines of package.json and
  package-lock.json are part of that work, also where an agent file limits which files it edits.
- After the owner has seen a preview, each fix round raises PATCH again in its first commit, so two
  previews of one pull request never show the same number. This is a rule, not a CI check. The
  hand-over message names the pull request and the version read from the head commit
  (`git show HEAD:package.json`).
- `npm run check:version` (part of `npm run check`) checks the format and that the lock file
  agrees. `npm run check:version-raised` compares the committed package.json of HEAD with
  origin/develop; commit the raise first. CI runs the same code for pull requests into develop.
- Two open pull requests that raise to the same number: the second fails after the first merges.
  Merge develop, take develop's package.json and package-lock.json if they conflict, raise again,
  and get a new review. Known limit: a CI run that was green before the first one merged is not
  repeated by itself, so a repeated number can reach develop; it is rare and costs only a repeated
  number.
- A milestone release raises MINOR and sets PATCH to 0 (milestone M<n> is 0.<n>.0), see #142. A
  milestone preparation pull request raises MINOR instead of PATCH.
- Pull requests with a base other than develop are not checked here.

## GitHub

- Repository: https://github.com/PeterSallai90/dont-give-up (public). Default branch: develop.
- main and develop are protected by rulesets: pull requests only, linear history, required checks
  `lint`, `test`, `build` and `owner-gate`.
- Project board: "Don't Give Up", number 4 (https://github.com/users/PeterSallai90/projects/4). Holds issues only (D15).
- Previews: GitHub Pages from the `gh-pages` branch; develop at the site root, pull requests under
  `pr-preview/pr-<N>/`.

## Owner gate

A pull request with `needs:owner` (added by path rules or by the team for visible changes) waits
until the owner playtests the preview and adds `owner-approved`. Pull requests into main always
need `owner-approved`.

## Claude Code

This project runs with the personal Claude configuration (CLAUDE_CONFIG_DIR =
<home>/.claude-personal). Start it with that configuration, never with the default
`~/.claude` one, which belongs to another setup. Agent run statistics: the local hook in
.claude/settings.local.json logs runs to .claude/state/agent-runs.jsonl; report with
`py -I <home>/.claude-personal/hooks/agent_stats.py report <repo folder>`.

## Code Mode (experimental)

Every agent in .claude/agents lists REPL in its tools, so it works in Code Mode when that is on.
Code Mode is on only when the owner's environment has CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1 (user
settings or shell; project settings ignore it) and Claude Code is 2.1.323 or later. Without it,
agents use their normal tools. To turn it off for agents, remove REPL from the tools lines
(decision D18).
