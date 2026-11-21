"use client";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { CheckCircle2, CircleDashed, Flag, Loader2, XCircle } from "lucide-react";
import type { WFNodeData } from "@/lib/types";
import { cn } from "@/lib/utils";

type N = Node<WFNodeData>;

const ring: Record<string, string> = {
  idle: "border-neutral-300",
  running: "border-amber-400 ring-4 ring-amber-200 animate-pulse",
  done: "border-emerald-500",
  error: "border-red-500 ring-4 ring-red-200",
};

function StatusIcon({ status }: { status?: string }) {
  if (status === "running") return <Loader2 className="h-4 w-4 animate-spin text-amber-500" />;
  if (status === "done") return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  if (status === "error") return <XCircle className="h-4 w-4 text-red-600" />;
  return <CircleDashed className="h-4 w-4 text-neutral-400" />;
}

export function DecisionNode({ data, selected }: NodeProps<N>) {
  return (
    <div className={cn("w-56 rounded-lg border-2 bg-white p-3 shadow-sm", ring[data.status ?? "idle"], selected && "outline outline-2 outline-blue-500")}>
      <Handle type="target" position={Position.Top} className="!h-3 !w-3 !bg-neutral-500" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{data.label}</span>
        <StatusIcon status={data.status} />
      </div>
      <p className="mt-1 line-clamp-3 text-xs text-neutral-600">{data.prompt}</p>
      {data.answer && (
        <span className={cn("mt-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold", data.answer === "YES" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800")}>
          {data.answer}
        </span>
      )}
      <div className="mt-3 flex justify-between text-[10px] font-bold">
        <span className="text-emerald-700">YES</span>
        <span className="text-rose-700">NO</span>
      </div>
      <Handle id="yes" type="source" position={Position.Bottom} style={{ left: "22%" }} className="!h-3 !w-3 !bg-emerald-500" />
      <Handle id="no" type="source" position={Position.Bottom} style={{ left: "78%" }} className="!h-3 !w-3 !bg-rose-500" />
    </div>
  );
}

export function OutcomeNode({ data, selected }: NodeProps<N>) {
  return (
    <div className={cn("w-48 rounded-full border-2 bg-neutral-50 px-4 py-3 shadow-sm", ring[data.status ?? "idle"], selected && "outline outline-2 outline-blue-500")}>
      <Handle type="target" position={Position.Top} className="!h-3 !w-3 !bg-neutral-500" />
      <div className="flex items-center justify-center gap-2">
        <Flag className="h-3.5 w-3.5 text-neutral-500" />
        <span className="text-sm font-semibold">{data.label}</span>
        <StatusIcon status={data.status} />
      </div>
    </div>
  );
}

export const nodeTypes = { decision: DecisionNode, outcome: OutcomeNode };
