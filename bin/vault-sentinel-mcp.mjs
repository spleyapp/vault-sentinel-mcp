#!/usr/bin/env node
/**
 * VaultSentinel MCP Server + Standalone CLI
 * - Default (no args): starts Model Context Protocol (MCP) server over stdio
 * - CLI modes: --radar, --vault <chain> <addr>, --wallet <0x...>, --x402, --help
 */

import { VERSION } from "../src/config.mjs";
import {
  formatRadarTable,
  formatVaultAudit,
  formatWalletScan,
} from "../src/format.mjs";
import { startMcpStdioServer } from "../src/server.mjs";
import {
  auditVaultExitLiquidity,
  getVaultTrapRadar,
  getX402PaymentInfo,
  scanWalletVaultExposure,
} from "../src/service.mjs";

const args = process.argv.slice(2);

function printHelp() {
  console.log(`VaultSentinel MCP & CLI v${VERSION} — Headline APY Lies. Real Exit Liquidity Doesn't.
100% read-only DeFi vault risk oracle (Morpho Ethereum/Base + Kamino Solana + PayAI Base USDC x402).

USAGE:
  vault-sentinel-mcp                              Start MCP stdio server (Claude Code, Cursor, Claude Desktop, OpenClaw)
  vault-sentinel-mcp --radar [options]            Show live DeFi Vault Trap Radar
    --chain <all|ethereum|base|solana>            Filter chain (default: all)
    --mode <traps|safest|all>                     Ranking mode (default: traps)
    --limit <1-50>                                Max rows (default: 15)
    --json                                        Output raw JSON
  vault-sentinel-mcp --vault <chain> <address>    Deep vault exit-liquidity, stress test & EIP-1967 proxy audit
  vault-sentinel-mcp --wallet <0x...>             100% read-only Morpho wallet exposure scan (Ethereum + Base)
  vault-sentinel-mcp --x402                       Print machine-readable PayAI Base USDC x402 payment & API specs
  vault-sentinel-mcp --version                    Print version
  vault-sentinel-mcp --help                       Show this help

ENV VARS (optional):
  VAULT_SENTINEL_API_URL                          Optional hosted VaultSentinel API base URL

INSTALL IN CLAUDE CODE / CURSOR:
  claude mcp add vault-sentinel -- npx -y github:spleyapp/vault-sentinel-mcp
`);
}

function getFlagValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length && !args[idx + 1].startsWith("--")) {
    return args[idx + 1];
  }
  return fallback;
}

async function main() {
  // Default: MCP stdio server (never write logs to stdout)
  if (args.length === 0) {
    await startMcpStdioServer();
    return;
  }

  const asJson = args.includes("--json");

  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  if (args.includes("--version") || args.includes("-v")) {
    console.log(VERSION);
    return;
  }

  if (args.includes("--x402")) {
    const info = getX402PaymentInfo();
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  if (args.includes("--radar")) {
    const chain = getFlagValue("--chain", "all");
    const mode = getFlagValue("--mode", "traps");
    const limit = Number(getFlagValue("--limit", "15")) || 15;
    const radar = await getVaultTrapRadar({ chain, limit, mode });
    console.log(asJson ? JSON.stringify(radar, null, 2) : formatRadarTable(radar));
    return;
  }

  const vaultIdx = args.indexOf("--vault");
  if (vaultIdx !== -1) {
    const chain = args[vaultIdx + 1];
    const address = args[vaultIdx + 2];
    if (!chain || !address) {
      console.error(
        "Error: --vault requires <chain> <address>, e.g. --vault ethereum 0x55555815a5595991C3A0Ff119B59AEF6C8B55555"
      );
      process.exit(1);
    }
    const audit = await auditVaultExitLiquidity({ chain, address });
    console.log(asJson ? JSON.stringify(audit, null, 2) : formatVaultAudit(audit));
    return;
  }

  const walletIdx = args.indexOf("--wallet");
  if (walletIdx !== -1) {
    const address = args[walletIdx + 1];
    if (!address) {
      console.error("Error: --wallet requires a 0x EVM address.");
      process.exit(1);
    }
    const scan = await scanWalletVaultExposure({ address });
    console.log(asJson ? JSON.stringify(scan, null, 2) : formatWalletScan(scan));
    return;
  }

  console.error(`Unknown arguments: ${args.join(" ")}\nRun with --help for usage.`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`[vault-sentinel-mcp] Fatal error: ${err?.message || err}`);
  process.exit(1);
});
