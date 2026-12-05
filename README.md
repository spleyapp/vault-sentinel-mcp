# VaultSentinel MCP & CLI

[![VaultSentinel MCP server](https://glama.ai/mcp/servers/spleyapp/vault-sentinel-mcp/badges/score.svg)](https://glama.ai/mcp/servers/spleyapp/vault-sentinel-mcp)

<!-- SPLEY-HERO-START -->
[![VaultSentinel — Live Morpho & Kamino DeFi Exit-Liquidity Trap Radar](./docs/preview.png)](https://vaultsentinel.netlify.app)

> **Live Web Terminal:** [vaultsentinel.netlify.app](https://vaultsentinel.netlify.app) · **100% Read-Only (Zero Wallet Connect)** · **x402 API:** `$0.02` Base Mainnet USDC · **Sibling DeFi/Trading Tools:** [OracleGuard](https://oracleguard.netlify.app) & [PolyTax8949](https://polytax8949.netlify.app)
<!-- SPLEY-HERO-END -->

**Headline APY Lies. Real Exit Liquidity Doesn't.**

`vault-sentinel-mcp` is a **100% read-only**, zero-config Model Context Protocol (MCP) server and standalone CLI that audits curated DeFi vaults across **Morpho Blue (Ethereum & Base)** and **Kamino (Solana)** for real withdrawable exit liquidity, utilization traps, collateral depeg bad-debt risk, and on-chain EIP-1967 proxy / curator EOA governance.

- **Web Terminal & Live Trap Leaderboard:** https://vaultsentinel.netlify.app
- **100% Read-Only Guarantee:** Never asks to connect a wallet, sign a transaction, or touch private keys.
- **Zero Auth Required:** Run immediately via `npx -y github:spleyapp/vault-sentinel-mcp` (queries live Morpho Blue GraphQL, Solana Kamino API, PublicNode RPCs, and Sourcify v2 directly).

---

## Live Smoking-Gun Vaults Caught (Scanned Dec 5, 2026)

Curated vault UIs optimize for deposits, hiding frozen withdrawal liquidity, 100%-utilized markets, exotic synthetic collateral (`sdeUSD`, `USR`, `yUSD`, RWA), predatory curator fees, and pending admin handoffs. Here is real live telemetry returned by `vault-sentinel-mcp --radar` today:

| Grade | Score | Chain | Protocol | Vault | Paper TVL | Real Exit Liq | Max Util | Headline APY | Top Live Risk Flag |
| :---: | :---: | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **F** | `0/100` | Ethereum | Morpho | **Adpend USDC** (`0x5555...5555`) | `$1.67B` | **`0.00%`** | `100.00%` | `5,359.8%` | `FROZEN_EXIT_LIQUIDITY` + `50%` curator fee + `100% sdeUSD` |
| **F** | `0/100` | Ethereum | Morpho | **1337 USDC** (`0x9464...96c1`) | `$892.93M` | **`0.00%`** | `100.00%` | `297,995.8%` | `FROZEN_EXIT_LIQUIDITY` + `APY_MIRAGE_ANOMALY` |
| **F** | `0/100` | Ethereum | Morpho | **MEV Capital Elixir USDC** | `$4.54M` | **`0.00%`** | `100.00%` | `133,843.1%` | `FROZEN_EXIT_LIQUIDITY` |
| **F** | `0/100` | Eth / Base | Morpho | **Apostro Resolv USDC** | `$5.44M` | **`0.00%`** | `100.00%` | `133,843.1%` | `FROZEN_EXIT_LIQUIDITY` |
| **F** | `2/100` | Ethereum | Morpho | **Gauntlet WETH Prime** | `$4.19M` | **`0.02%`** | `100.00%` | `7.5%` | `FROZEN_EXIT_LIQUIDITY (0.02% withdrawable)` |
| **F** | `20/100` | Ethereum | Morpho | **Steakhouse ETH** | `$4.75M` | **`0.42%`** | `100.00%` | `7.4%` | `FROZEN_EXIT_LIQUIDITY (0.42% withdrawable)` |
| **F** | `30/100` | Solana | Kamino | **Plume x Re7 USDC** | `$11.01M` | **`0.00%` idle** | `100.00%` | `6.5%` | `ZERO_IDLE_BUFFER` + `SINGLE_RESERVE_CONCENTRATION` |
| **D** | `44/100` | Solana | Kamino | **Sentora PYUSD** (`A2ws...E5BK`) | `$95.42M` | **`0.00%` idle** | `100.00%` | `4.3%` | `ZERO_IDLE_BUFFER` + **`PENDING_ADMIN_HANDOFF`** |

---

## 1-Line Install (MCP & CLI)

### Claude Code
```bash
claude mcp add vault-sentinel -- npx -y github:spleyapp/vault-sentinel-mcp
```

### Claude Desktop / Cursor / OpenClaw (`mcp.json` / `claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "vault-sentinel": {
      "command": "npx",
      "args": ["-y", "github:spleyapp/vault-sentinel-mcp"],
      "env": {
        "VAULT_SENTINEL_API_URL": "https://vaultsentinel.netlify.app"
      }
    }
  }
}
```
*(Setting `VAULT_SENTINEL_API_URL` is optional—when omitted, `vault-sentinel-mcp` queries Morpho Blue GraphQL, Solana Kamino API, PublicNode RPCs, and Sourcify v2 directly.)*

### Standalone CLI Mode (Humans & CI Scripts)
```bash
# Live cross-chain DeFi Vault Trap Radar (Morpho Ethereum/Base + Kamino Solana)
npx -y github:spleyapp/vault-sentinel-mcp --radar

# Filter to Solana Kamino or Base Morpho, or output JSON
npx -y github:spleyapp/vault-sentinel-mcp --radar --chain solana --limit 10
npx -y github:spleyapp/vault-sentinel-mcp --radar --chain base --mode safest --json

# Deep single-vault audit (bad-debt stress test + live EIP-1967 proxy & curator EOA check)
npx -y github:spleyapp/vault-sentinel-mcp --vault ethereum 0x55555815a5595991C3A0Ff119B59AEF6C8B55555
npx -y github:spleyapp/vault-sentinel-mcp --vault solana A2wsxhA7pF4B2UKVfXocb6TAAP9ipfPJam6oMKgDE5BK

# 100% read-only Morpho wallet exposure scan (Ethereum + Base)
npx -y github:spleyapp/vault-sentinel-mcp --wallet 0x93904eeC579e5bF7a57C2DD4AfbEA0F1C3e6A1D1

# Print machine-readable PayAI Base Mainnet USDC x402 payment & API specs
npx -y github:spleyapp/vault-sentinel-mcp --x402
```

---

## MCP Tools Exposed

| Tool | What It Computes Deterministically |
| :--- | :--- |
| **`get_vault_trap_radar`** | Scans live Morpho (Ethereum & Base) + Kamino (Solana) vaults and ranks active traps (`mode: "traps"`) or highest safe yields (`mode: "safest"`), returning Safety Score (`0-100`, Grade `A-F`), real exit liquidity %, max utilization %, curator fee %, exotic collateral %, and trap flags. |
| **`audit_vault_exit_liquidity`** | Deep X-Ray of any Morpho or Kamino vault: per-market withdrawable liquidity & LLTV, **5% / 10% / 20% collateral depeg bad-debt stress simulation**, live on-chain **EIP-1967 proxy slot** inspection + **curator/owner EOA vs Smart Contract** check via PublicNode RPC, and **Sourcify v2** verification status. |
| **`scan_wallet_vault_exposure`** | 100% read-only scan of any `0x` wallet across Ethereum & Base Morpho positions: total deposited USD, trapped/illiquid USD, worst vault grade, per-position risk flags, and Stress Dossier upgrade links. |
| **`get_x402_payment_info`** | Returns machine-readable **PayAI Base Mainnet USDC x402** endpoints, facilitator metadata, and Pro / Stress Dossier pricing for autonomous DeFi & yield-routing agents. |

---

## Hosted API, Autonomous Agent x402 Rail & Pro Alerts

Need automated pre-deposit gating for an autonomous yield agent, continuous utilization >88% alerts, or a downloadable multi-vault stress dossier?

### 1. Autonomous Agent Pay-Per-Call (`x402` — Base Mainnet USDC via PayAI)
- **Facilitator:** `https://facilitator.payai.network` *(zero-KYC mainnet)*
- **Network:** `eip155:8453` (Base Mainnet)
- **Asset:** USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
- **Recipient (`payTo`):** `0xa32816145ddB4c141E635022fE50917f3ec4b978`
- **Endpoints:**
  - `GET https://vaultsentinel.netlify.app/api/x402/vault-score?chain=ethereum&address=0x...` — **`$0.02 USDC`**
  - `GET https://vaultsentinel.netlify.app/api/x402/wallet-xray?address=0x...` — **`$0.05 USDC`**

### 2. Full Stress Dossiers & Continuous Pro Monitoring (Non-Custodial On-Chain Unlock)
Pay directly on-chain (Base USDC / Polygon USDC -> `0xa32816145ddB4c141E635022fE50917f3ec4b978`, or Solana SOL/USDC -> `7dhXhA8b3CPP8oZDK8kF74jPWmHnwK8ykDUNyFZecce4`) at **https://vaultsentinel.netlify.app**:
- **$29 One-Time Full Wallet & Multi-Vault Stress Dossier:** Complete per-vault depeg stress report + downloadable JSON/Markdown audit.
- **$49/mo LP Guardian (`$125/quarter`):** Unlimited X-Rays + instant webhook/Telegram alerts when watched vaults breach >88% utilization, drop >30% exit liquidity, or change collateral/fees.
- **$199/mo Fund / Treasury Shield (`$499/quarter`):** Multi-wallet DAO/fund monitoring, automated emergency-exit webhook triggers, 50k API calls/mo.

---

## Local Development & Smoke Testing

```bash
git clone https://github.com/spleyapp/vault-sentinel-mcp.git
cd vault-sentinel-mcp
npm install
npm test
```

`npm test` spawns `bin/vault-sentinel-mcp.mjs` over stdio, runs the full MCP JSON-RPC handshake (`initialize`, `tools/list`, and live `tools/call` across Morpho Ethereum/Base, Solana Kamino, read-only wallet scan, and x402 specs), and verifies CLI modes end-to-end.

## License

MIT © 2026 VaultSentinel (`spleyapp`)

<!-- SPLEY-UPGRADE-START -->
---

## Live Dec 5, 2026 Verified Trap Snapshot (134 Vaults · $3.84B TVL)

| Vault | Paper TVL | Real Instant Exit Liq | Key Risk Caught Live | Grade |
| :--- | :---: | :---: | :--- | :---: |
| **Adpend USDC (Morpho)** | `$1.675B` | `0.00%` (`$0`) | 99.9999% utilization / 100% `sdeUSD` bad-debt zombie | **F** |
| **1337 USDC (Morpho)** | `$893.4M` | `0.00%` | 100% zombie exposure, zero withdrawable liquidity | **F** |
| **Steakhouse ETH (Morpho)** | Multi-$M | `0.42%` | Severe withdrawal exit bottleneck | **D/F** |
| **Smokehouse USDC (Morpho)** | `$9.94M` | `<5%` | `95.3%–97.68%` peak utilization on `PT-reUSD-10DEC2026` | **D** |

### Instant Pro Unlocks & Machine APIs
- **$29 One-Time Wallet Stress Dossier** — Full multi-vault bad-debt depeg simulation & downloadable JSON/Markdown report ([Scan Free First](https://vaultsentinel.netlify.app)).
- **$49/mo LP Guardian ($125/qtr)** / **$199/mo Fund & Treasury Shield ($499/qtr)** — Continuous utilization & EIP-1967 proxy upgrade webhook alerts.
- **$499 Custom Treasury / DAO Risk Audit** — Book directly via the live form at [vaultsentinel.netlify.app](https://vaultsentinel.netlify.app) or [or@spley.app](mailto:or@spley.app).
- **PayAI `x402` Machine API:** `GET https://vaultsentinel.netlify.app/api/x402/vault-score` (`$0.02` Base USDC) & `/api/x402/wallet-xray` (`$0.05` Base USDC).

**Trading on Polymarket too?** Check resolution clauses on **[OracleGuard](https://oracleguard.netlify.app)** and reconcile 2026 expired losing shares before Dec 31 on **[PolyTax8949](https://polytax8949.netlify.app)**.

---

## More Live Spley Ventures Tools (Dec 2026)

Browse the unified storefront & paid-kit previews at **[spleyapp.github.io](https://spleyapp.github.io)** — all scanners are **100% read-only / client-side**, with instant non-custodial USDC/SOL unlocks, PayAI `x402` Base Mainnet APIs, and card/invoice or 24h DFY sprint requests via [or@spley.app](mailto:or@spley.app).

| Category | Live Tool | Free OSS CLI / MCP |
| :--- | :--- | :--- |
| **DeFi Vault Risk** | [VaultSentinel](https://vaultsentinel.netlify.app) — Morpho & Kamino real exit-liquidity radar | `npx -y github:spleyapp/vault-sentinel-mcp` |
| **Prediction Markets** | [OracleGuard](https://oracleguard.netlify.app) — Polymarket/Limitless UMA dispute & fake-arb auditor | `npx -y github:spleyapp/oracle-guard-mcp` |
| **Polymarket Tax** | [PolyTax8949](https://polytax8949.netlify.app) — Dec 31 tax-loss harvest & IRS Form 8949 / Koinly CSV | [spleyapp/polytax-8949-mcp](https://github.com/spleyapp/polytax-8949-mcp) |
| **MoR Migration** | [MoRSwitch](https://morswitch.netlify.app) — Lemon Squeezy Mar 31, 2027 shutdown switchboard & Kit | `npx -y github:spleyapp/ls-migrate-check` |
| **Shopify Compliance** | [ShopCliff](https://shopcliff.netlify.app) — Dec 8 `allowed_sources` & Jan 1 delisting auditor + 401 simulator | `npx -y github:spleyapp/shopcliff-check` |
| **CA SaaS & AI Tax** | [SB122Ready](https://sb122ready.netlify.app) — Jan 1, 2027 California SB 122 nexus & IaaS split calculator | [spleyapp/sb122-check](https://github.com/spleyapp/sb122-check) |
| **AI & n8n Hardening** | [StackBay Fortress](https://stackbay.netlify.app) — Post-Black-October hardened n8n & OpenClaw stacks | [n8n-hardened-railway](https://github.com/spleyapp/n8n-hardened-railway) · [agent-costguard-railway](https://github.com/spleyapp/agent-costguard-railway) |
| **3D / WebGL Shaders** | [ShaderDrop](https://shaderdrop-studio.netlify.app) — 60fps interactive Three.js/R3F/Godot/Unity shader studio | [spleyapp/shaderdrop-free](https://github.com/spleyapp/shaderdrop-free) |
| **Game SFX & Console** | [SynthJuice + GodotConsoleKit](https://synthjuice.netlify.app) — Pure WebAudio DSP SFX (0 AI tag) + Godot 4 console kit | [spleyapp/godot-console-glyphs-free](https://github.com/spleyapp/godot-console-glyphs-free) |

<!-- SPLEY-UPGRADE-END -->

## Glama MCP Server Directory

[![VaultSentinel MCP server](https://glama.ai/mcp/servers/spleyapp/vault-sentinel-mcp/badges/score.svg)](https://glama.ai/mcp/servers/spleyapp/vault-sentinel-mcp)

Explore this server on [Glama](https://glama.ai/mcp/servers/spleyapp/vault-sentinel-mcp) to:

- browse the server's read-only tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)
