import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "data");
const dbPath = join(dataDir, "db.json");

export const initialState = {
  users: [
    {
      id: "usr_alya",
      name: "Alya Capital",
      wallet: "SoLendAlya11111111111111111111111111111111",
      role: "borrower"
    },
    {
      id: "usr_nara",
      name: "Nara Yield",
      wallet: "SoLendNara22222222222222222222222222222222",
      role: "lender"
    }
  ],
  vaults: [
    {
      id: "vlt_btc_alya",
      ownerId: "usr_alya",
      asset: "BTC",
      sourceChain: "Bitcoin",
      amount: 1.25,
      oraclePriceUsd: 64200,
      ikaDwallet: "ika-devnet-dwallet-7R4kBtc",
      custodyPolicy: {
        spendLimitUsd: 25000,
        requiredApprovals: 2,
        allowedProgram: "SolanaPrivateLend1111111111111111111111"
      },
      status: "locked"
    }
  ],
  loans: [
    {
      id: "loan_demo_1",
      borrowerId: "usr_alya",
      vaultId: "vlt_btc_alya",
      principalUsd: 30000,
      aprBps: 850,
      durationDays: 45,
      encryptedHealth: "enc:rephe:0x88c1...91aa",
      encryptedLtv: "enc:rephe:0xb017...aa42",
      publicStatus: "active",
      privateRiskBand: "medium",
      lenderId: "usr_nara",
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
      dueAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 43).toISOString()
    }
  ],
  offers: [],
  auditLog: [
    {
      id: "evt_seed",
      at: new Date().toISOString(),
      type: "SYSTEM_SEEDED",
      message: "Demo market initialized with one BTC-backed private loan."
    }
  ]
};

export async function readDb() {
  await ensureDb();
  return JSON.parse(await readFile(dbPath, "utf8"));
}

export async function writeDb(nextDb) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(dbPath, `${JSON.stringify(nextDb, null, 2)}\n`, "utf8");
  return nextDb;
}

export async function resetDb() {
  return writeDb(initialState);
}

async function ensureDb() {
  try {
    await readFile(dbPath, "utf8");
  } catch {
    await resetDb();
  }
}
