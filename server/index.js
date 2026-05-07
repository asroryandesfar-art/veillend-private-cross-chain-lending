import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { readDb, writeDb } from "./db.js";
import { createDwalletIntent } from "./ika.js";
import { privateRiskCompute } from "./encrypt.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");
const publicDir = join(rootDir, "public");
const port = Number(process.env.PORT || 4173);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    await serveStatic(url.pathname, res);
  } catch (error) {
    sendJson(res, 500, { error: "Internal server error", detail: error.message });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Private Cross-Chain Lending running at http://127.0.0.1:${port}`);
});

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, { ok: true, service: "private-cross-chain-lending" });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/market") {
    const db = await readDb();
    sendJson(res, 200, shapeMarket(db));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/loans") {
    const body = await readBody(req);
    const db = await readDb();
    const vault = db.vaults.find((item) => item.id === body.vaultId);
    if (!vault) return sendJson(res, 404, { error: "Vault not found" });

    const principalUsd = Number(body.principalUsd);
    const durationDays = Number(body.durationDays || 30);
    const collateralUsd = vault.amount * vault.oraclePriceUsd;
    const privacy = privateRiskCompute({ collateralUsd, principalUsd });

    if (!privacy.publicProof.thresholdPassed) {
      return sendJson(res, 422, { error: "Encrypted risk proof rejected this loan request." });
    }

    const ikaIntent = createDwalletIntent({ vault, action: "LOCK_COLLATERAL", amountUsd: collateralUsd });
    const loan = {
      id: `loan_${Date.now()}`,
      borrowerId: vault.ownerId,
      vaultId: vault.id,
      principalUsd,
      aprBps: Number(body.aprBps || 900),
      durationDays,
      encryptedHealth: privacy.encryptedHealth,
      encryptedLtv: privacy.encryptedLtv,
      publicStatus: "seeking_lender",
      privateRiskBand: privacy.privateRiskBand,
      lenderId: null,
      createdAt: new Date().toISOString(),
      dueAt: new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString()
    };

    db.loans.unshift(loan);
    db.auditLog.unshift({
      id: `evt_${Date.now()}`,
      at: new Date().toISOString(),
      type: "LOAN_REQUESTED",
      message: `${vault.asset} collateral locked through Ika intent ${ikaIntent.id}.`,
      ikaIntent,
      publicProof: privacy.publicProof
    });

    await writeDb(db);
    sendJson(res, 201, { loan, ikaIntent, publicProof: privacy.publicProof });
    return;
  }

  if (req.method === "POST" && url.pathname.match(/^\/api\/loans\/[^/]+\/fund$/)) {
    const loanId = url.pathname.split("/")[3];
    const body = await readBody(req);
    const db = await readDb();
    const loan = db.loans.find((item) => item.id === loanId);
    if (!loan) return sendJson(res, 404, { error: "Loan not found" });
    if (loan.publicStatus !== "seeking_lender") return sendJson(res, 409, { error: "Loan is not open for funding" });

    loan.lenderId = body.lenderId || "usr_nara";
    loan.publicStatus = "active";
    db.auditLog.unshift({
      id: `evt_${Date.now()}`,
      at: new Date().toISOString(),
      type: "LOAN_FUNDED",
      message: `Loan ${loan.id} funded on Solana without bridging the collateral.`
    });

    await writeDb(db);
    sendJson(res, 200, { loan });
    return;
  }

  if (req.method === "POST" && url.pathname.match(/^\/api\/loans\/[^/]+\/repay$/)) {
    const loanId = url.pathname.split("/")[3];
    const db = await readDb();
    const loan = db.loans.find((item) => item.id === loanId);
    if (!loan) return sendJson(res, 404, { error: "Loan not found" });
    const vault = db.vaults.find((item) => item.id === loan.vaultId);
    const ikaIntent = createDwalletIntent({ vault, action: "RELEASE_COLLATERAL", amountUsd: loan.principalUsd });

    loan.publicStatus = "repaid";
    db.auditLog.unshift({
      id: `evt_${Date.now()}`,
      at: new Date().toISOString(),
      type: "LOAN_REPAID",
      message: `Collateral release approved through ${ikaIntent.protocol}.`,
      ikaIntent
    });

    await writeDb(db);
    sendJson(res, 200, { loan, ikaIntent });
    return;
  }

  sendJson(res, 404, { error: "Route not found" });
}

function shapeMarket(db) {
  const usersById = Object.fromEntries(db.users.map((user) => [user.id, user]));
  const vaultsById = Object.fromEntries(db.vaults.map((vault) => [vault.id, vault]));

  return {
    users: db.users,
    vaults: db.vaults,
    loans: db.loans.map((loan) => ({
      ...loan,
      borrower: usersById[loan.borrowerId],
      lender: usersById[loan.lenderId],
      vault: vaultsById[loan.vaultId],
      collateralUsd: vaultsById[loan.vaultId]
        ? Math.round(vaultsById[loan.vaultId].amount * vaultsById[loan.vaultId].oraclePriceUsd)
        : 0
    })),
    auditLog: db.auditLog.slice(0, 12)
  };
}

async function serveStatic(pathname, res) {
  const cleanPath = pathname === "/" ? "/index.html" : pathname;
  const normalized = normalize(cleanPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(publicDir, normalized);

  if (!filePath.startsWith(publicDir)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    const data = await readFile(join(publicDir, "index.html"));
    res.writeHead(200, { "Content-Type": mimeTypes[".html"] });
    res.end(data);
  }
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}
