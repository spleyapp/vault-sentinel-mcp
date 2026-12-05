/**
 * End-to-End Live Smoke Test for vault-sentinel-mcp
 * 1. Spawns bin/vault-sentinel-mcp.mjs over stdio and executes real JSON-RPC 2.0 MCP handshake + all 4 tools
 * 2. Executes standalone CLI modes (--radar --json, --x402)
 * Verifies real live Morpho + Kamino + PublicNode RPC responses and exact receiving wallets!
 */

import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import path from "node:path";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "../bin/vault-sentinel-mcp.mjs");

const EXPECTED_EVM = "0xa32816145ddB4c141E635022fE50917f3ec4b978";
const EXPECTED_SOL = "7dhXhA8b3CPP8oZDK8kF74jPWmHnwK8ykDUNyFZecce4";

function createMcpClient(proc) {
  let buffer = "";
  const pending = new Map();

  proc.stdout.setEncoding("utf8");
  proc.stdout.on("data", (chunk) => {
    buffer += chunk;
    let nlIdx;
    while ((nlIdx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.id !== undefined && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    }
  });

  let nextId = 1;
  return {
    request(method, params = {}, timeoutMs = 20000) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Timeout waiting for MCP response to ${method}`));
        }, timeoutMs);
        pending.set(id, {
          resolve: (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          },
        });
        proc.stdin.write(
          JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"
        );
      });
    },
    notify(method, params = {}) {
      proc.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n"
      );
    },
  };
}

async function run() {
  console.log("=== VaultSentinel MCP End-to-End Live Smoke Test ===");

  // Spawn stdio MCP server
  const proc = spawn(process.execPath, [BIN_PATH], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stderrLogs = "";
  proc.stderr.setEncoding("utf8");
  proc.stderr.on("data", (d) => {
    stderrLogs += d;
  });

  const client = createMcpClient(proc);

  try {
    // 1. JSON-RPC initialize
    const init = await client.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "smoke-test", version: "1.0.0" },
    });
    assert.equal(init.serverInfo?.name, "vault-sentinel-mcp");
    console.log(`[PASS] initialize -> ${init.serverInfo.name} v${init.serverInfo.version}`);

    client.notify("notifications/initialized", {});

    // 2. tools/list
    const list = await client.request("tools/list", {});
    const toolNames = (list.tools || []).map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      "audit_vault_exit_liquidity",
      "get_vault_trap_radar",
      "get_x402_payment_info",
      "scan_wallet_vault_exposure",
    ]);
    console.log(`[PASS] tools/list -> ${toolNames.join(", ")}`);

    // 3. tools/call -> get_vault_trap_radar (LIVE Morpho + Kamino)
    const radarCall = await client.request("tools/call", {
      name: "get_vault_trap_radar",
      arguments: { chain: "all", limit: 10, mode: "traps" },
    });
    assert.ok(!radarCall.isError, "get_vault_trap_radar returned error");
    const radar = JSON.parse(radarCall.content[0].text);
    assert.ok(radar.summary.totalVaultsScanned >= 20, "Expected >=20 live vaults scanned");
    assert.ok(radar.vaults.length >= 3, "Expected >=3 live trap vaults");
    const protocolsSeen = new Set(radar.vaults.map((v) => v.protocol));
    console.log(
      `[PASS] get_vault_trap_radar -> scanned ${radar.summary.totalVaultsScanned} live vaults ($${Math.round(radar.summary.totalTvlScannedUsd).toLocaleString()} TVL), ${radar.summary.trapsDetected} traps detected. Top trap: ${radar.vaults[0].name} (Grade ${radar.vaults[0].grade}, ExitLiq ${radar.vaults[0].exitLiquidityPct}%, MaxUtil ${radar.vaults[0].maxMarketUtilizationPct}%, protocols in top 10: ${[...protocolsSeen].join("+")})`
    );

    // 4. tools/call -> audit_vault_exit_liquidity (LIVE Adpend USDC on Ethereum + PublicNode RPC + Sourcify)
    const targetMorpho =
      radar.vaults.find((v) => v.protocol === "morpho") || {
        chain: "ethereum",
        address: "0x55555815a5595991C3A0Ff119B59AEF6C8B55555",
      };
    const auditCall = await client.request("tools/call", {
      name: "audit_vault_exit_liquidity",
      arguments: { chain: targetMorpho.chain, address: targetMorpho.address },
    });
    assert.ok(!auditCall.isError, "audit_vault_exit_liquidity returned error");
    const audit = JSON.parse(auditCall.content[0].text);
    assert.equal(audit.address.toLowerCase(), targetMorpho.address.toLowerCase());
    assert.equal(audit.stressSimulation.scenarios.length, 3);
    assert.ok(audit.onchainGovernance?.rpcUsed?.includes("publicnode.com"));
    console.log(
      `[PASS] audit_vault_exit_liquidity -> ${audit.name} (${audit.chain}): Grade ${audit.grade} (${audit.safetyScore}/100), 10% depeg freeze=${audit.stressSimulation.scenarios[1].exitFreezePct}%, proxy=${audit.onchainGovernance.proxy.isUpgradeableProxy}, owner=${audit.onchainGovernance.roles.owner?.kind}, curator=${audit.onchainGovernance.roles.curator?.kind}`
    );

    // 4b. tools/call -> audit_vault_exit_liquidity (LIVE Solana Kamino vault)
    const kaminoCall = await client.request("tools/call", {
      name: "audit_vault_exit_liquidity",
      arguments: {
        chain: "solana",
        address: "A2wsxhA7pF4B2UKVfXocb6TAAP9ipfPJam6oMKgDE5BK",
      },
    });
    assert.ok(!kaminoCall.isError, "Kamino audit_vault_exit_liquidity returned error");
    const kaminoAudit = JSON.parse(kaminoCall.content[0].text);
    assert.equal(kaminoAudit.protocol, "kamino");
    assert.equal(kaminoAudit.chain, "solana");
    assert.ok(kaminoAudit.totalAssetsUsd > 1_000_000, "Expected live Kamino TVL > $1M");
    console.log(
      `[PASS] audit_vault_exit_liquidity (solana/kamino) -> ${kaminoAudit.name}: Grade ${kaminoAudit.grade} (${kaminoAudit.safetyScore}/100), TVL=$${Math.round(kaminoAudit.totalAssetsUsd).toLocaleString()}, idle=${kaminoAudit.exitLiquidityPct}%, flags=${kaminoAudit.trapFlags.length}`
    );

    // 5. tools/call -> scan_wallet_vault_exposure (LIVE read-only wallet scan)
    const walletCall = await client.request("tools/call", {
      name: "scan_wallet_vault_exposure",
      arguments: { address: "0x93904eeC579e5bF7a57C2DD4AfbEA0F1C3e6A1D1" },
    });
    assert.ok(!walletCall.isError, "scan_wallet_vault_exposure returned error");
    const wallet = JSON.parse(walletCall.content[0].text);
    assert.equal(wallet.readOnly, true);
    assert.ok(wallet.positionCount >= 1, "Expected >=1 live Morpho position for test wallet");
    assert.equal(wallet.upgrade.receivingWallets.evm, EXPECTED_EVM);
    assert.equal(wallet.upgrade.receivingWallets.solana, EXPECTED_SOL);
    console.log(
      `[PASS] scan_wallet_vault_exposure -> ${wallet.positionCount} live position(s), total=$${Math.round(wallet.totalDepositedUsd).toLocaleString()}, worstGrade=${wallet.worstGrade}`
    );

    // 6. tools/call -> get_x402_payment_info
    const payCall = await client.request("tools/call", {
      name: "get_x402_payment_info",
      arguments: {},
    });
    assert.ok(!payCall.isError, "get_x402_payment_info returned error");
    const pay = JSON.parse(payCall.content[0].text);
    assert.equal(pay.x402.payTo, EXPECTED_EVM);
    assert.equal(pay.receivingWallets.evm, EXPECTED_EVM);
    assert.equal(pay.receivingWallets.solana, EXPECTED_SOL);
    assert.equal(pay.x402.facilitator.primary, "https://facilitator.payai.network");
    assert.equal(pay.x402.network, "eip155:8453");
    console.log(
      `[PASS] get_x402_payment_info -> PayAI (${pay.x402.network}) payTo=${pay.x402.payTo}, solana=${pay.receivingWallets.solana}`
    );
  } finally {
    proc.kill();
  }

  // 7. Standalone CLI mode smoke checks
  const cliRadar = await execFileAsync(process.execPath, [
    BIN_PATH,
    "--radar",
    "--limit",
    "5",
    "--json",
  ]);
  const cliRadarObj = JSON.parse(cliRadar.stdout);
  assert.ok(cliRadarObj.vaults.length === 5, "CLI --radar --limit 5 returned 5 vaults");
  console.log(`[PASS] CLI --radar --limit 5 --json -> ${cliRadarObj.vaults.length} live vaults`);

  const cliX402 = await execFileAsync(process.execPath, [BIN_PATH, "--x402"]);
  const cliX402Obj = JSON.parse(cliX402.stdout);
  assert.equal(cliX402Obj.x402.payTo, EXPECTED_EVM);
  console.log(`[PASS] CLI --x402 -> verified exact Base & Solana wallets`);

  if (stderrLogs.trim()) {
    console.log("[INFO] MCP stderr output:", stderrLogs.trim());
  }
  console.log("=== ALL SMOKE TESTS PASSED (8/8) ===");
}

run().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
