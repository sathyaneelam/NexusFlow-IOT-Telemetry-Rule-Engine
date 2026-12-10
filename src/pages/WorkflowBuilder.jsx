
import { useCallback, useEffect, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  addEdge,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";
import "../WorkflowBuilder.css";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getWorkflows, saveWorkflow } from "../utils/workflows";

function SensorNode({ data }) {
  return (
    <div className="builder-node sensor-node">
      <Handle type="target" position={Position.Left} />

      <div className="builder-node-heading">
        <span className="node-icon sensor-icon">S</span>
        <span>Sensor</span>
        <span className="node-status">●</span>
      </div>

      <p>{data.label}</p>
      <small>{data.device}</small>

      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function ConditionNode({ data }) {
  return (
    <div className="builder-node condition-node">
      <Handle type="target" position={Position.Left} />

      <div className="builder-node-heading">
        <span className="node-icon condition-icon">?</span>
        <span>Condition</span>
      </div>

      <p>{data.label}</p>
      <small>
        {data.operator || ">"} {data.threshold ?? 30}°C
      </small>

      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = {
  sensor: SensorNode,
  condition: ConditionNode,
};

const initialNodes = [
  {
    id: "sensor-1",
    type: "sensor",
    position: { x: 100, y: 150 },
    data: {
      label: "Temperature Sensor",
      device: "TEMP-001",
    },
  },
  {
    id: "condition-1",
    type: "condition",
    position: { x: 420, y: 150 },
    data: {
      label: "Temperature",
      operator: ">",
      threshold: 30,
    },
  },
];

const initialEdges = [
  {
    id: "sensor-condition",
    source: "sensor-1",
    target: "condition-1",
    animated: true,
  },
];

function WorkflowBuilder() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedWorkflowId = searchParams.get("id");
  const existingWorkflow = requestedWorkflowId
    ? getWorkflows().find((workflow) => workflow.id === requestedWorkflowId)
    : null;

  // One draft per workflow: the key carries this workflow's id, so
  // editing one workflow can never leak its unsaved nodes/edges into
  // another workflow (or a new one). A workflow without an id yet
  // uses the "new" draft slot.
  const nodesDraftKey = `nexusflow-workflow-draft:${requestedWorkflowId || "new"}:nodes`;
  const edgesDraftKey = `nexusflow-workflow-draft:${requestedWorkflowId || "new"}:edges`;

  const readDraft = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") || fallback;
    } catch {
      return fallback;
    }
  };

  // Draft first: if this workflow has unsaved work, resume it.
  // Otherwise load the saved nodes, or the starter template for a new one.
  const [nodes, setNodes, onNodesChange] = useNodesState(
    readDraft(nodesDraftKey, existingWorkflow?.nodes || initialNodes)
  );

  const [edges, setEdges, onEdgesChange] = useEdgesState(
    readDraft(edgesDraftKey, existingWorkflow?.edges || initialEdges)
  );

  useEffect(() => {
    localStorage.setItem(nodesDraftKey, JSON.stringify(nodes));
  }, [nodes, nodesDraftKey]);

  useEffect(() => {
    localStorage.setItem(edgesDraftKey, JSON.stringify(edges));
  }, [edges, edgesDraftKey]);

  const [workflowName, setWorkflowName] = useState(
    existingWorkflow?.name || "New Automation"
  );
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [workflowId, setWorkflowId] = useState(existingWorkflow?.id || null);
  const [saveStatus, setSaveStatus] = useState(
    existingWorkflow ? "Saved" : "Draft"
  );




  const selectedNode = nodes.find(
    (node) => node.id === selectedNodeId
  );

  const updateNodeField = (field, value) => {
    setNodes((currentNodes) =>
      currentNodes.map((node) =>
        node.id === selectedNodeId
          ? {
              ...node,
              data: { ...node.data, [field]: value },
            }
          : node
      )
    );
  };

  const handleSave = () => {
    if (!workflowName.trim()) {
      alert("Please enter a workflow name.");
      return;
    }

    const saved = saveWorkflow({
      id: workflowId || undefined,
      name: workflowName.trim(),
      description: `${nodes.length} nodes · ${edges.length} connections`,
      nodes,
      edges,
      status: "Draft",
    });

    setWorkflowId(saved.id);
    setSaveStatus("Saved");
    // This workflow now has a real id, so the "new" draft slot is done —
    // clear it so it can never leak into the next new workflow.
    // (This workflow's own draft stays; it matches the saved state now
    // and keeps tracking any further edits.)
    localStorage.removeItem("nexusflow-workflow-draft:new:nodes");
    localStorage.removeItem("nexusflow-workflow-draft:new:edges");
    navigate(`/workflows/builder?id=${saved.id}`, { replace: true });
  };

  const onConnect = useCallback(
    (connection) => {
      setEdges((currentEdges) =>
        addEdge(
          { ...connection, animated: true },
          currentEdges
        )
      );
    },
    [setEdges]
  );

  const addNode = (type) => {
    const id = `${type}-${Date.now()}`;

    const newNode = {
      id,
      type,
      position: {
        x: 180 + Math.random() * 180,
        y: 100 + Math.random() * 180,
      },
      data:
        type === "sensor"
          ? {
              label: "New Sensor",
              device: "Select a device",
            }
          : {
              label: "New Condition",
              operator: ">",
              threshold: 30,
            },
    };

    setNodes((currentNodes) => [...currentNodes, newNode]);
  };

  return (
    <div className="page-content builder-page">
      <div className="builder-topbar">
        <div>
          <div className="builder-breadcrumb">
            Workflows / <span>Builder</span>
          </div>

          <input
            className="workflow-name-input"
            value={workflowName}
            onChange={(event) => setWorkflowName(event.target.value)}
            aria-label="Workflow name"
          />

          <p className="builder-subtitle">
            Design your automation by connecting nodes
          </p>
        </div>

        <div className="builder-actions">
          <span className="draft-status">● {saveStatus}</span>
          <button className="builder-save-button" onClick={handleSave}>
            Save workflow
          </button>
        </div>
      </div>

      <div className="builder-workspace">
        <aside className="node-sidebar">
          <div className="node-sidebar-heading">
            <h3>Node Library</h3>
            <p>Build your automation</p>
          </div>

          <div className="node-category">
            <span>INPUTS</span>
            <button
              className="node-library-item"
              onClick={() => addNode("sensor")}
            >
              <span className="node-icon sensor-icon">S</span>
              <span>
                <strong>Sensor</strong>
                <small>Receive device data</small>
              </span>
              <b>+</b>
            </button>
          </div>

          <div className="node-category">
            <span>LOGIC</span>
            <button
              className="node-library-item"
              onClick={() => addNode("condition")}
            >
              <span className="node-icon condition-icon">?</span>
              <span>
                <strong>Condition</strong>
                <small>Evaluate a rule</small>
              </span>
              <b>+</b>
            </button>
          </div>

          <div className="node-sidebar-note">
            <strong>How to connect</strong>
            <p>
              Drag from the small circle on one node to another node's circle.
            </p>
          </div>
        </aside>

        <div className="builder-canvas">
          <div className="canvas-label">
            <span>WORKFLOW CANVAS</span>
            <span>{nodes.length} nodes · {edges.length} connections</span>
          </div>

          <ReactFlow
          colorMode="light"
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => setSelectedNodeId(null)}
            fitView
            fitViewOptions={{ padding: 0.25 }}
          >
            <Background color="#d9ded8" gap={22} size={1} />
            <Controls />
            <MiniMap
              nodeColor={(node) =>
                node.type === "sensor" ? "#648b78" : "#d5a45c"
              }
            />
          </ReactFlow>
        </div>

        {selectedNode && (
          <aside className="node-config-panel">
            <div className="config-heading">
              <h3>Configure {selectedNode.type}</h3>
              <button onClick={() => setSelectedNodeId(null)}>×</button>
            </div>

            <div className="config-fields">
              <label>Node Name</label>
              <input
                value={selectedNode.data.label || ""}
                onChange={(event) =>
                  updateNodeField("label", event.target.value)
                }
              />

              {selectedNode.type === "sensor" && (
                <>
                  <label>Device ID</label>
                  <input
                    value={selectedNode.data.device || ""}
                    onChange={(event) =>
                      updateNodeField("device", event.target.value)
                    }
                  />
                </>
              )}

              {selectedNode.type === "condition" && (
                <>
                  <label>Operator</label>
                  <select
                    value={selectedNode.data.operator || ">"}
                    onChange={(event) =>
                      updateNodeField("operator", event.target.value)
                    }
                  >
                    <option value=">">Greater than (&gt;)</option>
                    <option value="<">Less than (&lt;)</option>
                    <option value=">=">Greater or equal (&gt;=)</option>
                    <option value="<=">Less or equal (&lt;=)</option>
                    <option value="==">Equal to (==)</option>
                  </select>

                  <label>Threshold (°C)</label>
                  <input
                    type="number"
                    value={selectedNode.data.threshold ?? 30}
                    onChange={(event) =>
                      updateNodeField("threshold", Number(event.target.value))
                    }
                  />
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default WorkflowBuilder;
