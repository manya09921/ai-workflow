import type { Edge, Node } from "@xyflow/react";
import type { WFNodeData } from "./types";

export const defaultNodes: Node<WFNodeData>[] = [
  { id: "n1", type: "decision", position: { x: 260, y: 0 }, data: { label: "Support request?", prompt: "Is this message a customer support request (a problem, bug, or help question)?" } },
  { id: "n2", type: "outcome", position: { x: 40, y: 260 }, data: { label: "Support Node", prompt: "Route to the support team" } },
  { id: "n3", type: "decision", position: { x: 480, y: 260 }, data: { label: "Sales interest?", prompt: "Is this message about pricing, buying, or a product demo?" } },
  { id: "n4", type: "outcome", position: { x: 380, y: 520 }, data: { label: "Sales Node", prompt: "Route to the sales team" } },
  { id: "n5", type: "outcome", position: { x: 620, y: 520 }, data: { label: "General Inbox", prompt: "Neither support nor sales" } },
];

export const defaultEdges: Edge[] = [
  { id: "e1", source: "n1", sourceHandle: "yes", target: "n2" },
  { id: "e2", source: "n1", sourceHandle: "no", target: "n3" },
  { id: "e3", source: "n3", sourceHandle: "yes", target: "n4" },
  { id: "e4", source: "n3", sourceHandle: "no", target: "n5" },
];
