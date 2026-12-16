# NexusFlow — Demo Guide

A 3-minute walkthrough of the NexusFlow frontend. Live deployment:
https://nexusflow-zaid.onrender.com (branch `zaid-Frontend`, auto-deploys on push)

## Before the demo (5 minutes)

- Open the live link once, about 10 minutes early — free-tier sites can be
  slow on first load. Keep `npm run dev` ready locally as a backup.
- Check the Dashboard numbers look sane. Data lives in the browser's
  LocalStorage, so demo from the same browser used for testing.
- Keep the GitHub repository open on branch `zaid-Frontend` in a second tab,
  in case the code or commit history is asked about.

## Walkthrough (in this order)

1. **Dashboard** — "This is NexusFlow, a visual IoT telemetry monitoring and
   rule engine frontend I built during my Infotact internship. Every count
   here is computed from the actual saved data — nothing is hardcoded."
2. **Devices** — Add one device live, then delete it. "Total, normal,
   warnings and readings recalculate from the real list. If everything is
   deleted, there is a proper empty state instead of fake numbers."
3. **Workflow Builder** — Open two workflows and switch between them. "Each
   workflow keeps its own separate draft, so switching workflows never mixes
   up unsaved work."
4. **Alerts** — Acknowledge or resolve one alert, and use the severity
   filter. "Statistics update live as alerts are acted on."
5. **Analytics** — "Analytics calculates real numbers and charts from the
   saved workflows, devices and alerts, with empty states when there is no
   data yet."
6. **Settings + close** — Change the workspace name and reload the page.
   "Settings are saved and restored on reload. To be clear about scope: this
   is a frontend-only build. Data persists in the browser's LocalStorage, so
   Active/Paused is a saved frontend state, not real rule execution yet. The
   natural next step is connecting a backend API and real telemetry."

## Common questions

- **Where is the data stored?** Browser LocalStorage. It survives reloads on
  the same browser; there is no database yet.
- **Is there a backend?** Not in this scope — this branch is the frontend.
  The UI is ready to connect to an API.
- **Does Active really run the workflow?** No — honestly, it is a saved state
  reflected across Dashboard and Analytics. Real execution needs the backend
  rule engine.
- **How do the statistics stay correct?** They are computed from the saved
  lists on every render, not stored as separate numbers, so they cannot drift.
- **Tech stack?** React with Vite and JavaScript, React Router for pages,
  React Flow for the workflow canvas, Recharts for analytics, LocalStorage
  for persistence, deployed as a Render static site with auto-deploy on push.

## Honest scope

No backend, database, WebSocket or live-sensor integration yet, and no real
rule execution. If a feature is not built, say so plainly — one honest line
beats an exaggeration that gets caught in one follow-up question.
