import type { Answer, Graph, GraphEdge, GraphNode } from "./types";

export const MAX_STEPS = 25;

export function nextEdge(graph: Graph, nodeId: string, answer: Answer): GraphEdge | undefined {
  return graph.edges.find((e) => e.source === nodeId && e.answer === answer);
}

export function getNode(graph: Graph, id: string): GraphNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}

/** Start node = a node with no incoming edges (first one wins; prefers decision nodes). */
export function findStart(nodes: GraphNode[], edges: { target: string }[]): string | null {
  const targets = new Set(edges.map((e) => e.target));
  const roots = nodes.filter((n) => !targets.has(n.id));
  return (roots.find((n) => n.kind === "decision") ?? roots[0] ?? nodes[0])?.id ?? null;
}

export function validateGraph(graph: Graph): string | null {
  if (graph.nodes.length === 0) return "The workflow has no nodes.";
  if (!getNode(graph, graph.startId)) return "Start node not found.";
  const ids = new Set(graph.nodes.map((n) => n.id));
  for (const e of graph.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) return `Edge ${e.id} points at a missing node.`;
  }
  for (const n of graph.nodes) {
    if (n.kind === "decision" && !n.prompt.trim()) return `Node "${n.label}" has an empty prompt.`;
  }
  return null;
}
