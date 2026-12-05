/**
 * VaultSentinel Official MCP Server (Zero-Dependency Stdio JSON-RPC 2.0 Transport)
 * Boots in <100ms via `npx -y github:spleyapp/vault-sentinel-mcp` with zero external packages.
 * Exposes 4 deterministic, 100% read-only live DeFi vault risk & x402 payment-spec tools.
 */

import readline from "node:readline";
import { VERSION } from "./config.mjs";
import {
  auditVaultExitLiquidity,
  getVaultTrapRadar,
  getX402PaymentInfo,
  scanWalletVaultExposure,
} from "./service.mjs";

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-03-26", "2024-11-05"];

export const TOOLS = [
  {
    name: "get_vault_trap_radar",
    description:
      "Fetch live curated DeFi vaults across Morpho Blue (Ethereum & Base) and Kamino (Solana), returning deterministic Safety Scores (0-100, Grade A-F), real withdrawable exit liquidity %, max market utilization %, curator fees, exotic collateral exposure, and active trap flags.",
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["all", "ethereum", "base", "solana"],
          default: "all",
          description: "Chain filter: all, ethereum, base, or solana",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 15,
          description: "Maximum number of vaults to return (1-50)",
        },
        mode: {
          type: "string",
          enum: ["traps", "safest", "all"],
          default: "traps",
          description:
            "Ranking mode: traps (worst risk first), safest (highest safe APY), or all (by TVL)",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "audit_vault_exit_liquidity",
    description:
      "Perform a deep deterministic audit of a single Morpho (Ethereum/Base) or Kamino (Solana) vault: per-market allocation & withdrawable liquidity, 5%/10%/20% collateral depeg bad-debt stress simulation, and live on-chain EIP-1967 proxy slot + curator/owner EOA vs multisig check via PublicNode RPC and Sourcify v2.",
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["ethereum", "base", "solana"],
          description: "Target blockchain: ethereum, base, or solana",
        },
        address: {
          type: "string",
          minLength: 32,
          description:
            "Vault contract address (0x... for Morpho Ethereum/Base, base58 pubkey for Solana Kamino)",
        },
      },
      required: ["chain", "address"],
      additionalProperties: false,
    },
  },
  {
    name: "scan_wallet_vault_exposure",
    description:
      "100% read-only wallet scan for any 0x EVM address across Ethereum and Base Morpho vaults. Identifies total deposited USD, trapped/illiquid vault exposure, worst safety grade, per-position utilization/exit liquidity, and upgrade links for full stress dossiers & continuous alerts.",
    inputSchema: {
      type: "object",
      properties: {
        address: {
          type: "string",
          pattern: "^0x[a-fA-F0-9]{40}$",
          description:
            "Public 0x EVM wallet address to inspect (100% read-only, no signing)",
        },
      },
      required: ["address"],
      additionalProperties: false,
    },
  },
  {
    name: "get_x402_payment_info",
    description:
      "Return machine-readable x402 v2 payment instructions (PayAI zero-KYC mainnet facilitator, Base Mainnet USDC $0.02-$0.05/call, payTo wallet address) and non-custodial Pro subscription / Stress Dossier pricing so autonomous agents and operators can pay programmatically.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
];

async function executeTool(name, rawArgs) {
  const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};

  if (name === "get_vault_trap_radar") {
    const chain = ["all", "ethereum", "base", "solana"].includes(args.chain)
      ? args.chain
      : "all";
    const mode = ["traps", "safest", "all"].includes(args.mode)
      ? args.mode
      : "traps";
    const rawLimit = Number(args.limit ?? 15);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
      : 15;
    const data = await getVaultTrapRadar({ chain, limit, mode });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "audit_vault_exit_liquidity") {
    const chain = String(args.chain || "").toLowerCase();
    const address = String(args.address || "").trim();
    if (!["ethereum", "base", "solana"].includes(chain)) {
      throw new Error("Invalid chain: must be one of ethereum, base, or solana");
    }
    if (address.length < 32) {
      throw new Error("Invalid vault address: must be at least 32 characters");
    }
    const data = await auditVaultExitLiquidity({ chain, address });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "scan_wallet_vault_exposure") {
    const address = String(args.address || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      throw new Error("Invalid address: must be a valid 0x EVM wallet address");
    }
    const data = await scanWalletVaultExposure({ address });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "get_x402_payment_info") {
    const data = getX402PaymentInfo();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  const err = new Error(`Unknown tool: ${name}`);
  err.code = -32602;
  throw err;
}

function writeJsonRpc(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

export async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;

  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return;
  }

  if (isNotification) return;

  try {
    if (method === "initialize") {
      const requested = params?.protocolVersion;
      const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
        ? requested
        : "2024-11-05";
      writeJsonRpc({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "vault-sentinel-mcp", version: VERSION },
        },
      });
      return;
    }

    if (method === "ping") {
      writeJsonRpc({ jsonrpc: "2.0", id, result: {} });
      return;
    }

    if (method === "tools/list") {
      writeJsonRpc({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      if (!toolName || typeof toolName !== "string") {
        writeJsonRpc({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Missing tool name" },
        });
        return;
      }
      try {
        const result = await executeTool(toolName, params?.arguments);
        writeJsonRpc({ jsonrpc: "2.0", id, result });
      } catch (toolErr) {
        if (toolErr?.code === -32602) {
          writeJsonRpc({
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: toolErr.message },
          });
        } else {
          writeJsonRpc({
            jsonrpc: "2.0",
            id,
            result: {
              isError: true,
              content: [
                {
                  type: "text",
                  text: JSON.stringify({ error: toolErr?.message || String(toolErr) }),
                },
              ],
            },
          });
        }
      }
      return;
    }

    writeJsonRpc({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    writeJsonRpc({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: err?.message || "Internal server error" },
    });
  }
}

export function createVaultSentinelServer() {
  return { name: "vault-sentinel-mcp", version: VERSION, tools: TOOLS, handleRpcMessage };
}

export async function startMcpStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    void handleRpcMessage(parsed);
  });
}
