# NexusFlow-IOT-Telemetry-Rule-Engine

Visual IOT Telemetry Monitoring and Rule Engine

NexusFlow is a frontend web application for monitoring IoT devices and
building telemetry workflows visually. It was built during a Web
Development internship at Infotact Solutions (Ref. ITS/WEB/1753).

**Live demo:** https://nexusflow-zaid.onrender.com

## What it does

- **Dashboard** — overview of workflows, devices, and alerts. Counts
  and lists update automatically whenever data changes on any page.
- **Workflow Builder** — create and edit telemetry workflows on a visual
  canvas. Each workflow keeps its own separate draft, so switching between
  workflows never mixes up unsaved work.
- **Workflows** — activate or pause workflows; the status is saved and
  reflected across the Dashboard and Analytics.
- **Devices** — add and delete sensor devices (name, location, type,
  latest reading). Total, normal, warning, and reading counts are computed
  from the saved device list.
- **Alerts** — acknowledge and resolve alerts, filter by severity, and see
  alert statistics.
- **Analytics** — numbers and charts calculated from the saved
  workflows, devices, and alerts (workflow status, alert severity, device
  status), with proper empty states when there is no data yet.
- **Settings** — workspace name and notification preferences are saved and
  restored on reload.

## How data is stored

This is a frontend-only build. All data (workflows, devices, alerts, and
settings) is persisted in the browser's LocalStorage, so it survives page
reloads on the same browser. There is no backend, database, or live sensor
connection yet — workflow Active/Paused states are saved frontend states,
not real rule execution. Connecting a backend API and real telemetry is the
natural next step.

## Tech stack

- React 19 + Vite
- JavaScript
- React Router
- React Flow (`@xyflow/react`) for the workflow canvas
- Recharts for analytics charts
- Lucide icons
- LocalStorage for persistence
- Deployed on Render (Static Site, auto-deploy on push to `zaid-Frontend`)

## Running locally

```bash
npm install
npm run dev
```

Other scripts:

```bash
npm run lint    # check code quality
npm run build   # production build
npm run preview # preview the production build
```

## Project structure

```
src/
  pages/        Dashboard, Workflow Builder, Workflows, Devices,
                Alerts, Analytics, Settings
  utils/        Shared workflow/device/alert data helpers
```

## Author

Mohammed Zaid — Frontend Developer (branch: `zaid-Frontend`)
Portfolio: https://mdzaid2808.github.io
