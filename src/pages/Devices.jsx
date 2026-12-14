import { useEffect, useState } from "react";

import {
  Plus,
  Radio,
  Thermometer,
  Activity,
  MoreHorizontal,
  Wifi,
} from "lucide-react";

const DEVICES_KEY = "nexusflow-devices";

const seedDevices = [
  {
    id: "SNS-001",
    name: "Boiler Temperature",
    location: "Production Unit A",
    reading: "74.2",
    unit: "°C",
    status: "Normal",
    type: "Temperature sensor",
  },

  {
    id: "SNS-002",
    name: "Motor Vibration",
    location: "Production Unit B",
    reading: "2.4",
    unit: "mm/s",
    status: "Normal",
    type: "Vibration sensor",
  },

  {
    id: "SNS-003",
    name: "Pressure Sensor",
    location: "Cooling System",
    reading: "86.5",
    unit: "PSI",
    status: "Warning",
    type: "Pressure sensor",
  },

  {
    id: "SNS-004",
    name: "Humidity Sensor",
    location: "Storage Facility",
    reading: "48.2",
    unit: "%",
    status: "Normal",
    type: "Humidity sensor",
  },
];

const sensorTypes = [
  "Temperature sensor",
  "Vibration sensor",
  "Pressure sensor",
  "Humidity sensor",
  "Other sensor",
];

const inputStyle = {
  width: "100%",
  padding: "8px 10px",
  border: "1px solid #E7E9E3",
  borderRadius: "8px",
  fontSize: "14px",
  fontFamily: "inherit",
  background: "#fff",
};

function loadDevices() {
  try {
    const saved = JSON.parse(localStorage.getItem(DEVICES_KEY) || "null");
    if (Array.isArray(saved)) return saved;
  } catch {
    // Corrupt save — fall through to the seed list.
  }
  return seedDevices;
}

// Next free id: SNS-005 after SNS-001..SNS-004, even after deletions.
function nextDeviceId(devices) {
  const maxNumber = devices.reduce((max, device) => {
    const match = /^SNS-(\d+)$/.exec(device.id || "");
    return match ? Math.max(max, parseInt(match[1], 10)) : max;
  }, 0);
  return `SNS-${String(maxNumber + 1).padStart(3, "0")}`;
}

function Devices() {
  const [devices, setDevices] = useState(loadDevices);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    name: "",
    location: "",
    type: "Temperature sensor",
    reading: "",
    unit: "",
    status: "Normal",
  });

  useEffect(() => {
    localStorage.setItem(DEVICES_KEY, JSON.stringify(devices));
  }, [devices]);

  const warningCount = devices.filter(
    (device) => device.status === "Warning",
  ).length;
  const normalCount = devices.filter(
    (device) => device.status === "Normal",
  ).length;
  const readingsCount = devices.filter(
    (device) => String(device.reading ?? "").trim() !== "",
  ).length;

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setMessage("");
  };

  const handleAddDevice = (event) => {
    event.preventDefault();

    const name = form.name.trim();
    const location = form.location.trim();
    if (!name || !location) {
      setMessage("Device name and location are required.");
      return;
    }

    const newDevice = {
      id: nextDeviceId(devices),
      name,
      location,
      type: form.type,
      reading: form.reading.trim() || "0",
      unit: form.unit.trim() || "—",
      status: form.status,
    };

    setDevices((current) => [...current, newDevice]);
    setForm({
      name: "",
      location: "",
      type: "Temperature sensor",
      reading: "",
      unit: "",
      status: "Normal",
    });
    setShowForm(false);
    setMessage(`Device added · ${newDevice.id} ${newDevice.name}`);
  };

  const handleDelete = (device) => {
    const confirmed = window.confirm(
      `Delete ${device.name} (${device.id})? This cannot be undone.`,
    );
    if (!confirmed) return;
    setDevices((current) =>
      current.filter((item) => item.id !== device.id),
    );
    setMessage(`Device deleted · ${device.id} ${device.name}`);
  };

  return (
    <div className="page-content">
      <section className="page-heading">
        <div>
          <div className="eyebrow">DEVICE MANAGEMENT</div>
          <h1>Devices</h1>
          <p>Monitor and manage your connected industrial sensors.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => {
            setShowForm((current) => !current);
            setMessage("");
          }}
        >
          <Plus size={16} />
          Add device
        </button>
      </section>

      {message && (
        <p style={{ fontSize: "13px", color: "#648675", margin: "0 0 16px" }}>
          {message}
        </p>
      )}

      {showForm && (
        <section className="panel sensors-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">NEW DEVICE</span>
              <h2>Add device</h2>
              <p>Saved in this browser — it stays after a reload.</p>
            </div>
          </div>

          <form
            onSubmit={handleAddDevice}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
              padding: "4px 0 8px",
            }}
          >
            <label style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
              Device name *
              <input
                style={inputStyle}
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                placeholder="e.g. Conveyor Temperature"
                aria-label="Device name"
              />
            </label>

            <label style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
              Location *
              <input
                style={inputStyle}
                value={form.location}
                onChange={(event) =>
                  updateForm("location", event.target.value)
                }
                placeholder="e.g. Production Unit C"
                aria-label="Location"
              />
            </label>

            <label style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
              Type
              <select
                style={inputStyle}
                value={form.type}
                onChange={(event) => updateForm("type", event.target.value)}
                aria-label="Sensor type"
              >
                {sensorTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
              Last reading
              <input
                style={inputStyle}
                value={form.reading}
                onChange={(event) => updateForm("reading", event.target.value)}
                placeholder="e.g. 36.5"
                aria-label="Last reading"
              />
            </label>

            <label style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
              Unit
              <input
                style={inputStyle}
                value={form.unit}
                onChange={(event) => updateForm("unit", event.target.value)}
                placeholder="e.g. °C"
                aria-label="Unit"
              />
            </label>

            <label style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
              Status
              <select
                style={inputStyle}
                value={form.status}
                onChange={(event) => updateForm("status", event.target.value)}
                aria-label="Status"
              >
                <option value="Normal">Normal</option>
                <option value="Warning">Warning</option>
              </select>
            </label>

            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: "10px",
                gridColumn: "1 / -1",
              }}
            >
              <button className="primary-button" type="submit">
                <Plus size={16} />
                Save device
              </button>
              <button
                className="select-button"
                type="button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Total devices</span>
            <Radio size={18} />
          </div>
          <div className="stat-value">{devices.length}</div>
          <div className="stat-note">Registered devices</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Normal devices</span>
            <Wifi size={18} />
          </div>
          <div className="stat-value">{normalCount}</div>
          <div className="stat-note">Reporting normally</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Warnings</span>
            <Activity size={18} />
          </div>
          <div className="stat-value">
            {String(warningCount).padStart(2, "0")}
          </div>
          <div className="stat-note">Require attention</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Sensor readings</span>
            <Thermometer size={18} />
          </div>
          <div className="stat-value">{readingsCount}</div>
          <div className="stat-note">With a latest reading saved</div>
        </div>
      </section>

      <section className="panel sensors-panel">
        <div className="panel-heading sensor-heading">
          <div>
            <span className="panel-kicker">CONNECTED HARDWARE</span>
            <h2>All devices</h2>
            <p>Current status and latest sensor readings</p>
          </div>

          <button className="select-button">All devices</button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>DEVICE</th>
                <th>LOCATION</th>
                <th>TYPE</th>
                <th>LAST READING</th>
                <th>STATUS</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {devices.map((device) => (
                <tr key={device.id}>
                  <td>
                    <div className="sensor-name">
                      <div className="sensor-icon">
                        <Thermometer size={16} />
                      </div>
                      <div>
                        <strong>{device.name}</strong>
                        <small>{device.id}</small>
                      </div>
                    </div>
                  </td>

                  <td className="location-cell">{device.location}</td>

                  <td className="location-cell">{device.type}</td>

                  <td className="reading-cell">
                    {device.reading}
                    <span>{device.unit}</span>
                  </td>

                  <td>
                    <span
                      className={`device-status ${device.status.toLowerCase()}`}
                    >
                      <span />
                      {device.status}
                    </span>
                  </td>

                  <td>
                    <button
                      className="more-button"
                      aria-label={`Delete ${device.name}`}
                      title={`Delete ${device.name}`}
                      onClick={() => handleDelete(device)}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                  </td>
                </tr>
              ))}

              {devices.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    style={{ textAlign: "center", padding: "24px" }}
                  >
                    No devices yet — use the Add device button to add your
                    first sensor.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default Devices;
