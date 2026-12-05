# VaultSentinel MCP & CLI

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
