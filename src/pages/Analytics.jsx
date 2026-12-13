import { useEffect, useMemo, useState } from "react";

import {
  Workflow,
  PlayCircle,
  Radio,
  Bell,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

import { getWorkflows } from "../utils/workflows";

const DEVICES_KEY = "nexusflow-devices";
const ALERTS_KEY = "nexusflow-alerts";

function loadList(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (Array.isArray(saved)) return saved;
  } catch {
    // Corrupt save — treat as empty.
  }
  return [];
}

function countBy(items, getKey) {
  const counts = {};
  items.forEach((item) => {
    const key = getKey(item) || "Unknown";
    counts[key] = (counts[key] || 0) + 1;
  });
  return counts;
}

const tooltipStyle = {
  border: "1px solid #E7E9E3",
  borderRadius: 8,
  fontSize: 12,
};

function Analytics() {
  const [workflows, setWorkflows] = useState(getWorkflows);
  const [devices, setDevices] = useState(() => loadList(DEVICES_KEY));
  const [alerts, setAlerts] = useState(() => loadList(ALERTS_KEY));

  useEffect(() => {
    const refresh = () => {
      setWorkflows(getWorkflows());
      setDevices(loadList(DEVICES_KEY));
      setAlerts(loadList(ALERTS_KEY));
    };

    window.addEventListener("workflows-updated", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      window.removeEventListener("workflows-updated", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const activeWorkflows = workflows.filter(
    (item) => item.status === "Active"
  ).length;

  const pausedWorkflows = workflows.filter(
    (item) => item.status === "Paused"
  ).length;

  const draftWorkflows = workflows.length - activeWorkflows - pausedWorkflows;

  const openAlerts = alerts.filter(
    (item) => item.status !== "Resolved"
  ).length;

  const criticalAlerts = alerts.filter(
    (item) => item.severity === "Critical" && item.status !== "Resolved"
  ).length;

  const workflowStatusData = useMemo(
    () => [
      { name: "Active", count: activeWorkflows },
      { name: "Paused", count: pausedWorkflows },
      { name: "Draft", count: draftWorkflows },
    ],
    [activeWorkflows, pausedWorkflows, draftWorkflows]
  );

  const alertSeverityData = useMemo(() => {
    const counts = countBy(alerts, (item) => item.severity);
    return ["Critical", "Warning", "Success", "Information"].map((name) => ({
      name,
      count: counts[name] || 0,
    }));
  }, [alerts]);

  const deviceStatusData = useMemo(() => {
    const counts = countBy(devices, (item) => item.status);
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [devices]);

  const severityColors = {
    Critical: "#c0564b",
    Warning: "#d5a45c",
    Success: "#648675",
    Information: "#8aa79a",
  };

  return (
    <div className="page-content">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SYSTEM INSIGHTS</div>
          <h1>Analytics</h1>
          <p>Live counts from your workflows, devices and alerts.</p>
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Total workflows</span>
            <Workflow size={18} />
          </div>
          <div className="stat-value">{workflows.length}</div>
          <div className="stat-note">
            {activeWorkflows} active, {pausedWorkflows} paused
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Active workflows</span>
            <PlayCircle size={18} />
          </div>
          <div className="stat-value">{activeWorkflows}</div>
          <div className="stat-note">Out of {workflows.length} total</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Registered devices</span>
            <Radio size={18} />
          </div>
          <div className="stat-value">{devices.length}</div>
          <div className="stat-note">
            {devices.length === 0
              ? "Add devices from the Devices page"
              : "Sensors in your fleet"}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Open alerts</span>
            <Bell size={18} />
          </div>
          <div className="stat-value">{openAlerts}</div>
          <div className="stat-note">
            {criticalAlerts} critical needing attention
          </div>
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">WORKFLOWS</span>
              <h2>Workflows by status</h2>
              <p>How your workflows are distributed right now</p>
            </div>
          </div>

          <div className="chart-summary">
            <strong>{workflows.length}</strong>
            <span className="summary-caption">Total workflows</span>
          </div>

          {workflows.length === 0 ? (
            <p style={{ padding: "24px 0", color: "#6b7268" }}>
              No workflows yet. Create one from the Workflows page and it will
              show up here.
            </p>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workflowStatusData}>
                  <CartesianGrid stroke="#ECEDE8" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="#648675" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">ALERTS</span>
              <h2>Alerts by severity</h2>
              <p>Severity mix across all recorded alerts</p>
            </div>
          </div>

          <div className="chart-summary">
            <strong>{alerts.length}</strong>
            <span className="summary-caption">Total alerts</span>
          </div>

          {alerts.length === 0 ? (
            <p style={{ padding: "24px 0", color: "#6b7268" }}>
              No alerts recorded yet. Open the Alerts page to load them.
            </p>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={alertSeverityData}>
                  <CartesianGrid stroke="#ECEDE8" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" radius={[5, 5, 0, 0]}>
                    {alertSeverityData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={severityColors[entry.name] || "#648675"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">DEVICES</span>
              <h2>Devices by status</h2>
              <p>Current health of your registered sensors</p>
            </div>
          </div>

          <div className="chart-summary">
            <strong>{devices.length}</strong>
            <span className="summary-caption">Registered devices</span>
          </div>

          {devices.length === 0 ? (
            <p style={{ padding: "24px 0", color: "#6b7268" }}>
              No devices yet. Add one from the Devices page and it will show
              up here.
            </p>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deviceStatusData}>
                  <CartesianGrid stroke="#ECEDE8" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="#d5a45c" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default Analytics;
