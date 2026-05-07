const state = {
  market: null,
  filter: "all",
  staticMode: false
};

const demoMarket = {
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
      encryptedHealth: "enc:rephe:88c1a9d102ea...91aa",
      encryptedLtv: "enc:rephe:b01725e6f842...aa42",
      publicStatus: "active",
      privateRiskBand: "medium",
      lenderId: "usr_nara",
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
      dueAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 43).toISOString(),
      collateralUsd: 80250
    }
  ],
  auditLog: [
    {
      id: "evt_static",
      at: new Date().toISOString(),
      type: "DEMO_READY",
      message: "Static GitHub Pages demo initialized with Ika custody and Encrypt proof simulation."
    }
  ]
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0
});

const els = {
  totalCollateral: document.querySelector("#totalCollateral"),
  activeCredit: document.querySelector("#activeCredit"),
  privateComputes: document.querySelector("#privateComputes"),
  vaultId: document.querySelector("#vaultId"),
  vaultList: document.querySelector("#vaultList"),
  loanList: document.querySelector("#loanList"),
  auditLog: document.querySelector("#auditLog"),
  loanForm: document.querySelector("#loanForm"),
  privacyProof: document.querySelector("#privacyProof"),
  toast: document.querySelector("#toast"),
  refreshBtn: document.querySelector("#refreshBtn")
};

await loadMarket();

els.refreshBtn.addEventListener("click", loadMarket);
els.loanForm.addEventListener("submit", createLoan);

document.querySelectorAll(".segmented button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".segmented button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    state.filter = button.dataset.filter;
    renderLoans();
  });
});

async function loadMarket() {
  try {
    const response = await fetch("/api/market");
    if (!response.ok) throw new Error("API unavailable");
    state.market = await response.json();
    state.staticMode = false;
  } catch {
    state.staticMode = true;
    state.market = readStaticMarket();
  }
  render();
}

function render() {
  const { vaults, loans, auditLog } = state.market;
  const totalCollateral = vaults.reduce((sum, vault) => sum + vault.amount * vault.oraclePriceUsd, 0);
  const activeCredit = loans
    .filter((loan) => loan.publicStatus === "active")
    .reduce((sum, loan) => sum + loan.principalUsd, 0);

  els.totalCollateral.textContent = currency.format(totalCollateral);
  els.activeCredit.textContent = currency.format(activeCredit);
  els.privateComputes.textContent = String(loans.length * 2);

  els.vaultId.innerHTML = vaults
    .map((vault) => `<option value="${vault.id}">${vault.amount} ${vault.asset} on ${vault.sourceChain}</option>`)
    .join("");

  els.vaultList.innerHTML = vaults.map(renderVault).join("");
  els.auditLog.innerHTML = auditLog.map(renderAudit).join("");
  renderLoans();
}

function renderVault(vault) {
  const collateralUsd = vault.amount * vault.oraclePriceUsd;
  return `
    <article class="vault-card">
      <div>
        <div class="loan-title">
          <strong>${vault.amount} ${vault.asset}</strong>
          <span class="status active">${vault.status}</span>
        </div>
        <div class="meta">Native collateral on ${vault.sourceChain}, controlled by Solana policy and Ika threshold custody.</div>
        <div class="meta mono">${vault.ikaDwallet}</div>
      </div>
      <strong>${currency.format(collateralUsd)}</strong>
    </article>
  `;
}

function renderLoans() {
  const loans = state.market.loans.filter((loan) => state.filter === "all" || loan.publicStatus === state.filter);

  els.loanList.innerHTML = loans.length
    ? loans.map(renderLoan).join("")
    : `<div class="audit-card"><strong>No loans in this view</strong><span class="meta">Create a loan request from the borrower panel.</span></div>`;

  document.querySelectorAll("[data-action='fund']").forEach((button) => {
    button.addEventListener("click", () => fundLoan(button.dataset.loanId));
  });

  document.querySelectorAll("[data-action='repay']").forEach((button) => {
    button.addEventListener("click", () => repayLoan(button.dataset.loanId));
  });
}

function renderLoan(loan) {
  const apr = (loan.aprBps / 100).toFixed(2);
  const statusLabel = loan.publicStatus.replace("_", " ");
  const action =
    loan.publicStatus === "seeking_lender"
      ? `<button class="primary" data-action="fund" data-loan-id="${loan.id}">Fund loan</button>`
      : loan.publicStatus === "active"
        ? `<button data-action="repay" data-loan-id="${loan.id}">Repay</button>`
        : "";

  return `
    <article class="loan-card">
      <div>
        <div class="loan-title">
          <strong>${currency.format(loan.principalUsd)} USDC</strong>
          <span class="status ${loan.publicStatus}">${statusLabel}</span>
          <span class="pill">Risk: ${loan.privateRiskBand}</span>
        </div>
        <div class="meta">${loan.vault.asset} collateral stays native on ${loan.vault.sourceChain}; no bridge wrapper is minted or custodied by a centralized intermediary.</div>
        <div class="loan-stats">
          <div><span>Collateral</span><strong>${currency.format(loan.collateralUsd)}</strong></div>
          <div><span>APR</span><strong>${apr}%</strong></div>
          <div><span>Encrypted LTV</span><strong class="mono">${loan.encryptedLtv}</strong></div>
          <div><span>Due</span><strong>${new Date(loan.dueAt).toLocaleDateString()}</strong></div>
        </div>
      </div>
      <div class="loan-actions">${action}</div>
    </article>
  `;
}

function renderAudit(event) {
  const proof = event.publicProof ? `<span class="meta">Encrypt proof: ${event.publicProof.statement}</span>` : "";
  const ika = event.ikaIntent ? `<span class="meta mono">Ika intent: ${event.ikaIntent.protocol} / ${event.ikaIntent.result}</span>` : "";
  return `
    <article class="audit-card">
      <strong>${event.type}</strong>
      <span>${event.message}</span>
      ${proof}
      ${ika}
      <span class="meta">${new Date(event.at).toLocaleString()}</span>
    </article>
  `;
}

async function createLoan(event) {
  event.preventDefault();
  const form = new FormData(els.loanForm);
  const payload = Object.fromEntries(form.entries());

  if (state.staticMode) {
    createStaticLoan(payload);
    return;
  }

  try {
    const response = await fetch("/api/loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Loan request failed");

    els.privacyProof.innerHTML = `
      <span class="proof-icon">P</span>
      <div>
        <strong>${result.publicProof.protocol}</strong>
        <span>${result.publicProof.statement}</span>
        <span class="mono">${result.ikaIntent.id}: ${result.ikaIntent.result}</span>
      </div>
    `;
    showToast("Loan request created with encrypted risk proof.");
    await loadMarket();
  } catch (error) {
    showToast(error.message);
  }
}

async function fundLoan(loanId) {
  if (state.staticMode) {
    updateStaticLoan(loanId, "active", "Loan funded in static demo mode.");
    return;
  }
  await mutate(`/api/loans/${loanId}/fund`, { lenderId: "usr_nara" }, "Loan funded on Solana.");
}

async function repayLoan(loanId) {
  if (state.staticMode) {
    updateStaticLoan(loanId, "repaid", "Loan repaid in static demo mode.");
    return;
  }
  await mutate(`/api/loans/${loanId}/repay`, {}, "Loan repaid and collateral release intent created.");
}

async function mutate(path, payload, successMessage) {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Action failed");
    showToast(successMessage);
    await loadMarket();
  } catch (error) {
    showToast(error.message);
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function readStaticMarket() {
  const saved = window.localStorage.getItem("veillend-demo-market");
  const market = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(demoMarket));
  return hydrateMarket(market);
}

function writeStaticMarket(market) {
  window.localStorage.setItem("veillend-demo-market", JSON.stringify(market));
  state.market = market;
  render();
}

function createStaticLoan(payload) {
  const market = readStaticMarket();
  const vault = market.vaults.find((item) => item.id === payload.vaultId);
  const principalUsd = Number(payload.principalUsd);
  const collateralUsd = vault.amount * vault.oraclePriceUsd;
  const ltv = principalUsd / collateralUsd;

  if (ltv > 0.75) {
    showToast("Encrypted risk proof rejected this loan request.");
    return;
  }

  const loan = {
    id: `loan_static_${Date.now()}`,
    borrowerId: vault.ownerId,
    vaultId: vault.id,
    principalUsd,
    aprBps: Number(payload.aprBps || 900),
    durationDays: Number(payload.durationDays || 30),
    encryptedHealth: fakeCipher("health", collateralUsd / Math.max(principalUsd, 1)),
    encryptedLtv: fakeCipher("ltv", ltv),
    publicStatus: "seeking_lender",
    privateRiskBand: ltv > 0.72 ? "high" : ltv > 0.45 ? "medium" : "low",
    lenderId: null,
    createdAt: new Date().toISOString(),
    dueAt: new Date(Date.now() + Number(payload.durationDays || 30) * 24 * 60 * 60 * 1000).toISOString(),
    vault,
    collateralUsd: Math.round(collateralUsd)
  };

  market.loans.unshift(loan);
  market.auditLog.unshift({
    id: `evt_static_${Date.now()}`,
    at: new Date().toISOString(),
    type: "STATIC_LOAN_REQUESTED",
    message: "GitHub Pages demo created a private loan request with simulated encrypted LTV."
  });

  els.privacyProof.innerHTML = `
    <span class="proof-icon">P</span>
    <div>
      <strong>REPHE FHE simulation</strong>
      <span>Loan health and LTV were computed over encrypted inputs.</span>
      <span class="mono">ika_static: approved_by_policy</span>
    </div>
  `;
  writeStaticMarket(market);
  showToast("Loan request created in GitHub Pages demo mode.");
}

function updateStaticLoan(loanId, status, message) {
  const market = readStaticMarket();
  const loan = market.loans.find((item) => item.id === loanId);
  if (!loan) return;

  loan.publicStatus = status;
  if (status === "active") loan.lenderId = "usr_nara";
  market.auditLog.unshift({
    id: `evt_static_${Date.now()}`,
    at: new Date().toISOString(),
    type: status === "active" ? "STATIC_LOAN_FUNDED" : "STATIC_LOAN_REPAID",
    message
  });
  writeStaticMarket(market);
  showToast(message);
}

function fakeCipher(label, value) {
  const raw = `${label}:${value}:${Date.now()}`;
  let hash = 0;
  for (let index = 0; index < raw.length; index += 1) {
    hash = (hash << 5) - hash + raw.charCodeAt(index);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(12, "0");
  return `enc:rephe:${hex.slice(0, 8)}...${hex.slice(-6)}`;
}

function hydrateMarket(market) {
  const usersById = Object.fromEntries(market.users.map((user) => [user.id, user]));
  const vaultsById = Object.fromEntries(market.vaults.map((vault) => [vault.id, vault]));

  market.loans = market.loans.map((loan) => {
    const vault = vaultsById[loan.vaultId];
    return {
      ...loan,
      borrower: usersById[loan.borrowerId],
      lender: usersById[loan.lenderId],
      vault,
      collateralUsd: vault ? Math.round(vault.amount * vault.oraclePriceUsd) : loan.collateralUsd || 0
    };
  });

  return market;
}
