"use client";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addEdge, Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider,
  useEdgesState, useNodesState, type Connection, type Edge, type Node,
} from "@xyflow/react";
import { Download, GitBranch, Flag, Play, RotateCcw, Trash2, Upload } from "lucide-react";
import { nodeTypes } from "./nodes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { defaultEdges, defaultNodes } from "@/lib/defaultWorkflow";
import { findStart } from "@/lib/graph";
import type { Answer, RunState, WFNodeData } from "@/lib/types";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "ai-workflow:graph:v1";
const HISTORY_KEY = "ai-workflow:history:v1";

type WFNode = Node<WFNodeData>;

const EDGE_STYLE: Record<Answer, { stroke: string; label: string }> = {
  YES: { stroke: "#059669", label: "YES" },
  NO: { stroke: "#e11d48", label: "NO" },
};

function styleEdge(e: Edge): Edge {
  const answer: Answer = e.sourceHandle === "no" ? "NO" : "YES";
  const s = EDGE_STYLE[answer];
  return {
    ...e,
    type: "smoothstep",
    label: s.label,
    labelStyle: { fill: s.stroke, fontWeight: 700, fontSize: 11 },
    labelBgPadding: [4, 2],
    style: { stroke: s.stroke, strokeWidth: 2, ...(e.style ?? {}) },
    markerEnd: { type: MarkerType.ArrowClosed, color: s.stroke },
    data: { ...(e.data ?? {}), answer },
  };
}

function safeLoad<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

interface HistoryItem { id: string; at: number; input: string; status: string; path: string[]; labels: string[] }

function Editor() {
  const [nodes, setNodes, onNodesChange] = useNodesState<WFNode>(defaultNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(defaultEdges.map(styleEdge));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [input, setInput] = useState("My invoice page keeps crashing and I can't download my receipt.");
  const [run, setRun] = useState<RunState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const idCounter = useRef(100);
  const fileRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ---- local persistence ----
  // Hydrating from localStorage must happen after mount (avoids SSR mismatch).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const saved = safeLoad<{ nodes: WFNode[]; edges: Edge[]; input?: string }>(STORAGE_KEY);
    if (saved?.nodes?.length) {
      setNodes(saved.nodes);
      setEdges(saved.edges.map(styleEdge));
      if (saved.input) setInput(saved.input);
      idCounter.current = Math.max(100, ...saved.nodes.map((n) => Number(n.id.replace(/\D/g, "")) || 0)) + 1;
    }
    setHistory(safeLoad<HistoryItem[]>(HISTORY_KEY) ?? []);
    setHydrated(true);
  }, [setNodes, setEdges]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!hydrated) return;
    try {
      const clean = nodes.map((n) => ({ ...n, data: { label: n.data.label, prompt: n.data.prompt } }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ nodes: clean, edges, input }));
    } catch { /* storage unavailable */ }
  }, [nodes, edges, input, hydrated]);

  // ---- editing ----
  const onConnect = useCallback((c: Connection) => {
    setEdges((eds) => {
      // exactly one outgoing edge per YES/NO handle
      const kept = eds.filter((e) => !(e.source === c.source && e.sourceHandle === c.sourceHandle));
      return addEdge(styleEdge({ ...c, id: `e${idCounter.current++}` } as Edge), kept);
    });
  }, [setEdges]);

  const addNode = (type: "decision" | "outcome") => {
    const id = `n${idCounter.current++}`;
    const offset = (idCounter.current % 6) * 24;
    setNodes((ns) => [
      ...ns,
      {
        id, type, position: { x: 120 + offset, y: 80 + offset },
        data: type === "decision"
          ? { label: "New decision", prompt: "Is the input …?" }
          : { label: "New outcome", prompt: "" },
      },
    ]);
    setSelectedId(id);
  };

  const selected = useMemo(() => nodes.find((n) => n.id === selectedId) ?? null, [nodes, selectedId]);
  const updateSelected = (patch: Partial<WFNodeData>) =>
    setNodes((ns) => ns.map((n) => (n.id === selectedId ? { ...n, data: { ...n.data, ...patch } } : n)));

  const deleteSelected = () => {
    if (!selectedId) return;
    setNodes((ns) => ns.filter((n) => n.id !== selectedId));
    setEdges((es) => es.filter((e) => e.source !== selectedId && e.target !== selectedId));
    setSelectedId(null);
  };

  const reset = () => {
    setNodes(defaultNodes);
    setEdges(defaultEdges.map(styleEdge));
    setRun(null);
    setSelectedId(null);
  };

  // ---- JSON export / import ----
  const exportJson = () => {
    const clean = nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: { label: n.data.label, prompt: n.data.prompt } }));
    const cleanEdges = edges.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target }));
    const blob = new Blob([JSON.stringify({ version: 1, nodes: clean, edges: cleanEdges }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "workflow.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) throw new Error("Missing nodes/edges arrays");
      for (const n of parsed.nodes) {
        if (!n.id || !["decision", "outcome"].includes(n.type) || typeof n.data?.label !== "string") throw new Error(`Invalid node: ${JSON.stringify(n).slice(0, 80)}`);
      }
      setNodes(parsed.nodes.map((n: WFNode) => ({ ...n, position: n.position ?? { x: 0, y: 0 }, data: { label: n.data.label, prompt: n.data.prompt ?? "" } })));
      setEdges(parsed.edges.map(styleEdge));
      idCounter.current = Math.max(100, ...parsed.nodes.map((n: WFNode) => Number(n.id.replace(/\D/g, "")) || 0)) + 1;
      setError(null);
      setRun(null);
    } catch (e) {
      setError(`Import failed: ${e instanceof Error ? e.message : e}`);
    }
  };

  // ---- execution ----
  const stopPolling = () => { if (pollRef.current) clearInterval(pollRef.current); pollRef.current = null; };
  useEffect(() => stopPolling, []);

  const startRun = async () => {
    setError(null);
    stopPolling();
    const graphNodes = nodes.map((n) => ({ id: n.id, kind: n.type as "decision" | "outcome", label: n.data.label, prompt: n.data.prompt }));
    const graphEdges = edges.map((e) => ({ id: e.id, source: e.source, target: e.target, answer: (e.sourceHandle === "no" ? "NO" : "YES") as Answer }));
    const startId = findStart(graphNodes, graphEdges);
    try {
      const res = await fetch("/api/runs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodes: graphNodes, edges: graphEdges, startId, input }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setRun({ id: body.runId, status: "queued", input, startedAt: Date.now(), order: [], steps: [], logs: [] });
      pollRef.current = setInterval(async () => {
        const r = await fetch(`/api/runs/${body.runId}`, { cache: "no-store" });
        if (!r.ok) return;
        const state: RunState = await r.json();
        setRun(state);
        if (state.status === "completed" || state.status === "failed") {
          stopPolling();
          const item: HistoryItem = {
            id: state.id, at: state.startedAt, input: state.input, status: state.status,
            path: state.order, labels: state.steps.map((s) => s.label + (s.answer ? ` (${s.answer})` : "")),
          };
          setHistory((h) => {
            const next = [item, ...h].slice(0, 15);
            try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* ignore */ }
            return next;
          });
        }
      }, 500);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // ---- overlay the run state on nodes/edges ----
  const displayNodes = useMemo<WFNode[]>(() => {
    if (!run) return nodes.map((n) => ({ ...n, data: { ...n.data, status: "idle", answer: undefined } }));
    return nodes.map((n) => {
      const step = run.steps.find((s) => s.nodeId === n.id);
      const failed = run.status === "failed" && run.logs.some((l) => l.level === "error" && l.nodeId === n.id);
      const status = failed ? "error" : run.currentNodeId === n.id && run.status === "running" && !step ? "running" : step ? "done" : "idle";
      return { ...n, data: { ...n.data, status, answer: step?.answer } };
    });
  }, [nodes, run]);

  const displayEdges = useMemo<Edge[]>(() => {
    if (!run) return edges;
    const taken = new Set<string>();
    for (const s of run.steps) {
      if (s.nextNodeId && s.answer) {
        const e = edges.find((x) => x.source === s.nodeId && x.target === s.nextNodeId && (x.sourceHandle === "no" ? "NO" : "YES") === s.answer);
        if (e) taken.add(e.id);
      }
    }
    const active = run.status === "running" ? run.steps[run.steps.length - 1] : undefined;
    return edges.map((e) => {
      const isTaken = taken.has(e.id);
      const isActive = isTaken && active?.nextNodeId === e.target && active?.nodeId === e.source;
      return {
        ...e,
        animated: isActive || (isTaken && run.status === "running"),
        style: { ...e.style, strokeWidth: isTaken ? 4 : 2, opacity: isTaken ? 1 : 0.3 },
      };
    });
  }, [edges, run]);

  const running = run?.status === "queued" || run?.status === "running";
  const finalStep = run?.status === "completed" ? run.steps[run.steps.length - 1] : undefined;

  return (
    <div className="flex h-screen flex-col bg-neutral-100 text-neutral-900">
      <header className="flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white px-4 py-2">
        <h1 className="mr-2 text-base font-bold">AI Workflow Builder</h1>
        <Button size="sm" variant="outline" onClick={() => addNode("decision")}><GitBranch className="h-4 w-4" /> Decision</Button>
        <Button size="sm" variant="outline" onClick={() => addNode("outcome")}><Flag className="h-4 w-4" /> Outcome</Button>
        <Button size="sm" variant="ghost" onClick={deleteSelected} disabled={!selectedId}><Trash2 className="h-4 w-4" /> Delete</Button>
        <div className="mx-2 h-5 w-px bg-neutral-300" />
        <Button size="sm" variant="outline" onClick={exportJson}><Download className="h-4 w-4" /> Export</Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Import</Button>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ""; }} />
        <Button size="sm" variant="ghost" onClick={reset}><RotateCcw className="h-4 w-4" /> Reset</Button>
        <div className="ml-auto text-xs text-neutral-500">Autosaved to this browser</div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1" data-testid="canvas">
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, n) => setSelectedId(n.id)}
            onPaneClick={() => setSelectedId(null)}
            fitView
            deleteKeyCode={["Backspace", "Delete"]}
          >
            <Background />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>

        <aside className="flex w-96 shrink-0 flex-col gap-3 overflow-y-auto border-l border-neutral-200 bg-neutral-50 p-3">
          <Card>
            <CardHeader><CardTitle>Run workflow</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder="Input text the nodes will judge…" />
              <Button className="w-full" onClick={startRun} disabled={running}><Play className="h-4 w-4" /> {running ? "Running…" : "Run via Inngest"}</Button>
              {error && <p className="rounded bg-red-50 p-2 text-xs text-red-700" role="alert">{error}</p>}
              {run && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant={run.status === "completed" ? "yes" : run.status === "failed" ? "error" : "muted"}>{run.status}</Badge>
                  {finalStep && <span>Ended at <b>{finalStep.label}</b></span>}
                  {run.error && <span className="text-red-700">{run.error}</span>}
                </div>
              )}
              {run && run.steps.some((s) => s.mode === "mock") && (
                <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">Mock mode: no OPENAI_API_KEY set, answers come from a keyword heuristic, not an LLM.</p>
              )}
            </CardContent>
          </Card>

          {selected && (
            <Card>
              <CardHeader><CardTitle>Edit {selected.type === "decision" ? "decision" : "outcome"} node</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <label className="text-xs font-medium">Label</label>
                <input className="h-9 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm" value={selected.data.label} onChange={(e) => updateSelected({ label: e.target.value })} />
                {selected.type === "decision" && (
                  <>
                    <label className="text-xs font-medium">Prompt (a yes/no question)</label>
                    <Textarea value={selected.data.prompt} onChange={(e) => updateSelected({ prompt: e.target.value })} />
                  </>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Execution log</CardTitle></CardHeader>
            <CardContent>
              {!run ? <p className="text-xs text-neutral-500">No run yet.</p> : (
                <>
                  <ol className="mb-2 space-y-1 text-xs">
                    {run.steps.map((s) => (
                      <li key={s.order} className="flex items-center gap-2">
                        <span className="w-4 text-neutral-400">{s.order + 1}.</span>
                        <span className="font-medium">{s.label}</span>
                        {s.answer && <Badge variant={s.answer === "YES" ? "yes" : "no"}>{s.answer}</Badge>}
                        <span className="ml-auto text-neutral-400">{s.durationMs}ms</span>
                      </li>
                    ))}
                  </ol>
                  <div className="max-h-48 overflow-y-auto rounded bg-neutral-900 p-2 font-mono text-[11px] leading-relaxed text-neutral-200">
                    {run.logs.map((l, i) => (
                      <div key={i} className={cn(l.level === "error" && "text-red-400")}>
                        <span className="text-neutral-500">{new Date(l.ts).toLocaleTimeString()} </span>{l.message}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {history.length === 0 && <p className="text-xs text-neutral-500">Completed runs appear here.</p>}
              {history.map((h) => (
                <div key={h.id} className="rounded border border-neutral-200 bg-white p-2 text-xs">
                  <div className="flex items-center justify-between">
                    <Badge variant={h.status === "completed" ? "yes" : "error"}>{h.status}</Badge>
                    <span className="text-neutral-400">{new Date(h.at).toLocaleTimeString()}</span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-neutral-600">“{h.input}”</p>
                  <p className="mt-1 font-medium">{h.labels.join(" → ")}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export default function FlowEditor() {
  return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}
