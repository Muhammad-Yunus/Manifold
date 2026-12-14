<div align="center">

# Manifold — Unified Streaming Studio

**Visual multi-port DAG orchestration, typed stream wire validation, real-time schema enforcement, infrastructure connector probes, and granular RBAC for modern data streaming pipelines.**

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=111827)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://orm.drizzle.team/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Fluent 2 UI](https://img.shields.io/badge/Design-Fluent_2_Light-6B4CE6?style=flat-square)](https://fluent2.microsoft.design/)
[![Security](https://img.shields.io/badge/Auth-scrypt_%2B_HMAC_%2B_RBAC-16A34A?style=flat-square)](#-system-architecture)

<br />

<img src="./docs/studio-canvas.png" alt="Manifold Unified Streaming Studio Canvas" width="100%" />

</div>

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/pipelines-directory.png" alt="Streaming Pipelines by Environment" width="100%" /><br />
      <sub><strong>Pipelines Directory</strong> — Categorized by Production, Staging &amp; Development</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/stack-connections.png" alt="Stack Connections Manager" width="100%" /><br />
      <sub><strong>Stack Connections</strong> — Kafka, RabbitMQ, Spark, Elasticsearch &amp; PostgreSQL</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/schema-registry.png" alt="Schema Registry" width="100%" /><br />
      <sub><strong>Schema Registry</strong> — Node-level Avro / Arrow field contracts</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/metrics-telemetry.png" alt="Metrics and Telemetry" width="100%" /><br />
      <sub><strong>Metrics &amp; Telemetry</strong> — Connector RTT probes, topology &amp; execution logs</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/rbac-audit.png" alt="RBAC, Users and Security Audit" width="50%" /><br />
      <sub><strong>RBAC, Users &amp; Security Audit</strong> — Granular 14-permission matrix &amp; audit trail</sub>
    </td>
  </tr>
</table>

---

## Key Capabilities

- **Multi-Port Typed DAG Canvas**: Drag, drop, zoom via mouse scroll wheel, and connect nodes across explicit typed ports (`RAW_EVENTS`, `VALIDATED_RECORDS`, `AGGREGATED_METRICS`, `DLQ_ERRORS`, `CONFIG_STREAM`, `CDC_CHANGELOG`) with live DOM port-pin measurement and cycle/type validation.
- **Rich Streaming, Custom Function & Backpressure Palette**: Includes product-branded connectors for **Kafka**, **RabbitMQ**, **Apache Spark / PySpark**, **PostgreSQL**, and **Elasticsearch**, a Node-RED style **Custom Script / Function** bridge block, flow-control nodes (**Backpressure Buffer / Spill**, **Token Bucket Rate Limiter**, **Micro-Batch Coalescer**, **Circuit Breaker**), and **ETL / DB-to-DB** mappers.
- **Environment-Grouped Pipelines Directory**: Organize, search, create from starter templates (including DB-to-DB CDC Sync with Backpressure), and switch seamlessly across `Production`, `Staging`, and `Development` pipelines.
- **Real Infrastructure Connector Manager**: Configure and run real connectivity probes (`kafkajs` metadata probes, `amqplib` handshakes, Spark/Elasticsearch HTTP probes, and PostgreSQL `SELECT 1` TLS checks) with AES-256-GCM secret encryption and SSRF host filtering.
- **Expandable SQL & Script Inspector**: Syntax-highlighted editor with line numbers, Tab indentation, and an expandable full-screen script editor alongside schema contracts, metrics, and cluster allocation controls.
- **Schema Enforcement & DLQ Replay**: Route ingested events through the live pipeline DAG, inspect persisted records and execution logs, quarantine malformed payloads in the Dead Letter Queue, and replay repaired events.
- **Authentication & Granular RBAC**: First-run Super Admin bootstrap (`scrypt` password hashing, HMAC-SHA256 HttpOnly cookie & Bearer sessions), custom role creation, 14-permission access matrix, and persistent audit logs backed by PostgreSQL + Drizzle ORM.

---

## Project Structure

```text
manifold-streaming-studio/
├── docs/
│   ├── studio-canvas.png               # Main Pipeline Studio DAG & Inspector screenshot
│   ├── pipelines-directory.png         # Environment-grouped Pipelines Directory screenshot
│   ├── stack-connections.png           # Stack Connections management screenshot
│   ├── schema-registry.png             # Schema Registry contracts screenshot
│   ├── metrics-telemetry.png           # Metrics & Telemetry overview screenshot
│   └── rbac-audit.png                  # Granular RBAC & Security Audit screenshot
├── src/
│   ├── components/
│   │   ├── AuthGate.tsx                # First-run Super Admin bootstrap & sign-in gate
│   │   ├── BottomTelemetryDock.tsx     # Live Data Inspector, Event Ingest, Logs, Metrics & DLQ
│   │   ├── ConnectionsPage.tsx         # Dedicated Stack Connectors management & live probes
│   │   ├── GovernanceRbacPage.tsx      # Dedicated Users, Granular Roles & Security Audit page
│   │   ├── LeftRailAndPalette.tsx      # Side navigation rail & searchable component palette
│   │   ├── MetricsPage.tsx             # Dedicated Metrics, Connector RTT & Topology overview
│   │   ├── NodeIcon.tsx                # Product brand logos (Kafka/RMQ/Spark/PG/ES) & node icons
│   │   ├── PipelineCanvas.tsx          # Interactive wheel-zoom DAG canvas & typed wire routing
│   │   ├── PipelinesDirectoryView.tsx  # Dedicated Pipelines directory grouped by environment
│   │   ├── RightInspectorPanel.tsx     # Node config, expandable SQL/Script editor & schema panel
│   │   ├── SchemaRegistryPage.tsx      # Dedicated Schema Registry contracts explorer
│   │   ├── SqlCodeEditor.tsx           # XSS-safe SQL/PySpark/JS syntax highlighter & editor
│   │   ├── StudioModals.tsx            # Studio Preferences, DB Status & Shortcuts modals
│   │   └── TopHeader.tsx               # Breadcrumb bar, cluster target & execution controls
│   ├── data/
│   │   └── initialPipeline.ts          # Starter pipelines, palette catalog & typed DAG builder
│   ├── db/
│   │   ├── drizzle.config.ts           # Drizzle Kit migration/push config
│   │   ├── index.ts                    # PostgreSQL Pool & Drizzle ORM client initialization
│   │   ├── repository.ts               # Data access layer, schema auto-bootstrap & fallback store
│   │   └── schema.ts                   # Drizzle PostgreSQL schema (manifold_* isolated tables)
│   ├── server/
│   │   ├── auth.ts                     # scrypt hashing, AES-256-GCM secrets & HMAC sessions
│   │   ├── connectors.ts               # Real Kafka/RMQ/Spark/ES/PG probes, sinks & SSRF guard
│   │   └── pipelineEngine.ts           # DAG validator, traversal, schema evaluator & telemetry
│   ├── services/
│   │   └── apiClient.ts                # Typed frontend REST client (cookie + Bearer fallback)
│   ├── types/
│   │   └── pipeline.ts                 # Shared TypeScript models, typed ports & RBAC permissions
│   ├── App.tsx                         # Main studio state orchestration & workspace shell
│   ├── index.css                       # Tailwind CSS v4 entry & Fluent 2 tokens
│   └── main.tsx                        # React 19 DOM mount
├── server.ts                           # Unified Express API + Vite dev / static prod server
├── index.html                          # HTML entry point & OpenGraph metadata
├── metadata.json                       # Application metadata & capability declarations
├── package.json                        # Scripts & dependencies
├── tsconfig.json                       # TypeScript configuration
├── vite.config.ts                      # Vite build & asset plugin configuration
├── .env.example                        # Environment variable template
└── .gitignore                          # Excludes node_modules, dist, .env*, local/temp assets
```

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Browser Client (React 19 + Fluent 2 UI)"]
    AuthUI["AuthGate<br/>(In-Memory Bearer Token)"]
    Canvas["PipelineCanvas<br/>(Typed Multi-Port DAG & Wheel Zoom)"]
    Inspector["RightInspector & SqlCodeEditor<br/>(Syntax Highlighting & Schema)"]
    Dock["BottomTelemetryDock<br/>(Ingest, Logs, Metrics & DLQ)"]
    Pages["Dedicated Pages<br/>(Pipelines, Connections, Schemas, Metrics, RBAC)"]
  end

  subgraph Server["Express Full-Stack Server (server.ts :3000)"]
    AuthMW["Auth & RBAC Middleware<br/>(scrypt, HMAC-SHA256, 14 Permissions)"]
    Engine["pipelineEngine.ts<br/>(DAG Validation & Schema Routing)"]
    Probes["connectors.ts<br/>(SSRF-Guarded Stack Probes)"]
    Repo["ManifoldRepository<br/>(Drizzle ORM + Auto-DDL)"]
  end

  subgraph Data["Platform Persistence & External Stack"]
    PG[("PostgreSQL<br/>(manifold_* tables)")]
    Kafka["Kafka Brokers<br/>(TCP :9092)"]
    RMQ["RabbitMQ<br/>(AMQP :5672)"]
    Spark["Spark K8s REST<br/>(:6066)"]
    ES["Elasticsearch<br/>(HTTP :9200)"]
    PGSink["PostgreSQL Sink<br/>(SQL :5432)"]
  end

  Client -->|"HTTPS / JSON + Bearer Token"| AuthMW
  AuthMW --> Engine
  AuthMW --> Probes
  AuthMW --> Repo
  Engine --> Repo
  Repo -->|"Drizzle ORM (TLS / Pool)"| PG
  Probes --> Kafka
  Probes --> RMQ
  Probes --> Spark
  Probes --> ES
  Probes --> PGSink
```

### Architecture Layers

1. **Presentation & Interactive DAG Layer (`src/components/`)**:
   - Measures rendered DOM port coordinates with `ResizeObserver` so cubic Bezier interconnects anchor cleanly to multi-port pins at any zoom level (`0.35x`–`1.75x`).
   - Enforces client-side wire compatibility (`validateWireConnection`) before persisting graph mutations to the server.
2. **API Gateway, Auth & RBAC Layer (`server.ts`, `src/server/auth.ts`)**:
   - Serves Vite dev middleware in development and `dist/` static assets in production on a single Express origin (`PORT=3000`).
   - Protects all `/api/*` endpoints with HMAC-SHA256 Bearer verification and `requirePermission(...)` checks across 14 granular permissions (`pipelines:*`, `connections:*`, `dlq:*`, `users:*`, `roles:*`, `audit:read`).
   - Encrypts external connector credentials with AES-256-GCM before persisting them and never returns raw secrets to the browser.
3. **Pipeline Engine & Stack Probes (`src/server/pipelineEngine.ts`, `src/server/connectors.ts`)**:
   - Validates DAG topology (acyclic check, typed wire matching, node readiness) on Dry Run and before Cluster Deployment.
   - Executes real network probes against configured Kafka, RabbitMQ, Spark, Elasticsearch, and PostgreSQL targets while blocking loopback, RFC1918 private networks, and cloud metadata IPs.
4. **Database & Repository Layer (`src/db/`)**:
   - Uses Drizzle ORM against isolated `manifold_*` tables (`manifold_roles`, `manifold_users`, `manifold_pipelines`, `manifold_stack_connections`, `manifold_stream_records`, `manifold_dlq_messages`, `manifold_execution_logs`, `manifold_audit_events`) so it safely coexists in shared PostgreSQL databases.
   - Automatically provisions missing tables and seeds initial roles/topology on startup, with a `.manifold-data/` JSON store fallback when `DB_HOST` is unconfigured.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript 7, Tailwind CSS v4 | Component UI, Fluent 2 light design system, responsive studio workspace |
| **Icons & Motion** | `lucide-react`, `motion` | Technical iconography and subtle UI transitions |
| **Backend** | Node.js, Express 4, `tsx`, Zod | REST API server, request schema validation, unified SPA/API hosting |
| **Database & ORM** | PostgreSQL (`pg`), Drizzle ORM, `drizzle-kit` | Relational platform storage, migrations, parameterized queries |
| **Security** | Node `crypto` (`scrypt`, `AES-256-GCM`, `HMAC-SHA256`) | Password hashing, secret encryption at rest, stateless Bearer tokens |
| **Build Tooling** | Vite 8, `@vitejs/plugin-react`, `@tailwindcss/vite` | Fast ESM bundling and production static asset pipeline |

---

## How to Build

### 1. Prerequisites

- **Node.js** `>= 20.x`
- **PostgreSQL** `>= 15` (local instance, Docker, Supabase, or Cloud SQL)

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your PostgreSQL and security settings:

```bash
cp .env.example .env
```

```env
# PostgreSQL Platform Database (Drizzle ORM)
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=manifold_admin
DB_PASSWORD=your_strong_db_password
DB_NAME=manifold_studio
DB_SSL=false
# Optional: set to "true" if connecting with strict CA verification on managed poolers
DB_SSL_REJECT_UNAUTHORIZED=false

# Optional: one-time passcode required to claim the first Super Admin account
ADMIN_BOOTSTRAP_PASSCODE=

# Recommended in production: 32+ char secret for HMAC sessions & AES-256-GCM key derivation
AUTH_SESSION_SECRET=replace-with-32-plus-char-random-secret
```

### 3. Install Dependencies & Initialize Database

```bash
npm install

# Optional: push Drizzle schema explicitly (the server also auto-creates manifold_* tables on startup)
npm run db:push
```

### 4. Verify & Run

```bash
# Typecheck TypeScript across frontend and backend
npm run lint

# Start full-stack dev server (Express API + Vite middleware on port 3000)
npm run dev

# Build optimized frontend bundle to dist/
npm run build
```

---

## How to Deploy

### Option A: Single-Service Node.js / Cloud Run Deployment

Manifold runs as a unified full-stack process (`server.ts`) that serves `/api/*` endpoints and the compiled Vite SPA from `dist/` on port `3000`.

1. **Build the production frontend bundle**:
   ```bash
   npm ci
   npm run build
   ```
2. **Set production environment secrets** on your host (Cloud Run, Fly.io, Railway, ECS, or VM):
   - `NODE_ENV=production`
   - `PORT=3000`
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`
   - `AUTH_SESSION_SECRET` (strong random 32+ character string so sessions and encrypted connector secrets survive restarts)
   - `ADMIN_BOOTSTRAP_PASSCODE` (recommended before exposing a public URL for first-run Super Admin registration)
3. **Start the server**:
   ```bash
   npm start
   ```

### Option B: Containerized Deployment (Dockerfile Example)

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src ./src
EXPOSE 3000
CMD ["npm", "start"]
```

### First-Run Post-Deploy Checklist

1. Open `/api/health` and verify `dbStatus.engine` reports `"postgresql"` and `"connected": true`.
2. Open the app UI and complete the **First-Run Super Admin** setup (entering `ADMIN_BOOTSTRAP_PASSCODE` if configured).
3. Navigate to **Stack Connections** in the left navigation rail to bind your Kafka, RabbitMQ, Spark, Elasticsearch, and PostgreSQL endpoints and run live connectivity probes.
4. Navigate to **RBAC & Audit** in the left navigation rail to provision operator/auditor accounts with least-privilege roles.
