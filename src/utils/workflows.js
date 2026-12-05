const STORAGE_KEY = "nexusflow-workflows";

function notifyWorkflowsUpdated() {
  window.dispatchEvent(new Event("workflows-updated"));
}

export function getWorkflows() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveWorkflow(workflow) {
  const workflows = getWorkflows();
  const now = new Date().toISOString();

  const savedWorkflow = {
    ...workflow,
    id: workflow.id || `workflow-${Date.now()}`,
    createdAt: workflow.createdAt || now,
    updatedAt: now,
  };

  const index = workflows.findIndex(
    (item) => item.id === savedWorkflow.id
  );

  if (index >= 0) {
    workflows[index] = savedWorkflow;
  } else {
    workflows.unshift(savedWorkflow);
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(workflows));
  notifyWorkflowsUpdated();

  return savedWorkflow;
}

export function deleteWorkflow(id) {
  const workflows = getWorkflows().filter(
    (workflow) => workflow.id !== id
  );

  localStorage.setItem(STORAGE_KEY, JSON.stringify(workflows));
  notifyWorkflowsUpdated();
  return workflows;
}
export function updateWorkflowStatus(id, status) {
  const workflows = getWorkflows().map((workflow) =>
    workflow.id === id
      ? {
          ...workflow,
          status,
          updatedAt: new Date().toISOString(),
        }
      : workflow
  );

  localStorage.setItem(STORAGE_KEY, JSON.stringify(workflows));
  notifyWorkflowsUpdated();

  return workflows;
}
