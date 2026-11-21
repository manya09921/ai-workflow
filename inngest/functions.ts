import { inngest } from "./client";
import { decide } from "@/lib/llm";
import { getNode, MAX_STEPS, nextEdge, validateGraph } from "@/lib/graph";
import { log, updateRun } from "@/lib/runStore";
import type { Answer, Graph } from "@/lib/types";

export const RUN_EVENT = "workflow/run.requested";

/**
 * One Inngest function per run. Every visited node becomes ONE durable `step.run`
 * (id = `node-<iteration>-<nodeId>`), so a failed LLM call is retried on its own
 * and already-finished nodes are never re-executed.
 */
export const runWorkflow = inngest.createFunction(
  { id: "run-workflow", retries: 2, triggers: [{ event: RUN_EVENT }] },
  async ({ event, step }) => {
    const { runId, graph, input } = event.data as { runId: string; graph: Graph; input: string };

    const problem = validateGraph(graph);
    if (problem) {
      updateRun(runId, (r) => { r.status = "failed"; r.error = problem; r.finishedAt = Date.now(); });
      log(runId, problem, "error");
      return { runId, status: "failed", error: problem };
    }

    await step.run("start", async () => {
      updateRun(runId, (r) => { r.status = "running"; });
      log(runId, `Run started at "${getNode(graph, graph.startId)?.label}"`);
    });

    let currentId: string | null = graph.startId;
    let i = 0;
    const path: string[] = [];

    while (currentId) {
      if (i >= MAX_STEPS) {
        const msg = `Stopped after ${MAX_STEPS} steps (possible cycle).`;
        updateRun(runId, (r) => { r.status = "failed"; r.error = msg; r.finishedAt = Date.now(); r.currentNodeId = null; });
        log(runId, msg, "error");
        return { runId, status: "failed", path, error: msg };
      }
      const node = getNode(graph, currentId)!;
      const iteration = i++;

      try {
        const result: { next: string | null; answer?: Answer } = await step.run(`node-${iteration}-${node.id}`, async () => {
          const t0 = Date.now();
          updateRun(runId, (r) => { r.currentNodeId = node.id; });
          log(runId, `→ ${node.label}`, "info", node.id);

          if (node.kind === "outcome") {
            updateRun(runId, (r) => {
              r.order.push(node.id);
              r.steps.push({ order: iteration, nodeId: node.id, label: node.label, kind: "outcome", nextNodeId: null, durationMs: Date.now() - t0 });
            });
            log(runId, `Reached outcome "${node.label}"`, "info", node.id);
            return { next: null };
          }

          const d = await decide(node.prompt, input);
          const edge = nextEdge(graph, node.id, d.answer);
          updateRun(runId, (r) => {
            r.order.push(node.id);
            r.steps.push({
              order: iteration, nodeId: node.id, label: node.label, kind: "decision",
              answer: d.answer, raw: d.raw, mode: d.mode, nextNodeId: edge?.target ?? null, durationMs: Date.now() - t0,
            });
          });
          log(runId, `"${node.prompt}" → ${d.answer}${d.mode === "mock" ? " (mock heuristic, no LLM)" : ""}`, "info", node.id);
          if (!edge) log(runId, `No ${d.answer} edge from "${node.label}" — workflow ends here.`, "info", node.id);
          return { next: edge?.target ?? null, answer: d.answer };
        });
        path.push(node.id);
        currentId = result.next;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        updateRun(runId, (r) => { r.status = "failed"; r.error = `${node.label}: ${msg}`; r.finishedAt = Date.now(); });
        log(runId, `Node "${node.label}" failed: ${msg}`, "error", node.id);
        throw err; // let Inngest mark the run failed / retry
      }
    }

    updateRun(runId, (r) => { r.status = "completed"; r.finishedAt = Date.now(); r.currentNodeId = null; });
    log(runId, "Run completed");
    return { runId, status: "completed", path };
  }
);

export const functions = [runWorkflow];
