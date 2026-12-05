/**
 * Clean CLI & Token-Efficient Formatting Helpers
 */

import { formatUsd } from "./scoring.mjs";

export function formatRadarTable(radar) {
  const lines = [];
  lines.push(
    `VaultSentinel Live Trap Radar (${radar.scannedAtUtc}) — Source: ${radar.source}`
  );
  lines.push(
    `Scanned: ${radar.summary.totalVaultsScanned} vaults (${formatUsd(radar.summary.totalTvlScannedUsd)} TVL) | Traps Detected: ${radar.summary.trapsDetected} (${formatUsd(radar.summary.totalTrapTvlUsd)} TVL)`
  );
  lines.push("─".repeat(118));
  lines.push(
    `${"GRADE".padEnd(6)} ${"SCORE".padEnd(6)} ${"CHAIN".padEnd(9)} ${"PROTO".padEnd(7)} ${"VAULT".padEnd(26)} ${"TVL".padStart(11)} ${"EXIT LIQ%".padStart(10)} ${"MAX UTIL%".padStart(10)} ${"APY%".padStart(9)}  TOP FLAG`
  );
  lines.push("─".repeat(118));

  for (const v of radar.vaults || []) {
    const flag = (v.trapFlags || [])[0] || "CLEAN";
    lines.push(
      `${String(v.grade).padEnd(6)} ${String(v.safetyScore + "/100").padEnd(6)} ${String(v.chain).slice(0, 8).padEnd(9)} ${String(v.protocol).slice(0, 6).padEnd(7)} ${String(v.name).slice(0, 25).padEnd(26)} ${formatUsd(v.totalAssetsUsd).padStart(11)} ${(v.exitLiquidityPct.toFixed(2) + "%").padStart(10)} ${(v.maxMarketUtilizationPct.toFixed(2) + "%").padStart(10)} ${(v.netApyPct.toFixed(1) + "%").padStart(9)}  ${flag}`
    );
  }
  lines.push("─".repeat(118));
  lines.push(
    `Web Terminal & Alerts: ${radar.upgrade?.webTerminal} | x402 API ($0.02 Base USDC): ${radar.upgrade?.x402Endpoint}`
  );
  return lines.join("\n");
}

export function formatVaultAudit(audit) {
  const lines = [];
  lines.push(
    `VaultSentinel Deep Audit: ${audit.name} [${audit.protocol.toUpperCase()} / ${audit.chain.toUpperCase()}]`
  );
  lines.push(`Address: ${audit.address}`);
  lines.push(
    `Grade: ${audit.grade} (${audit.safetyScore}/100) | Trap: ${audit.isTrap ? "YES" : "NO"} | Asset: ${audit.asset}`
  );
  lines.push(
    `TVL: ${formatUsd(audit.totalAssetsUsd)} | Real Exit Liquidity: ${formatUsd(audit.realExitLiquidityUsd)} (${audit.exitLiquidityPct.toFixed(2)}%) | Max Util: ${audit.maxMarketUtilizationPct.toFixed(2)}% | Net APY: ${audit.netApyPct.toFixed(2)}% | Curator Fee: ${audit.curatorFeePct.toFixed(1)}%`
  );
  if (audit.trapFlags?.length) {
    lines.push(`Risk Flags:\n  - ${audit.trapFlags.join("\n  - ")}`);
  }
  if (audit.stressSimulation) {
    lines.push(
      `Bad-Debt Stress Simulation (Primary Target Collateral: ${audit.stressSimulation.targetCollateral}, Exposure: ${formatUsd(audit.stressSimulation.targetExposureUsd)} / ${audit.stressSimulation.targetExposurePct}%):`
    );
    for (const s of audit.stressSimulation.scenarios) {
      lines.push(
        `  - ${s.depegPct}% depeg -> Exit Freeze: ${s.exitFreezePct}% (${formatUsd(s.estimatedFrozenUsd)}) | Est. Bad Debt: ${formatUsd(s.estimatedBadDebtUsd)} (${s.lpHaircutPct}% LP haircut) [${s.verdict}]`
      );
    }
  }
  if (audit.onchainGovernance) {
    const g = audit.onchainGovernance;
    lines.push(
      `On-Chain Governance (${g.rpcUsed}): Proxy=${g.proxy.isUpgradeableProxy ? g.proxy.implementationAddress : "None (Immutable)"} | Owner=${g.roles.owner?.kind} | Curator=${g.roles.curator?.kind} | Sourcify=${g.sourcify?.verified ? g.sourcify.match : "Unverified"}`
    );
  }
  return lines.join("\n");
}

export function formatWalletScan(scan) {
  const lines = [];
  lines.push(`VaultSentinel Read-Only Wallet Exposure Scan: ${scan.wallet}`);
  lines.push(
    `Total Deposited: ${formatUsd(scan.totalDepositedUsd)} across ${scan.positionCount} vault(s) | In Trap Vaults: ${formatUsd(scan.totalInTrapVaultsUsd)} (${scan.trapVaultCount}) | Worst Grade: ${scan.worstGrade} (${scan.worstSafetyScore}/100)`
  );
  if (!scan.positions.length) {
    lines.push("No active Morpho vault positions found on Ethereum or Base.");
  } else {
    lines.push("─".repeat(106));
    for (const p of scan.positions) {
      lines.push(
        `[${p.grade} ${String(p.safetyScore).padStart(3)}/100] ${p.chain.padEnd(8)} | ${p.vaultName.slice(0, 26).padEnd(26)} | Deposited: ${formatUsd(p.depositedUsd).padStart(11)} | ExitLiq: ${p.vaultExitLiquidityPct.toFixed(1).padStart(5)}% | MaxUtil: ${p.maxMarketUtilizationPct.toFixed(1).padStart(5)}% | ${(p.trapFlags[0] || "CLEAN")}`
      );
    }
    lines.push("─".repeat(106));
  }
  lines.push(
    `Upgrade for Full Stress Dossier ($29) or Real-Time Alerts ($49/mo USDC): ${scan.upgrade?.webWalletXray}`
  );
  return lines.join("\n");
}
