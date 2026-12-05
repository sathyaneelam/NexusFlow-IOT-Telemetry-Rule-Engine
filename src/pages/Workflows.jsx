import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Plus,
  Search,
  MoreHorizontal,
  Workflow,
  Clock,
  Activity,
} from "lucide-react";
import {
  deleteWorkflow,
  getWorkflows,
  updateWorkflowStatus,
} from "../utils/workflows";

function Workflows() {
  const navigate = useNavigate();
  const [workflows, setWorkflows] = useState(getWorkflows);

  useEffect(() => {
    const refreshWorkflows = () => setWorkflows(getWorkflows());

    window.addEventListener("workflows-updated", refreshWorkflows);
    window.addEventListener("storage", refreshWorkflows);

    return () => {
      window.removeEventListener("workflows-updated", refreshWorkflows);
      window.removeEventListener("storage", refreshWorkflows);
    };
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const handleStatusChange = (id, currentStatus) => {
    const nextStatus = currentStatus === "Active" ? "Paused" : "Active";

    setWorkflows(updateWorkflowStatus(id, nextStatus));
  };

  const filteredWorkflows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    if (!term) return workflows;

    return workflows.filter((item) =>
      `${item.name} ${item.description || ""}`
        .toLowerCase()
        .includes(term)
    );
  }, [workflows, searchTerm]);

  const activeCount = workflows.filter(
    (item) => item.status === "Active"
  ).length;

  const pausedCount = workflows.filter(
    (item) => item.status === "Paused"
  ).length;

  const formatUpdated = (date) => {
    if (!date) return "Recently";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "Recently";

    return parsedDate.toLocaleString();
  };

  const handleDelete = (id) => {
    if (!window.confirm("Delete this workflow?")) return;

    setWorkflows(deleteWorkflow(id));
  };

  return (
    <div className="page-content">
      <section className="page-heading">
        <div>
          <div className="eyebrow">AUTOMATION MANAGEMENT</div>
          <h1>Workflows</h1>
          <p>Create, manage and monitor your industrial automation rules.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => navigate("/workflows/builder")}
        >
          <Plus size={16} />
          Create workflow
        </button>
      </section>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Total workflows</span>
            <Workflow size={18} />
          </div>
          <div className="stat-value">{workflows.length}</div>
          <div className="stat-note">Saved in this browser</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Active workflows</span>
            <Activity size={18} />
          </div>
          <div className="stat-value">{activeCount}</div>
          <div className="stat-note">Marked as active</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Paused workflows</span>
            <Clock size={18} />
          </div>
          <div className="stat-value">{pausedCount}</div>
          <div className="stat-note">Marked as paused</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Executions today</span>
            <Activity size={18} />
          </div>
          <div className="stat-value">—</div>
          <div className="stat-note">Execution tracking not connected</div>
        </div>
      </section>

      <section className="panel sensors-panel">
        <div className="panel-heading sensor-heading">
          <div>
            <span className="panel-kicker">YOUR AUTOMATIONS</span>
            <h2>All workflows</h2>
            <p>Manage your configured automation rules</p>
          </div>

          <button
            className="select-button"
            onClick={() => {
              setSearchOpen((open) => !open);
              setSearchTerm("");
            }}
          >
            <Search size={15} />
            Search workflows
          </button>
        </div>

        {searchOpen && (
          <div style={{ padding: "0 20px 16px" }}>
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search by workflow name..."
              aria-label="Search workflows"
              style={{ width: "100%", maxWidth: "360px" }}
              autoFocus
            />
          </div>
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>WORKFLOW</th>
                <th>CONNECTED DEVICE</th>
                <th>STATUS</th>
                <th>LAST UPDATED</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {filteredWorkflows.map((item) => {
                const device = item.nodes
                  ?.filter((node) => node.type === "sensor")
                  .map((node) => node.data?.device)
                  .filter(Boolean)
                  .join(", ");

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="sensor-name">
                        <div className="sensor-icon">
                          <Workflow size={16} />
                        </div>
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/workflows/builder?id=${item.id}`)
                            }
                            style={{
                              border: 0,
                              padding: 0,
                              background: "none",
                              cursor: "pointer",
                              fontWeight: 600,
                              textAlign: "left",
                            }}
                          >
                            {item.name}
                          </button>
                          <small>{item.description || "Automation workflow"}</small>
                        </div>
                      </div>
                    </td>

                    <td className="location-cell">{device || "—"}</td>

                    <td>
                      <span
                        className={`device-status ${(item.status || "Draft").toLowerCase()}`}
                      >
                        <span />
                        {item.status || "Draft"}
                      </span>
                    </td>

                    <td className="location-cell">
                      {formatUpdated(item.updatedAt)}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="select-button"
                        onClick={() =>
                          handleStatusChange(item.id, item.status || "Draft")
                        }
                      >
                        {item.status === "Active" ? "Pause" : "Activate"}
                      </button>

                      <button
                        className="more-button"
                        aria-label={`Delete ${item.name}`}
                        title="Delete workflow"
                        onClick={() => handleDelete(item.id)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredWorkflows.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "32px" }}>
                    {workflows.length === 0
                      ? "No saved workflows yet. Create your first workflow to get started."
                      : "No workflows match your search."}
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

export default Workflows;
