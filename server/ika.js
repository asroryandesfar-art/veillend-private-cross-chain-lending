import { createHash, randomUUID } from "node:crypto";

export function createDwalletIntent({ vault, action, amountUsd }) {
  const payload = {
    vaultId: vault.id,
    sourceChain: vault.sourceChain,
    asset: vault.asset,
    ikaDwallet: vault.ikaDwallet,
    action,
    amountUsd,
    policy: vault.custodyPolicy,
    nonce: randomUUID()
  };

  return {
    id: `ika_${payload.nonce.slice(0, 8)}`,
    network: "Ika Devnet",
    protocol: "2PC-MPC dWallet",
    payload,
    signatureShare: hashPayload(payload),
    result: "approved_by_policy"
  };
}

function hashPayload(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
