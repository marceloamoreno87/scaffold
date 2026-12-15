const VITEST = "npm test --";

export function createHarnessConfig({ db, web }) {
  return {
    version: 1,
    stack: [
      "TypeScript, Node.js, Fastify, Vitest",
      db && "PostgreSQL, Prisma",
      web && "Next.js",
    ].filter(Boolean).join("; "),
    ports: { ...(db && { postgres: 5432 }), backend: 4000, ...(web && { web: 3000 }) },
    ...(db && {
      env: { DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:${SCAFFOLD_PORT_POSTGRES}/scaffold_${SCAFFOLD_BRANCH}" },
    }),
    setup: [{ name: "Install dependencies", run: "npm install --no-audit --no-fund" }, ...(db ? databaseSetup() : [])],
    services: [backendService(), ...(web ? [webService()] : [])],
    ...(db && {
      teardown: [{ name: "Stop PostgreSQL", run: "docker compose stop postgres" }],
      clean: [{ name: "Remove PostgreSQL data", run: "docker compose down --volumes" }],
      tasks: { migration: { run: "npx --no-install prisma migrate dev --name", cwd: "apps/backend" } },
    }),
    packages: { backend: backendPackage(), ...(web && { web: webPackage() }) },
  };
}

function databaseSetup() {
  return [
    { name: "Start PostgreSQL", run: "docker compose up --detach --wait postgres" },
    { name: "Generate Prisma client", run: "npm run prisma:generate", cwd: "apps/backend" },
    { name: "Apply migrations", run: "npm run prisma:migrate", cwd: "apps/backend" },
  ];
}

function backendService() {
  return { name: "backend", run: "npm run dev", cwd: "apps/backend", port: "backend", ready: { url: "http://localhost:${PORT}/health" } };
}

function webService() {
  return {
    name: "web",
    run: "npm run dev",
    cwd: "apps/web",
    port: "web",
    env: {
      BACKEND_INTERNAL_URL: "http://localhost:${SCAFFOLD_PORT_BACKEND}",
      NEXT_PUBLIC_WEB_BASE_URL: "http://localhost:${PORT}",
    },
    ready: { url: "http://localhost:${PORT}/", timeout_seconds: 120 },
  };
}

function backendPackage() {
  return {
    path: "apps/backend",
    tests: {
      all: { run: "npm test" },
      unit: { run: `${VITEST} src/domain src/usecase` },
      integration: { run: `${VITEST} src/infra` },
      e2e: null,
      changed: { run: `${VITEST} --changed` },
      file: { run: `${VITEST} {file}` },
      name: { run: `${VITEST} -t {name}`, ran_pattern: "^\\s*Tests\\s.*\\d+ passed" },
    },
    gates: [{ name: "Backend gates", run: "node ../../.agents/skills/clean-arch/scripts/run-gates.mjs" }],
  };
}

function webPackage() {
  return {
    path: "apps/web",
    tests: { all: null, unit: null, integration: null, e2e: null, changed: null, file: null, name: null },
    gates: [
      { name: "ESLint", run: "npm run lint" },
      { name: "TypeScript", run: "npm run typecheck" },
      { name: "Build", run: "npm run build" },
    ],
  };
}
