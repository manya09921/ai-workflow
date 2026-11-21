import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { inngest } from "@/inngest/client";
import { RUN_EVENT } from "@/inngest/functions";
import { createRun } from "@/lib/runStore";
import { findStart, validateGraph } from "@/lib/graph";
import type { Graph } from "@/lib/types";


export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.nodes) || !Array.isArray(body.edges)) {
    return NextResponse.json({ error: "Expected { nodes, edges, input }" }, { status: 400 });
  }
  const input = String(body.input ?? "");
  if (!input.trim()) return NextResponse.json({ error: "Provide some input text to run the workflow on." }, { status: 400 });

  const startId = body.startId ?? findStart(body.nodes, body.edges);
  const graph: Graph = { nodes: body.nodes, edges: body.edges, startId: startId ?? "" };
  const problem = validateGraph(graph);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const runId = randomUUID();
  createRun(runId, input);
  try {
    await inngest.send({ name: RUN_EVENT, data: { runId, graph, input } });
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach Inngest. Is the dev server running? (${e instanceof Error ? e.message : e})` },
      { status: 502 }
    );
  }
  return NextResponse.json({ runId }, { status: 202 });
}
