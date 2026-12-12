import { useEffect, useState } from "react";

import { Bell, AlertTriangle, CheckCircle2, Info } from "lucide-react";

const ALERTS_KEY = "nexusflow-alerts";

const seedAlerts = [
  {
    id: "ALT-001",
    title: "High pressure detected",
    description: "Pressure reached 86.5 PSI in the Cooling System.",
    time: "10 minutes ago",
    severity: "Warning",
    status: "Active",
  },
  {
    id: "ALT-002",
    title: "Temperature threshold exceeded",
    description: "Boiler Unit A crossed its configured temperature threshold.",
    time: "35 minutes ago",
    severity: "Critical",
    status: "Active",
  },
  {
    id: "ALT-003",
    title: "Workflow executed successfully",
    description: "Vibration monitoring completed its latest execution.",
    time: "1 hour ago",
    severity: "Success",
    status: "Active",
  },
  {
    id: "ALT-004",
    title: "Device connection restored",
    description: "Humidity Sensor is connected again.",
    time: "3 hours ago",
    severity: "Information",
    status: "Active",
  },
];

const severityFilters = ["All", "Critical", "Warning", "Success", "Information"];

const iconBySeverity = {
  Critical: AlertTriangle,
  Warning: AlertTriangle,
  Success: CheckCircle2,
  Information: Info,
};

const smallButtonStyle = {
  padding: "6px 10px",
  border: "1px solid #E7E9E3",
  borderRadius: "8px",
  fontSize: "13px",
  fontFamily: "inherit",
  background: "#fff",
  cursor: "pointer",
};

function loadAlerts() {
  try {
    const saved = JSON.parse(localStorage.getItem(ALERTS_KEY) || "null");
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // Corrupt save — fall through to the seed list.
  }
  return seedAlerts;
}

function Alerts() {
  const [alerts, setAlerts] = useState(loadAlerts);
  const [filter, setFilter] = useState("All");
  const [message, setMessage] = useState("");

  useEffect(() => {
    localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts));
  }, [alerts]);

  const visibleAlerts =
    filter === "All"
      ? alerts
      : alerts.filter((alert) => alert.severity === filter);

  const criticalCount = alerts.filter(
    (alert) => alert.severity === "Critical" && alert.status !== "Resolved",
  ).length;
  const resolvedCount = alerts.filter(
    (alert) => alert.status === "Resolved",
  ).length;
  const unreadCount = alerts.filter(
    (alert) => alert.status === "Active",
  ).length;

  const updateStatus = (id, status) => {
    setAlerts((current) =>
      current.map((alert) =>
        alert.id === id ? { ...alert, status } : alert,
      ),
    );
    const target = alerts.find((alert) => alert.id === id);
    setMessage(
      status === "Resolved"
        ? `Alert resolved · ${target ? target.title : id}`
        : `Alert acknowledged · ${target ? target.title : id}`,
    );
  };

  const markAllAsRead = () => {
    setAlerts((current) =>
      current.map((alert) =>
        alert.status === "Active"
          ? { ...alert, status: "Acknowledged" }
          : alert,
      ),
    );
    setMessage("All active alerts acknowledged.");
  };

  return (
    <div className="page-content">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SYSTEM NOTIFICATIONS</div>
          <h1>Alerts & Events</h1>
          <p>Review important events from your industrial operations.</p>
        </div>
        <button className="select-button" onClick={markAllAsRead}>
          Mark all as read
        </button>
      </section>

      {message ? <p>{message}</p> : null}

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-top"><span>Total alerts</span><Bell size={18} /></div>
          <div className="stat-value">{alerts.length}</div>
          <div className="stat-note">Recorded notifications</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Critical</span><AlertTriangle size={18} /></div>
          <div className="stat-value">{String(criticalCount).padStart(2, "0")}</div>
          <div className="stat-note">Require attention</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Resolved</span><CheckCircle2 size={18} /></div>
          <div className="stat-value">{String(resolvedCount).padStart(2, "0")}</div>
          <div className="stat-note">Successfully resolved</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Unread</span><Info size={18} /></div>
          <div className="stat-value">{String(unreadCount).padStart(2, "0")}</div>
          <div className="stat-note">New notifications</div>
        </div>
      </section>

      <section className="panel sensors-panel">
        <div className="panel-heading sensor-heading">
          <div>
            <span className="panel-kicker">RECENT ACTIVITY</span>
            <h2>All notifications</h2>
            <p>Latest events across your workspace</p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "12px" }}>
          {severityFilters.map((severity) => (
            <button
              key={severity}
              style={{
                ...smallButtonStyle,
                fontWeight: filter === severity ? 700 : 400,
              }}
              onClick={() => setFilter(severity)}
            >
              {severity}
            </button>
          ))}
        </div>

        <div className="workflow-list">
          {visibleAlerts.length === 0 ? (
            <p>No {filter.toLowerCase()} alerts right now.</p>
          ) : (
            visibleAlerts.map((alert) => {
              const Icon = iconBySeverity[alert.severity] || Info;
              return (
                <div className="workflow-item" key={alert.id}>
                  <div className="workflow-icon">
                    <Icon size={17} />
                  </div>
                  <div className="workflow-info">
                    <strong>{alert.title}</strong>
                    <small>{alert.description}</small>
                    <small>
                      {alert.time} · {alert.status}
                    </small>
                  </div>
                  <span className={`device-status ${alert.severity.toLowerCase()}`}>
                    <span />
                    {alert.severity}
                  </span>
                  {alert.status === "Active" ? (
                    <button
                      style={smallButtonStyle}
                      onClick={() => updateStatus(alert.id, "Acknowledged")}
                    >
                      Acknowledge
                    </button>
                  ) : null}
                  {alert.status !== "Resolved" ? (
                    <button
                      style={smallButtonStyle}
                      onClick={() => updateStatus(alert.id, "Resolved")}
                    >
                      Resolve
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

export default Alerts;
