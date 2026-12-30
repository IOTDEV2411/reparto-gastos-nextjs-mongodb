import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

/**
 * Carga y transpila en memoria los módulos reales `lib/types.ts` y
 * `lib/settlement.ts` usando `typescript` (ya presente en devDependencies),
 * sin dependencias nuevas ni archivos temporales en disco.
 */
function loadRealSettlementModule() {
  const compileCjs = (relPath) => {
    const absPath = path.join(rootDir, relPath);
    const source = fs.readFileSync(absPath, "utf8");
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        strict: true,
      },
      fileName: absPath,
    });
    return transpiled.outputText;
  };

  const typesModule = { exports: {} };
  new Function("exports", "require", "module", compileCjs("lib/types.ts"))(
    typesModule.exports,
    () => {
      throw new Error("Import no esperado desde lib/types.ts");
    },
    typesModule,
  );

  const settlementModule = { exports: {} };
  new Function("exports", "require", "module", compileCjs("lib/settlement.ts"))(
    settlementModule.exports,
    (specifier) => {
      if (specifier === "./types") {
        return typesModule.exports;
      }
      throw new Error(`Import no esperado desde lib/settlement.ts: ${specifier}`);
    },
    settlementModule,
  );

  return settlementModule.exports;
}

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function compareStringAsc(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Alternativa ingenua A: liquidación directa por cada gasto sin neteo previo.
 * Cada gasto genera hasta (N - 1) transferencias individuales hacia el pagador.
 */
function naiveDirectPerExpenseSettlement(members, expenses) {
  const sortedMembers = [...members].sort(
    (a, b) =>
      compareStringAsc(a.createdAt, b.createdAt) || compareStringAsc(a.id, b.id),
  );
  const memberCount = sortedMembers.length;
  const transactions = [];

  for (const expense of expenses) {
    const base = Math.floor(expense.amountCents / memberCount);
    const remainder = expense.amountCents % memberCount;
    for (let i = 0; i < memberCount; i += 1) {
      const member = sortedMembers[i];
      if (member.id === expense.paidBy) continue;
      const share = base + (i < remainder ? 1 : 0);
      if (share > 0) {
        transactions.push({
          fromMemberId: member.id,
          toMemberId: expense.paidBy,
          amountCents: share,
        });
      }
    }
  }

  return { transactions };
}

/**
 * Alternativa ingenua B: mismo neteo equitativo, pero emparejamiento greedy
 * reordenando acreedores y deudores con Array.prototype.sort en cada iteración
 * (complejidad O(N^2 log N)).
 */
function naiveResortingGreedySettlement(members, expenses) {
  const sortedMembers = [...members].sort(
    (a, b) =>
      compareStringAsc(a.createdAt, b.createdAt) || compareStringAsc(a.id, b.id),
  );
  const memberCount = sortedMembers.length;
  const indexById = new Map();
  for (let i = 0; i < memberCount; i += 1) {
    indexById.set(sortedMembers[i].id, i);
  }

  const paid = new Array(memberCount).fill(0);
  const share = new Array(memberCount).fill(0);

  for (const expense of expenses) {
    paid[indexById.get(expense.paidBy)] += expense.amountCents;
    const base = Math.floor(expense.amountCents / memberCount);
    const remainder = expense.amountCents % memberCount;
    for (let i = 0; i < memberCount; i += 1) {
      share[i] += base + (i < remainder ? 1 : 0);
    }
  }

  const creditors = [];
  const debtors = [];
  for (let i = 0; i < memberCount; i += 1) {
    const net = paid[i] - share[i];
    if (net > 0) {
      creditors.push({
        memberId: sortedMembers[i].id,
        createdAt: sortedMembers[i].createdAt,
        remainingCents: net,
      });
    } else if (net < 0) {
      debtors.push({
        memberId: sortedMembers[i].id,
        createdAt: sortedMembers[i].createdAt,
        remainingCents: -net,
      });
    }
  }

  const cmpParty = (a, b) =>
    b.remainingCents - a.remainingCents ||
    compareStringAsc(a.createdAt, b.createdAt) ||
    compareStringAsc(a.memberId, b.memberId);

  const transactions = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(cmpParty);
    creditors.sort(cmpParty);

    const debtor = debtors[0];
    const creditor = creditors[0];
    const transfer = Math.min(debtor.remainingCents, creditor.remainingCents);

    transactions.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountCents: transfer,
    });

    debtor.remainingCents -= transfer;
    creditor.remainingCents -= transfer;

    if (debtor.remainingCents === 0) debtors.shift();
    if (creditor.remainingCents === 0) creditors.shift();
  }

  return { transactions };
}

function generateScenarios(memberCount, expenseCount, scenarioCount, seed) {
  const rand = createSeededRng(seed);
  const scenarios = [];

  for (let s = 0; s < scenarioCount; s += 1) {
    const members = [];
    for (let m = 0; m < memberCount; m += 1) {
      const minute = String(m % 10).padStart(2, "0");
      members.push({
        id: `m-${String(m).padStart(4, "0")}`,
        name: `Miembro ${m}`,
        createdAt: `2026-01-01T10:${minute}:00.000Z`,
      });
    }

    const expenses = [];
    for (let e = 0; e < expenseCount; e += 1) {
      const payerIndex = Math.floor(rand() * memberCount);
      const amountCents = 100 + Math.floor(rand() * 45_000);
      expenses.push({
        amountCents,
        paidBy: members[payerIndex].id,
      });
    }

    scenarios.push({ members, expenses });
  }

  return scenarios;
}

function percentile(sortedNumbers, p) {
  if (sortedNumbers.length === 0) return 0;
  const idx = Math.min(
    sortedNumbers.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedNumbers.length) - 1),
  );
  return sortedNumbers[idx];
}

function measureAlgorithm(fn, scenarios, warmupCount) {
  for (let w = 0; w < warmupCount; w += 1) {
    const sc = scenarios[w % scenarios.length];
    fn(sc.members, sc.expenses);
  }

  const durationsMs = [];
  let totalTx = 0;
  let maxTx = 0;

  for (const sc of scenarios) {
    const t0 = performance.now();
    const res = fn(sc.members, sc.expenses);
    const dt = performance.now() - t0;

    durationsMs.push(dt);
    const txCount = res.transactions.length;
    totalTx += txCount;
    if (txCount > maxTx) maxTx = txCount;
  }

  durationsMs.sort((a, b) => a - b);

  return {
    meanTx: totalTx / scenarios.length,
    maxTx,
    p50Ms: percentile(durationsMs, 50),
    p95Ms: percentile(durationsMs, 95),
  };
}

function main() {
  const { calculateGroupSettlement } = loadRealSettlementModule();
  const seedBase = 20260705;
  const configs = [
    { memberCount: 10, expenseCount: 40, scenarioCount: 80, warmup: 15 },
    { memberCount: 50, expenseCount: 200, scenarioCount: 60, warmup: 10 },
    { memberCount: 200, expenseCount: 800, scenarioCount: 40, warmup: 8 },
  ];

  console.log("=== Benchmark lib/settlement.ts ===");
  console.log(
    `Entorno: Node ${process.version} | ${os.platform()} ${os.arch()} | CPU: ${os.cpus()[0]?.model ?? "desconocida"}`,
  );
  console.log(
    "Carga del código real: typescript.transpileModule(lib/types.ts + lib/settlement.ts)",
  );
  console.log(`Semilla base determinista: ${seedBase}`);
  console.log("");

  for (const cfg of configs) {
    const scenarios = generateScenarios(
      cfg.memberCount,
      cfg.expenseCount,
      cfg.scenarioCount,
      seedBase + cfg.memberCount,
    );

    const heapStats = measureAlgorithm(
      calculateGroupSettlement,
      scenarios,
      cfg.warmup,
    );
    const resortStats = measureAlgorithm(
      naiveResortingGreedySettlement,
      scenarios,
      cfg.warmup,
    );
    const directStats = measureAlgorithm(
      naiveDirectPerExpenseSettlement,
      scenarios,
      cfg.warmup,
    );

    const txReductionPct =
      ((directStats.meanTx - heapStats.meanTx) / directStats.meanTx) * 100;
    const p50Speedup =
      heapStats.p50Ms > 0 ? resortStats.p50Ms / heapStats.p50Ms : 0;

    console.log(
      `--- N=${cfg.memberCount} miembros, E=${cfg.expenseCount} gastos (${cfg.scenarioCount} escenarios) ---`,
    );
    console.log(
      `  Heaps O(N log N) [real]    | tx media=${heapStats.meanTx.toFixed(1).padStart(7)} | tx max=${String(heapStats.maxTx).padStart(6)} | p50=${heapStats.p50Ms.toFixed(3)} ms | p95=${heapStats.p95Ms.toFixed(3)} ms`,
    );
    console.log(
      `  Greedy .sort O(N^2 log N)  | tx media=${resortStats.meanTx.toFixed(1).padStart(7)} | tx max=${String(resortStats.maxTx).padStart(6)} | p50=${resortStats.p50Ms.toFixed(3)} ms | p95=${resortStats.p95Ms.toFixed(3)} ms`,
    );
    console.log(
      `  Sin neteo O(E*N)           | tx media=${directStats.meanTx.toFixed(1).padStart(7)} | tx max=${String(directStats.maxTx).padStart(6)} | p50=${directStats.p50Ms.toFixed(3)} ms | p95=${directStats.p95Ms.toFixed(3)} ms`,
    );
    console.log(
      `  Resumen: reducción transferencias vs sin neteo = ${txReductionPct.toFixed(2)}% | speedup p50 heaps vs sort = ${p50Speedup.toFixed(2)}x`,
    );
    console.log("");
  }
}

main();
