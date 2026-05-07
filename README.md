# VeilLend: Private Cross-Chain Lending

VeilLend adalah prototype hackathon untuk pasar kredit on-chain di Solana. Peminjam bisa memakai BTC native di chain asal sebagai jaminan, meminjam USDC di Solana, dan menjaga rasio risiko seperti LTV serta health factor tetap privat.

## Masalah

Likuiditas lintas-chain biasanya membutuhkan bridge, wrapped asset, atau kustodian terpusat. Untuk peminjam institusional, ini menambah risiko custody, fragmentasi likuiditas, dan eksposur data sensitif seperti ukuran posisi atau rasio pinjaman.

## Target pengguna

- Borrower institusional yang ingin memakai BTC atau RWA lintas-chain sebagai collateral tanpa bridge.
- Lender DeFi yang ingin memberi kredit di Solana dengan bukti risiko yang cukup tanpa melihat seluruh data sensitif.
- Treasury, fund, dan desk market making yang butuh kontrol custody lebih aman.

## Cara kerja

1. Borrower mengunci collateral native, misalnya BTC di Bitcoin.
2. Ika dWallet mensimulasikan custody 2PC-MPC sehingga program Solana bisa menegakkan policy tanpa mengambil alih private key.
3. Encrypt REPHE mensimulasikan komputasi privat untuk LTV dan health factor.
4. Jika encrypted risk proof lolos threshold, loan request muncul di market.
5. Lender mendanai USDC di Solana.
6. Saat borrower repay, Ika membuat intent untuk melepas collateral.

Catatan: integrasi Ika dan Encrypt di repo ini adalah adapter simulasi devnet untuk kebutuhan prototype lokal. Modulnya sengaja dipisahkan di `server/ika.js` dan `server/encrypt.js` agar bisa diganti dengan SDK/API asli saat tersedia.

## Fitur

- Dashboard lending langsung pakai, bukan landing page.
- Backend API native Node.js tanpa dependency eksternal.
- Database JSON lokal di `data/db.json`.
- Simulasi dWallet Ika untuk lock dan release collateral.
- Simulasi Encrypt REPHE untuk encrypted LTV dan health factor.
- Audit trail protokol untuk demo video.
- Flow create loan, fund loan, dan repay loan.

## Menjalankan lokal

Pastikan Node.js sudah tersedia.

```bash
cd private-cross-chain-lending
node server/seed.js
node server/index.js
```

Buka:

```text
http://127.0.0.1:4173
```

Alternatif:

```bash
npm run seed
npm start
```

Jika PowerShell memblokir `npm.ps1`, gunakan `npm.cmd run seed` dan `npm.cmd start`, atau langsung jalankan perintah `node` di atas.

## API

```text
GET  /api/health
GET  /api/market
POST /api/loans
POST /api/loans/:id/fund
POST /api/loans/:id/repay
```

Contoh payload membuat loan:

```json
{
  "vaultId": "vlt_btc_alya",
  "principalUsd": 25000,
  "aprBps": 875,
  "durationDays": 45
}
```

## Struktur

```text
private-cross-chain-lending/
  public/
    index.html
    styles.css
    app.js
  server/
    db.js
    encrypt.js
    ika.js
    index.js
    seed.js
  data/
    db.json
  package.json
  README.md
```

## Demo video singkat

Alur demo yang disarankan:

1. Tunjukkan BTC collateral vault yang tetap native di Bitcoin.
2. Buat loan request baru dan jelaskan encrypted LTV/health proof.
3. Fund loan dari sisi lender.
4. Repay loan dan tunjukkan Ika release intent di audit trail.
5. Tekankan bahwa collateral tidak dibridge dan data risiko sensitif tidak dibuka publik.

## Roadmap integrasi nyata

- Ganti `server/ika.js` dengan panggilan Ika devnet untuk dWallet creation, policy enforcement, dan signature intent.
- Ganti `server/encrypt.js` dengan REPHE/FHE encrypted input, compute, dan proof verification.
- Tambahkan Solana program untuk escrow USDC, loan state, dan repayment settlement.
- Tambahkan oracle harga dan liquidation keeper.
- Tambahkan wallet adapter untuk borrower/lender.
