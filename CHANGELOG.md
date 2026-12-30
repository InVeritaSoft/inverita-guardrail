# Changelog

All notable changes to **inverita-guardrail** are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.14] — 2026-12-30

### Fixed
- **`inverita-guard update` works on Windows.** It failed with `spawnSync npm
  ENOENT`, because npm is `npm.cmd` there and Node can only start `.cmd` files
  through the shell. To update from 0.1.13 or older on Windows, run
  `npm i -g github:InVeritaSoft/inverita-guardrail` once.
- **`doctor`'s end-to-end check** started the Windows `.cmd` shim the same way
  and is fixed too.

### Changed
- `update --tag` accepts only a plain git tag or branch name. A missing value is
  now an error; it used to install the latest `main`.

## [0.1.13] — 2026-12-29

### Fixed
- **Subagent hand-backs are recognized as agent text.** Claude Code delivers a
  subagent's final report as an `<agent-message>` user turn, which the guard
  treated as a typed prompt: any Layer-2 hit could discard the whole report.
  Hand-backs now follow the `<task-notification>` rules (Layer 2 warns, Layer 1
  blocks, prose does not pick the environment; audited as
  `origin: "agent_message"`). A Layer-1 block says the report was withheld and
  how to get it back.
- **`insurance_policy`** needs a whole-word label and an id-shaped value. It no
  longer matches folder and file names (`members-review-<date>`,
  `insurance-v2-footer`), dates, UUIDs, short hashes, `planId` / `groupId` keys,
  or a bare "plan" / "group" without insurance wording nearby.
- **`dob_name_proximity`** needs a sign that a date is a birth date. Two
  capitalized words near a date are no longer enough, so changelogs, git logs,
  UI labels and log lines pass whatever the age of the date. It blocks on a
  birth label attached to the date; a name near the date plus a birth label,
  "born" or patient wording; "born" plus patient wording or a date over two
  years old; or a name side by side with a date, in either order. Software
  words listed in `src/non-name-words.mjs` do not count as such a name. Dates
  that cannot be a birth date (future, non-existent, before 1900), limits in a
  validation rule (`after 1900-01-01`), and the guard's own placeholder
  `1990-01-01` with no name near are ignored. This is the outstanding fix noted
  in 0.1.12.
- **`ssn_pattern`** ignores values that are never issued (area `000` / `666`,
  group `00`, serial `0000`) and the two specimens voided by the SSA.
- **`email_clinical`** ignores reserved TLDs (`.test`, `.example`, `.invalid`,
  `.localhost`) and `git@host:` remotes.
- **Background-agent results no longer block on Layer 2.** Claude Code submits
  a subagent's completion as a `<task-notification>` user turn. That text was
  already generated upstream, so blocking it only discarded the agent's work.
  Its prose also produced false positives: `L98` line citations matched
  `icd_code`, and "Production resolution" escalated the prompt to prod. Now,
  for these turns, Layer 2 **warns** and the audit record carries
  `origin: "task_notification"`. The notification's wording no longer selects
  the environment. Layer 1 still blocks, and the break-glass phrase inside a
  notification grants nothing: a subagent cannot attest for the developer.
- **`icd_code` skips source-line citations**: line ranges (`L32-37`) and
  GitHub anchors (`#L42`) no longer match. ICD ranges such as `E10-E14`
  still match.

### Security
- **A subagent can no longer unlock the break-glass override.** An attestation
  phrase quoted in an `<agent-message>` report used to unlock the session for 60
  minutes. The phrase now counts only outside every agent envelope.
- **A harmless match no longer hides a real one.** `insurance_policy` looked at
  its first match only, so `policy number required. member id <id>` passed.

### Changed
- Block and warning messages state the rule, why it fired, and the line and
  character range. They never quote the matched text.
- A block sets `suppressOriginalPrompt`, so Claude Code no longer repeats the
  flagged prompt on screen below the block message.
- `dob_name_proximity` also catches data keys attached to a date
  (`dateOfBirth`, `birth_date`).

### Known trade-off
- These used to block and now pass: a name and a date with other words or a line
  break between them (`Alex Example on <date>`), and a recent date only loosely
  tied to a DOB label or "born". They are pinned as tests.
- A colleague's name side by side with a date still blocks: the guard cannot
  tell who the person is.
- A bare "group" or "plan" number with no insurance wording nearby also passes.

## [0.1.12] — 2026-09-22

### Added
- **Break-glass override** (`src/override.mjs`) — a developer-initiated,
  session-scoped, time-capped, audited bypass of the detector, **including
  Layer 1**. Typing the attestation `I confirm this prompt contains no real
  PHI` anywhere in a prompt unlocks the rest of that session (the prompt
  carrying it included, so nothing is submitted twice).
  - **Session-scoped** to the attesting `session_id` — never another session,
    developer, or machine.
  - **Expires after 60 minutes** regardless of session length; re-attesting
    restarts the window.
  - **Audited twice**: `action: "override_granted"` on the grant, and
    `action: "overridden"` on every prompt it lets through. State
    (`state/overrides.json`) holds only `{ session_id: expires_at }` — never
    prompt text — is pruned of expired entries on write, and fails safe
    (locked) if unreadable.
  - **`INVERITA_GUARD_ALLOW_OVERRIDE=0`** removes the mechanism fleet-wide via
    managed settings, so org enforcement stays enforceable.
  - An overridden prompt injects an `OVERRIDDEN` context note telling the model
    a human *attested* — not that the prompt scanned clean — so it keeps
    treating the material as sensitive. Typing the phrase where policy disabled
    it adds an explicit note to the block rather than failing silently.

### Why
- Layer 1 had no exception, no mode, and no environment that could soften it.
  A Layer-1 false positive — notably a pasted log, where a timestamp beside a
  TitleCase log line reads as a name beside a date — left a developer with
  nothing to do but mangle the prompt or route around the guard entirely. A
  bypass that leaves an audit trail beats a bypass that leaves nothing.

### Changed
- Documentation that claimed Layer 1 had "no local override" now states the
  actual rule: Layer 1 is a hard floor for *project configuration*, and the
  per-session attestation is the sole mechanism that clears it.

### Known trade-off
- **This is a real loosening of the safety floor.** While an unlock is live, a
  genuine SSN in a prompt will pass (audited as `overridden`). Set
  `INVERITA_GUARD_ALLOW_OVERRIDE=0` in managed settings if that bet is
  unacceptable for your compliance posture.
- The underlying `dob_name_proximity` false positive on log pastes is **not
  fixed** by this release — the override only makes it survivable. The detector
  fix (clock-time and non-past dates disqualified as DOBs, TitleCase stoplist)
  is still outstanding.

### Tests
- 215 tests (up from 190), including the reported log paste as a verbatim
  regression anchor, session isolation, TTL expiry and refresh, near-miss
  phrases, the policy kill switch, and an assertion that neither the matched
  text nor the attestation is ever written to the audit log.

## [0.1.11] — 2026-09-22

### Added
- **Environment awareness** (`src/environment.mjs`) — the guard now identifies
  whether a prompt concerns a developer's local machine or a shared
  dev/stage/prod system, and scales **Layer 2** accordingly: `local` warns even
  under `enforce`, `stage`/`prod` block even under `advisory`, `dev` and
  "no signal" behave exactly as before. **Layer 1 identifiers still block in
  every environment** — no environment, config, or prompt wording can soften
  them.
- **Automatic, zero-config detection** from the prompt text, with
  **stack-neutral** marker tables: .NET, Node, Python, JVM, Go, Ruby, PHP,
  Rust, and container/cloud tooling each have their own table plus a shared
  generic set. Adding an ecosystem is a table entry, not a regex rewrite.
  Escalating markers are checked first, so a prompt naming both prod and
  localhost resolves to prod.
- **Repo heuristics** limited to dev-only artifacts (`.env.local`,
  `appsettings.Development.json`, `launchSettings.json`, `docker-compose.yml`)
  and structurally unable to conclude anything but `local`.
- **`INVERITA_GUARD_ENV`** env var and an `"environment"` key in
  `.inverita-guard.json`, both outranking automatic detection.
- **`inverita-guard check --env <local|dev|stage|prod>`** to force an
  environment, and an informational environment line in `doctor`.

### Changed
- Audit records gain **`environment`** and **`env_source`** fields, so an
  environment-driven block can be explained to a compliance reviewer.
- `check` verdict lines now report the resolved environment and its source.
- `src/config.mjs` grew a shared `findProjectConfig()` walk-up; `readProjectMode`
  and `readProjectExceptions` now build on it rather than duplicating the loop.

### Tests
- 190 tests (up from 141), including the full 3×2 environment/mode action
  matrix, prod-beats-local precedence, the "merely being a checkout is not
  evidence" rule, and per-stack marker coverage for every supported ecosystem.

### Known trade-off
- Relaxation from prompt text is a deliberate, bounded bypass: writing
  "localhost" downgrades Layer 2. Layer 1 is unaffected. Pin
  `{ "environment": "prod" }` in `.inverita-guard.json` to close it — config
  outranks prompt text.

## [0.1.10] — 2026-07-30

### Added
- **`inverita-guard update [--tag vX.Y.Z]`** — reinstalls globally via
  `npm i -g github:InVeritaSoft/inverita-guardrail` (or a pinned tag), then
  automatically re-runs `doctor` to verify the install, including the
  end-to-end dispatch check. Exit 0 only if both the install and the
  post-update health check succeed.

### Tests
- 141 tests, 100% line / branch / function coverage, including a real
  subprocess test that exercises the genuine `spawnSync` wiring against a
  stubbed `npm` on PATH (never touches the real registry).

## [0.1.9] — 2026-07-30

### Added
- **Project exceptions** — a reasoned, Layer-2-only allowlist for recurring
  false positives (e.g. a pharmacy app that legitimately discusses medication
  doses). New CLI: `inverita-guard exceptions list|add|remove`. `add` requires
  `--reason` and writes `{ category, reason }` to `.inverita-guard.json` in
  the current directory; `inverita-guard check` now also reports an
  `EXCEPTED` verdict when a category is excepted.
- `src/categories.mjs` — single source of truth for Layer-1/Layer-2 category
  ids, used to validate exceptions.
- `guard-selfheal` skill gained a "Step 2b" for safely adding an exception on
  a developer's behalf, always via the CLI and always Layer-2-only.

### Security
- **Exceptions can never reach Layer 1.** The CLI refuses to add a Layer-1
  category (SSN/MRN/DOB/email+clinical/insurance) outright. Independently,
  the guard's *read* path filters every `exceptions` entry against the
  Layer-2 category list — so even a hand-edited or malicious config naming a
  Layer-1 category is silently dropped and has no effect. This is a
  structural guarantee, not just a write-time check.

### Tests
- 135 tests, 100% line / branch / function coverage, including the read-side
  Layer-1 rejection and end-to-end CLI verification.

## [0.1.8] — 2026-07-28

### Fixed
- **Silent no-op on global npm installs.** Direct-invocation dispatch compared
  `import.meta.url` to `pathToFileURL(process.argv[1])`. `npm i -g` installs the
  bin as a symlink and Node loads the module via its realpath, so the two never
  matched — `run()` never fired and **every subcommand exited 0 printing
  nothing**. Because the wired hook command (bare `inverita-guard`) was itself
  the no-op, the guard **failed open on every prompt**. Dispatch now resolves
  `realpathSync(process.argv[1])` before comparing. Reported by a macOS user
  following the README.

### Added
- **End-to-end `doctor` check.** `inverita-guard doctor` now actually executes
  the resolved CLI in guard mode against a synthetic-PHI probe and confirms it
  returns a `block` decision. A presence-only (substring) wiring check could
  show green over a dead guard; this catches a silent-dispatch regression.
- Exported, tested `isInvokedDirectly()` helper (symlink / missing-path /
  imported-as-module coverage).

### Tests
- 102 tests, 100% line / branch / function coverage.

## [0.1.7] — 2026-07-28

### Added
- **Project-scoped enforcement modes** (`enforce` / `advisory`). Layer 1
  identifiers (SSN/MRN/DOB/…) hard-block in every mode; the broad Layer 2
  clinical net blocks in `enforce` and only warns in `advisory`. Mode resolves
  from `INVERITA_GUARD_MODE`, then the nearest `.inverita-guard.json` walking up
  from the repo (`{"mode":…}` or `{"healthcare":true}`), else the `advisory`
  default.

## [0.1.6] — 2026-07-28

### Added
- **`guard-selfheal` skill** — safe, read-only-first diagnosis and additive,
  idempotent repair of the guard wiring. Never edits managed settings, never
  removes a developer's own MCP/hooks/skills/agents, never adds
  `strictPluginOnlyCustomization`.

## [0.1.5] — 2026-07-28

### Fixed
- **Stopped breaking user MCP.** Dropped `strictPluginOnlyCustomization` from the
  default managed settings — that flag disables developers' own user/project MCP
  servers, skills, and agents. Enforcement is preserved by `allowManagedHooksOnly`
  alone. (Root cause of a Windows 11 user's "MCP stopped working" report.)

## [0.1.4]

### Changed
- Reached 100% test coverage; made the CLI injectable/testable via
  `run(argv, io)`; developer-facing README.

## [0.1.3]

### Fixed
- Block decisions no longer silently drop user feedback; use `process.exitCode`
  instead of `process.exit()` so piped stdout is not truncated.

## [0.1.2]

### Changed
- Added an npm `files` allowlist to trim the published package.

## [0.1.1]

### Changed
- Version bump.

## [0.1.0]

### Added
- Initial release: PHI-safety `UserPromptSubmit` guard packaged as the
  `inverita-guard` CLI, with a plugin marketplace and managed-settings
  enforcement path.

[0.1.10]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.10
[0.1.9]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.9
[0.1.8]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.8
[0.1.7]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.7
[0.1.6]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.6
[0.1.5]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.5
[0.1.4]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.4
[0.1.3]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.3
[0.1.2]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.2
[0.1.1]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.1
[0.1.0]: https://github.com/InVeritaSoft/inverita-guardrail/releases/tag/v0.1.0
