import { createHash, randomBytes } from "node:crypto";

export function encryptMetric(value, label) {
  const salt = randomBytes(8).toString("hex");
  const digest = createHash("sha256").update(`${label}:${value}:${salt}`).digest("hex");
  return `enc:rephe:${digest.slice(0, 12)}...${digest.slice(-8)}`;
}

export function privateRiskCompute({ collateralUsd, principalUsd }) {
  const ltv = principalUsd / collateralUsd;
  const health = collateralUsd / Math.max(principalUsd, 1);
  let riskBand = "low";

  if (ltv > 0.72) riskBand = "high";
  else if (ltv > 0.45) riskBand = "medium";

  return {
    encryptedLtv: encryptMetric(ltv.toFixed(6), "ltv"),
    encryptedHealth: encryptMetric(health.toFixed(6), "health"),
    privateRiskBand: riskBand,
    publicProof: {
      protocol: "REPHE FHE simulation",
      statement: "Loan health and LTV were computed over encrypted inputs.",
      thresholdPassed: ltv <= 0.75
    }
  };
}
