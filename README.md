# AI Workflow Builder

A visual workflow editor where every decision node uses an AI model to answer **YES** or **NO** and dynamically routes execution through a connected workflow.

The graph is built using **React Flow**, while workflow execution is handled by **Inngest**. AI-powered decisions are generated using the **Groq API**.

## Workflow Overview

```text
Input
  |
  v
[Is this a support request?]
  | YES                  | NO
  v                      v
Support Node       [Is it about sales?]
                         | YES       | NO
                         v           v
                    Sales Node   General Inbox
```

## Features

### Visual Workflow Editor
- Add decision and outcome nodes.
- Drag and connect nodes using YES and NO handles.
- Edit node labels and decision prompts.
- Delete nodes and connections.
- Automatically save workflows to localStorage.

### AI-Powered Execution
- Each decision node sends its prompt and input message to the Groq API.
- The model returns a YES/NO decision.
- Execution dynamically follows the corresponding YES or NO connection.
- Inngest executes workflow steps using durable `step.run` operations.
- Execution order and results are tracked.

### Additional Features
- Live node execution status (running, completed, error).
- Animated active edges and highlighted execution paths.
- Execution logs.
- Run history.
- JSON workflow import and export.
- Error handling and automatic retries.
- Cycle protection with a maximum of 25 steps.

## Tech Stack

- **Frontend:** Next.js, React, TypeScript
- **Workflow Visualization:** React Flow
- **Workflow Execution:** Inngest
- **AI Integration:** Groq API (OpenAI-compatible SDK)
- **Model:** `openai/gpt-oss-20b`
- **Styling:** Tailwind CSS and shadcn-style UI components

## Setup and Installation

### 1. Clone the repository

```bash
git clone https://github.com/manya09921/ai-workflow.git
cd ai-workflow
```

### 2. Install dependencies

```powershell
npm.cmd install
```

### 3. Configure environment variables

Create a `.env.local` file in the project root using `.env.example` as a reference.

Add your Groq API key:

```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-20b
INNGEST_DEV=1
```

Get a Groq API key from:
https://console.groq.com/keys

If `GROQ_API_KEY` is not configured, the application falls back to its mock decision mechanism.

**Important:** Never commit `.env.local` or expose your API key.

### 4. Start the Next.js application

Open the first terminal:

```powershell
npm.cmd run dev
```

Open:
http://localhost:3000

### 5. Start the Inngest development server

Open a second terminal:

```powershell
npx.cmd inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

Open the Inngest dashboard:
http://localhost:8288

Keep both terminals running during development.

## Testing the Workflow

Open the application and enter a message.

**Test 1: Customer Support**

Input:
```text
My invoice page keeps crashing and I can't download my receipt.
```

Expected result:
```text
Support request? YES
→ Support Node
```

**Test 2: Sales Enquiry**

Input:
```text
I want to know the pricing of your enterprise plan. Can I get a demo?
```

Expected result:
```text
Support request? NO
→ Sales interest? YES
→ Sales Node
```

**Test 3: General Message**

Input:
```text
Hello, I hope you are having a great day. Just wanted to say thank you!
```

Expected result:
```text
Support request? NO
→ Sales interest? NO
→ General Inbox
```

All three workflow paths have been successfully tested with the Groq API and Inngest.

## Project Structure

```text
app/
  api/
    inngest/          Inngest serve endpoint
    runs/             Workflow execution API

components/
  flow/               React Flow editor and custom nodes
  ui/                 UI components

inngest/
  client and workflow execution functions

lib/
  llm.ts              Groq integration and YES/NO parsing
  graph.ts            Graph traversal and validation
  runStore.ts         In-memory execution state

.env.example          Environment variable template
```

## Known Limitations

- **In-memory run storage:** Execution state is maintained in memory and does not persist across server restarts. A production deployment should use persistent storage such as PostgreSQL or Redis.
- **Local development setup:** The current Inngest configuration is intended for local development. Production deployment requires appropriate Inngest configuration.
- **UI components:** The UI primitives are hand-written in a shadcn-style approach rather than generated using the shadcn CLI.

## Future Improvements

- Persistent workflow storage.
- User authentication and workflow management.
- Production deployment.
- More advanced workflow conditions and integrations.

---

**Author:** Manya Wadhwa

**Repository:** https://github.com/manya09921/ai-workflow