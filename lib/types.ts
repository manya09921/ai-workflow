export type Answer = "YES" | "NO";

export type NodeKind = "decision" | "outcome";

/** Data carried by every React Flow node in this app. */
export interface WFNodeData extends Record<string, unknown> {
  label: string;
  /** Decision nodes: the yes/no question sent to the LLM. Outcome nodes: free-text description. */
  prompt: string;
  /** Execution overlay (set by the UI from the run state; never persisted). */
  status?: NodeStatus;
  answer?: Answer;
}

export type NodeStatus = "idle" | "running" | "done" | "error";

/** Minimal serialisable graph that is sent to the Inngest function. */
export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  prompt: string;
}
export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  /** Which answer follows this edge. */
  answer: Answer;
}
export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  startId: string;
}

export interface LogEntry {
  ts: number;
  level: "info" | "error";
  nodeId?: string;
  message: string;
}

export interface StepRecord {
  order: number;
  nodeId: string;
  label: string;
  kind: NodeKind;
  answer?: Answer;
  /** Raw model output, kept for debugging. */
  raw?: string;
  mode?: "openai" | "mock";
  nextNodeId?: string | null;
  durationMs: number;
}

export type RunStatus = "queued" | "running" | "completed" | "failed";

export interface RunState {
  id: string;
  status: RunStatus;
  input: string;
  startedAt: number;
  finishedAt?: number;
  currentNodeId?: string | null;
  /** Node ids in the order they were executed. */
  order: string[];
  steps: StepRecord[];
  logs: LogEntry[];
  error?: string;
}
