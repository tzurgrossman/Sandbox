# Home Studio rapid feedback

## Critical path

Candidate pushes to `home-studio-*` run **Release ready (static)**: existing syntax-only parser and required model asset integrity, without npm, Playwright, Chromium or screenshot generation. Promote the exact static-passing SHA to main with an authenticated non-force, expected-head update. Do not wait for browser jobs, but fix known substantive blockers before promotion. Target: static gate under one minute of runner time; Pages latency and runner queue are additional and not guaranteed.

GitHub Pages remains branch-based: GITHUB_TOKEN pushes cannot trigger Pages builds. Keep authenticated external promotion; do not force push. A custom Actions-native Pages deployment requires a repository publishing-source change and validation of the entire Sandbox site.

## Independent QA

- Main pushes run the existing full local regression independently.
- **Home Studio live QA** first reports the public HTML byte comparison as a separate job, then runs the existing quick regression and targeted 1920px visual evidence. Public verification is distinct from runtime/visual success.
- Manually dispatch **House Studio smoke** for quick/full candidate debugging when appropriate, not as a mandatory deployment gate. Update qa-views.json with relevant saved views; quick geometry and navigation assertions remain. Manual live QA supports all exterior views.
- Stale runs on the same branch/ref are cancelled. Results JSON records timing/checkpoints. Existing pinned browser tooling cache, sparse checkout and uncompressed seven-day artifacts remain.
- On substantive failure, fix forward or safely revert with a new commit, checking that no newer good release is overwritten. Do not suppress failure or weaken assertions. Report static, public, full regression and visual evidence separately.

See AGENTS.md section 7 for the canonical release procedure.
