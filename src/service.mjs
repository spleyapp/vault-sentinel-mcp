/**
 * Unified VaultSentinel Service Layer
 * Calls hosted VaultSentinel API if VAULT_SENTINEL_API_URL is configured (with automatic live fallback),
 * otherwise queries Morpho Blue GraphQL, Solana Kamino API, PublicNode RPCs, and Sourcify v2 directly.
 */

import {
  HAS_HOSTED_API,
  HOSTED_SITE_URL,
  VERSION,
  WALLETS,
  X402_CONFIG,
} from "./config.mjs";
import {
  auditMorphoVault,
  fetchMorphoVaults,
  scanMorphoWallet,
} from "./morpho.mjs";
import { auditKaminoVault, fetchKaminoVaults } from "./kamino.mjs";

async function tryHostedJson(path) {
  if (!HAS_HOSTED_API) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${HOSTED_SITE_URL}${path}`, {
      headers: { "user-agent": `VaultSentinelMCP/${VERSION}` },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getVaultTrapRadar({
  chain = "all",
  limit = 15,
  mode = "traps",
} = {}) {
  const normChain = String(chain || "all").toLowerCase();
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 50);

  // Optional hosted proxy when VAULT_SENTINEL_API_URL is set
  const hosted = await tryHostedJson(
    `/api/radar?chain=${encodeURIComponent(normChain)}&limit=${safeLimit}`
  );
  if (hosted && Array.isArray(hosted.vaults)) {
    return {
      source: `hosted:${HOSTED_SITE_URL}`,
      scannedAtUtc: new Date().toISOString(),
      ...hosted,
    };
  }

  const tasks = [];
  if (normChain === "all" || normChain === "ethereum" || normChain === "base") {
    tasks.push(fetchMorphoVaults({ chain: normChain, first: 60 }));
  }
  if (normChain === "all" || normChain === "solana") {
    tasks.push(fetchKaminoVaults({ topMetrics: 10 }));
  }

  const settled = await Promise.allSettled(tasks);
  const allVaults = [];
  const errors = [];
  for (const r of settled) {
    if (r.status === "fulfilled") allVaults.push(...r.value);
    else errors.push(r.reason?.message || "Upstream error");
  }

  // Traps: sort by severity (traps first, lowest safetyScore, then highest TVL at risk)
  const traps = allVaults
    .filter((v) => v.isTrap || v.safetyScore < 65)
    .sort((a, b) => {
      if (a.safetyScore !== b.safetyScore) return a.safetyScore - b.safetyScore;
      return b.totalAssetsUsd - a.totalAssetsUsd;
    });

  // Safest yields: score >= 75, TVL >= $1M, sorted by netApyPct desc
  const safest = allVaults
    .filter((v) => v.safetyScore >= 75 && v.totalAssetsUsd >= 1_000_000)
    .sort((a, b) => b.netApyPct - a.netApyPct);

  const selected =
    mode === "safest"
      ? safest.slice(0, safeLimit)
      : mode === "all"
        ? [...allVaults]
            .sort((a, b) => b.totalAssetsUsd - a.totalAssetsUsd)
            .slice(0, safeLimit)
        : traps.slice(0, safeLimit);

  // Strip verbose market arrays in radar summary to preserve LLM context budget
  const compact = selected.map((v) => ({
    protocol: v.protocol,
    chain: v.chain,
    address: v.address,
    name: v.name,
    asset: v.asset,
    totalAssetsUsd: v.totalAssetsUsd,
    realExitLiquidityUsd: v.realExitLiquidityUsd,
    exitLiquidityPct: v.exitLiquidityPct,
    maxMarketUtilizationPct: v.maxMarketUtilizationPct,
    netApyPct: v.netApyPct,
    curatorFeePct: v.curatorFeePct,
    exoticCollateralPct: v.exoticCollateralPct,
    timelockHours: v.timelockHours,
    safetyScore: v.safetyScore,
    grade: v.grade,
    isTrap: v.isTrap,
    trapFlags: v.trapFlags,
  }));

  const totalTvlScannedUsd = allVaults.reduce(
    (s, v) => s + (v.totalAssetsUsd || 0),
    0
  );
  const totalTrapTvlUsd = traps.reduce(
    (s, v) => s + (v.totalAssetsUsd || 0),
    0
  );

  return {
    source: "live-direct:morpho-graphql+kamino-api",
    scannedAtUtc: new Date().toISOString(),
    chainFilter: normChain,
    mode,
    summary: {
      totalVaultsScanned: allVaults.length,
      trapsDetected: traps.length,
      safestQualified: safest.length,
      totalTvlScannedUsd: Math.round(totalTvlScannedUsd),
      totalTrapTvlUsd: Math.round(totalTrapTvlUsd),
    },
    vaults: compact,
    errors: errors.length ? errors : undefined,
    upgrade: {
      webTerminal: HOSTED_SITE_URL,
      x402Endpoint: `${HOSTED_SITE_URL}/api/x402/vault-score`,
      proAlerts:
        "Continuous utilization >88% & exit-liquidity drop webhook/Telegram alerts ($49/mo Base/Polygon USDC or SOL).",
    },
  };
}

export async function auditVaultExitLiquidity({ chain, address }) {
  const normChain = String(chain || "").toLowerCase();
  const hosted = await tryHostedJson(
    `/api/vault?chain=${encodeURIComponent(normChain)}&address=${encodeURIComponent(address)}`
  );
  if (hosted && hosted.address) {
    return {
      source: `hosted:${HOSTED_SITE_URL}`,
      scannedAtUtc: new Date().toISOString(),
      ...hosted,
    };
  }

  let result;
  if (normChain === "solana" || normChain === "sol" || normChain === "kamino") {
    result = await auditKaminoVault(address);
  } else {
    result = await auditMorphoVault({ chain: normChain || "ethereum", address });
  }

  return {
    source:
      normChain === "solana"
        ? "live-direct:kamino-api"
        : "live-direct:morpho-graphql+publicnode-rpc+sourcify-v2",
    scannedAtUtc: new Date().toISOString(),
    ...result,
    upgrade: {
      fullDossierUrl: `${HOSTED_SITE_URL}/?vault=${encodeURIComponent(address)}&chain=${encodeURIComponent(result.chain)}`,
      badgeUrl: `${HOSTED_SITE_URL}/api/badge?chain=${encodeURIComponent(result.chain)}&address=${encodeURIComponent(address)}`,
      x402MachineAudit: `${HOSTED_SITE_URL}/api/x402/vault-score?chain=${encodeURIComponent(result.chain)}&address=${encodeURIComponent(address)} ($0.02 Base USDC)`,
    },
  };
}

export async function scanWalletVaultExposure({ address }) {
  const hosted = await tryHostedJson(
    `/api/wallet-xray?address=${encodeURIComponent(address)}`
  );
  if (hosted && hosted.wallet) {
    return {
      source: `hosted:${HOSTED_SITE_URL}`,
      scannedAtUtc: new Date().toISOString(),
      ...hosted,
    };
  }

  const result = await scanMorphoWallet(address);
  return {
    source: "live-direct:morpho-graphql (100% read-only)",
    scannedAtUtc: new Date().toISOString(),
    securityNotice:
      "100% READ-ONLY SCAN — VaultSentinel never requests wallet connection, signatures, or private keys.",
    ...result,
    upgrade: {
      webWalletXray: `${HOSTED_SITE_URL}/?wallet=${encodeURIComponent(address)}`,
      oneTimeStressDossier:
        "$29 one-time full per-vault depeg stress dossier + JSON/Markdown export (Base/Polygon USDC or SOL).",
      continuousMonitoring:
        "$49/mo LP Guardian or $199/mo Fund Shield for real-time exit-liquidity & utilization >88% alerts.",
      x402WalletXray: `${HOSTED_SITE_URL}/api/x402/wallet-xray?address=${encodeURIComponent(address)} ($0.05 Base USDC via PayAI)`,
      receivingWallets: WALLETS,
    },
  };
}

export function getX402PaymentInfo() {
  const baseUrl = HOSTED_SITE_URL;
  return {
    service: "VaultSentinel",
    version: VERSION,
    tagline: "Headline APY Lies. Real Exit Liquidity Doesn't.",
    readOnlyGuarantee:
      "100% read-only DeFi vault risk oracle — never asks to sign wallet transactions for scanning.",
    hostedBaseUrl: baseUrl,
    discoveryUrls: {
      wellKnownX402: `${baseUrl}/.well-known/x402`,
      agentCard: `${baseUrl}/.well-known/agent-card.json`,
      llmsTxt: `${baseUrl}/llms.txt`,
      mcpGitHubInstall: "npx -y github:spleyapp/vault-sentinel-mcp",
    },
    x402: {
      ...X402_CONFIG,
      endpoints: X402_CONFIG.endpoints.map((ep) => ({
        ...ep,
        url: `${baseUrl}${ep.path}`,
      })),
    },
    receivingWallets: WALLETS,
  };
}
