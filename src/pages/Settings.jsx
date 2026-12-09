import { useState } from "react";
import { User, Bell, Shield, Building2, Save } from "lucide-react";

const SETTINGS_KEY = "nexusflow-settings";

const defaultSettings = {
  workspaceName: "Acme Industries",
  notifications: {
    criticalAlerts: true,
    warnings: true,
    weeklySummary: false,
  },
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (!saved) return defaultSettings;
    return {
      ...defaultSettings,
      ...saved,
      notifications: {
        ...defaultSettings.notifications,
        ...(saved.notifications || {}),
      },
    };
  } catch {
    return defaultSettings;
  }
}

function Settings() {
  const [settings, setSettings] = useState(loadSettings);
  const [saveMessage, setSaveMessage] = useState("");

  const handleSave = () => {
    const trimmedName = settings.workspaceName.trim();
    const toSave = {
      ...settings,
      workspaceName: trimmedName || defaultSettings.workspaceName,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(toSave));
    setSettings(toSave);
    setSaveMessage(`Settings saved · ${new Date().toLocaleTimeString()}`);
  };

  const updateWorkspaceName = (value) => {
    setSettings((current) => ({ ...current, workspaceName: value }));
    setSaveMessage("");
  };

  const toggleNotification = (key) => {
    setSettings((current) => ({
      ...current,
      notifications: {
        ...current.notifications,
        [key]: !current.notifications[key],
      },
    }));
    setSaveMessage("");
  };

  return (
    <div className="page-content">
      <section className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE CONFIGURATION</div>
          <h1>Settings</h1>
          <p>Manage your workspace preferences and account information.</p>
        </div>
      </section>

      <section className="panel sensors-panel">
        <div className="panel-heading">
          <div>
            <span className="panel-kicker">GENERAL</span>
            <h2>Workspace settings</h2>
            <p>Basic information about your workspace</p>
          </div>
          <Building2 size={20} />
        </div>

        <div className="workflow-list">
          <div className="workflow-item">
            <div className="workflow-icon"><Building2 size={17} /></div>
            <div className="workflow-info">
              <strong>Workspace name</strong>
              <input
                value={settings.workspaceName}
                onChange={(event) => updateWorkspaceName(event.target.value)}
                aria-label="Workspace name"
                style={{
                  width: "100%",
                  maxWidth: "320px",
                  padding: "8px 10px",
                  border: "1px solid #E7E9E3",
                  borderRadius: "8px",
                  fontSize: "14px",
                  marginTop: "4px",
                }}
              />
            </div>
          </div>

          <div className="workflow-item">
            <div className="workflow-icon"><User size={17} /></div>
            <div className="workflow-info">
              <strong>Account</strong>
              <small>Mohammed Zaid · Frontend Developer</small>
            </div>
          </div>

          <div className="workflow-item">
            <div className="workflow-icon"><Bell size={17} /></div>
            <div className="workflow-info">
              <strong>Notifications</strong>
              <small>Manage system notification preferences</small>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  marginTop: "10px",
                }}
              >
                <label
                  style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px" }}
                >
                  <input
                    type="checkbox"
                    checked={settings.notifications.criticalAlerts}
                    onChange={() => toggleNotification("criticalAlerts")}
                  />
                  Critical alerts
                </label>
                <label
                  style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px" }}
                >
                  <input
                    type="checkbox"
                    checked={settings.notifications.warnings}
                    onChange={() => toggleNotification("warnings")}
                  />
                  Warning alerts
                </label>
                <label
                  style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px" }}
                >
                  <input
                    type="checkbox"
                    checked={settings.notifications.weeklySummary}
                    onChange={() => toggleNotification("weeklySummary")}
                  />
                  Weekly summary
                </label>
              </div>
            </div>
          </div>

          <div className="workflow-item">
            <div className="workflow-icon"><Shield size={17} /></div>
            <div className="workflow-info">
              <strong>Security</strong>
              <small>Account security and access preferences</small>
            </div>
          </div>
        </div>

        <div style={{ padding: "20px 0 0", display: "flex", alignItems: "center", gap: "12px" }}>
          <button className="primary-button" onClick={handleSave}>
            <Save size={16} />
            Save settings
          </button>
          {saveMessage && (
            <span style={{ fontSize: "13px", color: "#648675" }}>{saveMessage}</span>
          )}
        </div>
      </section>
    </div>
  );
}

export default Settings;
