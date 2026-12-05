/**
 * VaultSentinel Official MCP Server (stdio transport via @modelcontextprotocol/sdk)
 * Exposes 4 deterministic, 100% read-only live DeFi vault risk & x402 payment-spec tools.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { VERSION } from "./config.mjs";
import {
  auditVaultExitLiquidity,
  getVaultTrapRadar,
  getX402PaymentInfo,
  scanWalletVaultExposure,
} from "./service.mjs";

export function createVaultSentinelServer() {
  const server = new McpServer({
    name: "vault-sentinel-mcp",
    version: VERSION,
  });

  server.tool(
    "get_vault_trap_radar",
    "Fetch live curated DeFi vaults across Morpho Blue (Ethereum & Base) and Kamino (Solana), returning deterministic Safety Scores (0-100, Grade A-F), real withdrawable exit liquidity %, max market utilization %, curator fees, exotic collateral exposure, and active trap flags.",
    {
      chain: z
        .enum(["all", "ethereum", "base", "solana"])
        .optional()
        .default("all")
        .describe("Chain filter: all, ethereum, base, or solana"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
        .default(15)
        .describe("Maximum number of vaults to return (1-50)"),
      mode: z
        .enum(["traps", "safest", "all"])
        .optional()
        .default("traps")
        .describe("Ranking mode: traps (worst risk first), safest (highest safe APY), or all (by TVL)"),
    },
    async ({ chain, limit, mode }) => {
      try {
        const data = await getVaultTrapRadar({ chain, limit, mode });
        return {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: err.message || String(err) }),
            },
          ],
        };
      }
    }
  );

  server.tool(
    "audit_vault_exit_liquidity",
    "Perform a deep deterministic audit of a single Morpho (Ethereum/Base) or Kamino (Solana) vault: per-market allocation & withdrawable liquidity, 5%/10%/20% collateral depeg bad-debt stress simulation, and live on-chain EIP-1967 proxy slot + curator/owner EOA vs multisig check via PublicNode RPC and Sourcify v2.",
    {
      chain: z
        .enum(["ethereum", "base", "solana"])
        .describe("Target blockchain: ethereum, base, or solana"),
      address: z
        .string()
        .min(32)
        .describe("Vault contract address (0x... for Morpho Ethereum/Base, base58 pubkey for Solana Kamino)"),
    },
    async ({ chain, address }) => {
      try {
        const data = await auditVaultExitLiquidity({ chain, address });
        return {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: err.message || String(err) }),
            },
          ],
        };
      }
    }
  );

  server.tool(
    "scan_wallet_vault_exposure",
    "100% read-only wallet scan for any 0x EVM address across Ethereum and Base Morpho vaults. Identifies total deposited USD, trapped/illiquid vault exposure, worst safety grade, per-position utilization/exit liquidity, and upgrade links for full stress dossiers & continuous alerts.",
    {
      address: z
        .string()
        .regex(/^0x[a-fA-F0-9]{40}$/, "Must be a valid 0x EVM wallet address")
        .describe("Public 0x EVM wallet address to inspect (100% read-only, no signing)"),
    },
    async ({ address }) => {
      try {
        const data = await scanWalletVaultExposure({ address });
        return {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        };
      } catch (err) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: err.message || String(err) }),
            },
          ],
        };
      }
    }
  );

  server.tool(
    "get_x402_payment_info",
    "Return machine-readable x402 v2 payment instructions (PayAI zero-KYC mainnet facilitator, Base Mainnet USDC $0.02-$0.05/call, payTo wallet address) and non-custodial Pro subscription / Stress Dossier pricing so autonomous agents and operators can pay programmatically.",
    {},
    async () => {
      const data = getX402PaymentInfo();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  return server;
}

export async function startMcpStdioServer() {
  const server = createVaultSentinelServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
