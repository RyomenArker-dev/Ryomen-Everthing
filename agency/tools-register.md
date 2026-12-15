# Tools register

Every tool or service the agency uses. Anything **paid** or needing an **account/API key** must be
approved by the owner before use (CLAUDE.md S6). Never write keys here.

| Tool | Purpose | Cost | Account owner | Status | Notes |
|---|---|---|---|---|---|
| GitHub | Source of truth for the system | Free tier | Owner | In use | Keep repo private |
| Claude Code (claude.ai/code) | Primary coding agent | Subscription | Owner | In use | |
| Python 3 (stdlib) | Scripts | Free | — | In use | Preinstalled in cloud sessions |
| Playwright + Chromium | Website screenshots/QA | Free | — | Available in cloud sessions | Preinstalled; not added as a dependency |
| Remotion Agent Skills (remotion-dev/skills) | 14 official skills for code-made videos (`remotion-best-practices` and others) | Free skills; Remotion itself free for individuals and companies of up to 3 people (UNVERIFIED: check remotion.dev/license) | — | Installed 2026-12-09 | Third-party, see skills-lock.json; do not edit |
| YouTube agent skills (pedrambuilds/youtube-agent-skill) | 12 `yt-*` skills: scripts, hooks, titles, thumbnails, Shorts, SEO, comment replies, retention, ideas, stats, upload plan, humanizer | Free, MIT; no account or API key | — | Installed 2026-12-15 | Third-party, see skills-lock.json; do not edit. `yt-thumb`/`yt-shorts` need ffmpeg. `yt-reply`, `yt-retention`, `yt-stats`, `yt-plan` need the Claude in Chrome connector (not connected). Replies post only with approval (S2) |
| GitHub Actions | Automated checks | Free tier minutes | Owner | Configured, see docs/STATUS.md | |
| Google Search Console | SEO data | Free | Client | Not connected | Owner exports data manually |
| Google Business Profile | Local SEO | Free | Client | Not connected | |
| PageSpeed Insights (web) | Performance checks | Free | — | Manual use | |
| ElevenLabs | Text-to-speech voiceovers (stock voices) | Paid (credits per character) | Owner | **Approved by owner 2026-11-06**, in use | Key stored only as a cloud-environment network secret for api.elevenlabs.io (Text to Speech permission). Voice cloning still needs consent (S10) |
| Kokoro (ONNX) | Free offline text-to-speech fallback | Free, open source | — | Used once, not installed permanently | Reinstall per session if needed |
| fal.ai | Talking-head video generation (`talking-head` skill) | Paid | Owner | Not approved | Only with owner approval (S6) and consent (S10) |
| Remotion | Video rendering in some motion skills | Free for individuals/small teams; company licence above that — check current terms | Owner | Not installed | Installed per project, with approval |
| Instagram API (Instagram Login, Graph API v27.0) | Publishing approved posts (`scripts/instagram_post.py`) | Free | Owner (Meta developer app) | Built and tested against a fake server; **not yet tested on a real account** | Token only as a network secret for graph.instagram.com (Authorization: Bearer). Lasts 60 days, then regenerate. Every post needs owner approval (S3) |
| Motion (formerly Framer Motion) | Web animations in `web/starter` | Free, MIT (Motion+ extras are paid, not used) | — | In use (v14.13.0 vendored) | No account needed |
| 21st.dev (MCP) | UI component search, generation and logo search | Free allowance, paid plans beyond it, check current terms | Owner | Connected 2026-11-13 (key saved as network secret; tested: 50 tools listed) | Key only as a cloud-environment network secret for 21st.dev (header x-api-key). Ask before any paid use (S6) |
