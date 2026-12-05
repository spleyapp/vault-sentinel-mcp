/**
 * Live Solana Kamino Vaults Client
 * 100% read-only; verified against https://api.kamino.finance/kvaults/vaults (Dec 2026).
 */

import { ENDPOINTS } from "./config.mjs";
import { scoreKaminoVault } from "./scoring.mjs";

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "VaultSentinelMCP/1.0" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Kamino HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchKaminoVaults({ topMetrics = 10 } = {}) {
  const rawList = await fetchJson(ENDPOINTS.kaminoVaults, 10000);
  if (!Array.isArray(rawList)) return [];

  // Score baseline from raw vault state and take top active stable/USD vaults by AUM
  const prelim = rawList
    .map((v) => ({ raw: v, scored: scoreKaminoVault(v) }))
    .filter((x) => x.scored.totalAssetsUsd >= 250_000)
    .sort((a, b) => b.scored.totalAssetsUsd - a.scored.totalAssetsUsd);

  const selected = prelim.slice(0, 25);

  // Enrich top N vaults with live /metrics (APY, tokensAvailableUsd, tokensInvestedUsd) in parallel
  const metricsLimit = Math.min(topMetrics, selected.length);
  const metricResults = await Promise.allSettled(
    selected
      .slice(0, metricsLimit)
      .map((x) =>
        fetchJson(
          `${ENDPOINTS.kaminoVaults}/${x.raw.address}/metrics`,
          5000
        )
      )
  );

  return selected.map((x, idx) => {
    const m =
      idx < metricsLimit && metricResults[idx]?.status === "fulfilled"
        ? metricResults[idx].value
        : null;
    return m ? scoreKaminoVault(x.raw, m) : x.scored;
  });
}

export async function auditKaminoVault(address) {
  if (!address || address.length < 32 || address.length > 50) {
    throw new Error(`Invalid Solana Kamino vault address: "${address}"`);
  }

  const [rawList, metrics] = await Promise.all([
    fetchJson(ENDPOINTS.kaminoVaults, 10000),
    fetchJson(`${ENDPOINTS.kaminoVaults}/${address}/metrics`, 6000).catch(
      () => null
    ),
  ]);

  const found = Array.isArray(rawList)
    ? rawList.find((v) => v.address === address)
    : null;
  if (!found) {
    throw new Error(`Kamino vault ${address} not found on Solana mainnet.`);
  }

  const scored = scoreKaminoVault(found, metrics);
  return {
    ...scored,
    metricsRaw: metrics
      ? {
          apy24hPct: Number(metrics.apy24h || 0) * 100,
          apy7dPct: Number(metrics.apy7d || 0) * 100,
          apy30dPct: Number(metrics.apy30d || 0) * 100,
          sharePrice: metrics.sharePrice,
          tokenPrice: metrics.tokenPrice,
        }
      : null,
  };
}
