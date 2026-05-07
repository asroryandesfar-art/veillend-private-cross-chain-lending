const state = {
  market: null,
  filter: "all"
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
  const response = await fetch("/api/market");
  state.market = await response.json();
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
  await mutate(`/api/loans/${loanId}/fund`, { lenderId: "usr_nara" }, "Loan funded on Solana.");
}

async function repayLoan(loanId) {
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
