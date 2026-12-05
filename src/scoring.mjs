/**
 * Deterministic Vault Safety Scoring & Bad-Debt Stress Simulation Engine
 * Zero LLM hallucinations — 100% verifiable math from live on-chain/protocol telemetry.
 */

import { BLUECHIP_COLLATERALS, EXOTIC_PATTERNS } from "./config.mjs";

export function isExoticCollateral(symbol) {
  if (!symbol) return false;
  const upper = String(symbol).toUpperCase().trim();
  if (BLUECHIP_COLLATERALS.has(upper)) return false;
  if (EXOTIC_PATTERNS.some((rx) => rx.test(upper))) return true;
  // Anything non-bluechip (custom LP, wrapper, synthetic stable, long-tail token)
  return true;
}

export function gradeFromScore(score) {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 35) return "D";
  return "F";
}

export function formatUsd(n) {
  if (!Number.isFinite(n)) return "$0";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export function formatPct(ratio) {
  if (!Number.isFinite(ratio)) return "0.00%";
  return `${(ratio * 100).toFixed(2)}%`;
}

/**
 * Score a live Morpho MetaMorpho Vault from GraphQL telemetry.
 */
export function scoreMorphoVault(raw) {
  const state = raw?.state || {};
  const allocations = Array.isArray(state.allocation) ? state.allocation : [];
  const totalAssetsUsd = Number(state.totalAssetsUsd || 0);
  const netApy = Number(state.netApy || 0);
  const fee = Number(state.fee || 0);
  const timelockSec = Number(state.timelock ?? 0);

  let realExitLiquidityUsd = 0;
  let maxMarketUtilization = 0;
  let highLltvUsd = 0;
  let exoticCollateralUsd = 0;
  let totalAllocatedUsd = 0;
  let marketWarningsCount = 0;

  const markets = [];
  for (const alloc of allocations) {
    const supplyUsd = Number(alloc?.supplyAssetsUsd || 0);
    const mkt = alloc?.market || {};
    const mktState = mkt.state || {};
    const utilization = Number(mktState.utilization || 0);
    const mktLiqUsd = Number(mktState.liquidityAssetsUsd || 0);
    const lltvRaw = Number(mkt.lltv || 0);
    const lltv = lltvRaw > 1e10 ? lltvRaw / 1e18 : lltvRaw;
    const collateralSymbol = mkt.collateralAsset?.symbol || "IDLE/NONE";
    const loanSymbol = mkt.loanAsset?.symbol || raw?.asset?.symbol || "?";
    const warnings = Array.isArray(mkt.warnings) ? mkt.warnings : [];

    // Idle market (no collateralAsset) is 100% liquid; active market withdrawable is capped by market liquidity
    const isIdle = !mkt.collateralAsset;
    const withdrawableUsd = isIdle ? supplyUsd : Math.min(supplyUsd, mktLiqUsd);

    if (supplyUsd > 0) {
      totalAllocatedUsd += supplyUsd;
      realExitLiquidityUsd += withdrawableUsd;
      if (!isIdle && utilization > maxMarketUtilization) {
        maxMarketUtilization = utilization;
      }
      if (!isIdle && lltv >= 0.86) {
        highLltvUsd += supplyUsd;
      }
      if (!isIdle && isExoticCollateral(collateralSymbol)) {
        exoticCollateralUsd += supplyUsd;
      }
    }

    marketWarningsCount += warnings.length;

    if (supplyUsd > 1 || allocations.length <= 8) {
      markets.push({
        marketId: mkt.marketId || null,
        pair: isIdle ? `IDLE (${loanSymbol})` : `${collateralSymbol}/${loanSymbol}`,
        collateralSymbol,
        loanSymbol,
        isIdle,
        supplyAssetsUsd: round2(supplyUsd),
        shareOfVaultPct:
          totalAssetsUsd > 0 ? round2((supplyUsd / totalAssetsUsd) * 100) : 0,
        marketLiquidityUsd: round2(mktLiqUsd),
        withdrawableUsd: round2(withdrawableUsd),
        utilizationPct: round2(utilization * 100),
        lltvPct: round2(lltv * 100),
        exoticCollateral: !isIdle && isExoticCollateral(collateralSymbol),
        oracleAddress: mkt.oracle?.address || null,
        oracleType: mkt.oracle?.type || null,
        warnings: warnings.map((w) => `${w.level}:${w.type}`),
      });
    }
  }

  markets.sort((a, b) => b.supplyAssetsUsd - a.supplyAssetsUsd);

  const denom = Math.max(totalAssetsUsd, totalAllocatedUsd, 1);
  const exitLiquidityRatio = Math.min(1, realExitLiquidityUsd / denom);
  const highLltvExposure = Math.min(1, highLltvUsd / denom);
  const exoticCollateralExposure = Math.min(1, exoticCollateralUsd / denom);
  const vaultWarnings = Array.isArray(raw?.warnings) ? raw.warnings : [];
  const totalWarnings = vaultWarnings.length + marketWarningsCount;

  // Deterministic penalty model (100 = pristine, 0 = severe liquidity/bad-debt trap)
  let score = 100;
  const trapFlags = [];

  // 1. Real Exit Liquidity Penalty (max -45 pts)
  if (exitLiquidityRatio < 0.01) {
    score -= 45;
    trapFlags.push(
      `FROZEN_EXIT_LIQUIDITY (${(exitLiquidityRatio * 100).toFixed(4)}% withdrawable)`
    );
  } else if (exitLiquidityRatio < 0.05) {
    score -= 36;
    trapFlags.push(
      `CRITICAL_LOW_EXIT_LIQUIDITY (${(exitLiquidityRatio * 100).toFixed(2)}% withdrawable)`
    );
  } else if (exitLiquidityRatio < 0.15) {
    score -= 24;
    trapFlags.push(
      `TIGHT_EXIT_LIQUIDITY (${(exitLiquidityRatio * 100).toFixed(1)}% withdrawable)`
    );
  } else if (exitLiquidityRatio < 0.3) {
    score -= 12;
  }

  // 2. Peak Market Utilization Penalty (max -22 pts)
  if (maxMarketUtilization >= 0.99) {
    score -= 22;
    trapFlags.push(
      `MAXED_MARKET_UTILIZATION (${(maxMarketUtilization * 100).toFixed(2)}%)`
    );
  } else if (maxMarketUtilization >= 0.95) {
    score -= 15;
    trapFlags.push(
      `EXTREME_UTILIZATION (${(maxMarketUtilization * 100).toFixed(2)}%)`
    );
  } else if (maxMarketUtilization >= 0.9) {
    score -= 8;
    trapFlags.push(
      `HIGH_UTILIZATION (${(maxMarketUtilization * 100).toFixed(1)}%)`
    );
  }

  // 3. Exotic / Synthetic / Yield-Bearing Collateral Exposure (max -18 pts)
  if (exoticCollateralExposure >= 0.5) {
    score -= 18;
    trapFlags.push(
      `HEAVY_EXOTIC_COLLATERAL (${(exoticCollateralExposure * 100).toFixed(0)}% non-bluechip)`
    );
  } else if (exoticCollateralExposure >= 0.2) {
    score -= 10;
    trapFlags.push(
      `EXOTIC_COLLATERAL_EXPOSURE (${(exoticCollateralExposure * 100).toFixed(0)}%)`
    );
  }

  // 4. High LLTV (>=86%) Liquidation Haircut Risk (max -10 pts)
  if (highLltvExposure >= 0.6) {
    score -= 10;
    trapFlags.push(
      `HIGH_LLTV_CONCENTRATION (${(highLltvExposure * 100).toFixed(0)}% at >=86% LLTV)`
    );
  } else if (highLltvExposure >= 0.25) {
    score -= 5;
  }

  // 5. Predatory Curator Performance Fee (max -12 pts)
  if (fee >= 0.3) {
    score -= 12;
    trapFlags.push(`PREDATORY_CURATOR_FEE (${(fee * 100).toFixed(1)}%)`);
  } else if (fee >= 0.2) {
    score -= 6;
    trapFlags.push(`HIGH_CURATOR_FEE (${(fee * 100).toFixed(1)}%)`);
  }

  // 6. Headline APY Distortion / Mirages (e.g. >100% APY from bad-debt/zero-liq spikes)
  if (netApy > 1.0) {
    score -= 12;
    trapFlags.push(`APY_MIRAGE_ANOMALY (${(netApy * 100).toFixed(0)}% headline APY)`);
  } else if (netApy > 0.35) {
    score -= 5;
  }

  // 7. Zero Timelock Governance Risk
  if (timelockSec === 0) {
    score -= 8;
    trapFlags.push("ZERO_TIMELOCK_GOVERNANCE");
  } else if (timelockSec < 86400) {
    score -= 4;
    trapFlags.push(`SHORT_TIMELOCK (${Math.round(timelockSec / 3600)}h)`);
  }

  // 8. Official Morpho Warnings
  if (totalWarnings > 0) {
    const redWarnings =
      vaultWarnings.filter((w) => w.level === "RED").length +
      markets.reduce(
        (acc, m) => acc + m.warnings.filter((w) => w.startsWith("RED:")).length,
        0
      );
    score -= Math.min(15, redWarnings * 8 + (totalWarnings - redWarnings) * 3);
    if (redWarnings > 0) {
      trapFlags.push(`PROTOCOL_RED_WARNINGS (${redWarnings})`);
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade = gradeFromScore(score);
  const isTrap =
    score < 55 ||
    exitLiquidityRatio < 0.15 ||
    maxMarketUtilization >= 0.95 ||
    fee >= 0.25 ||
    netApy > 1.0;

  return {
    protocol: "morpho",
    chain: (raw?.chain?.network || "ethereum").toLowerCase(),
    chainId: raw?.chain?.id || 1,
    address: raw?.address || "",
    name: raw?.name || raw?.symbol || "Unknown Vault",
    symbol: raw?.symbol || "",
    asset: raw?.asset?.symbol || "?",
    totalAssetsUsd: round2(totalAssetsUsd),
    realExitLiquidityUsd: round2(realExitLiquidityUsd),
    exitLiquidityPct: round2(exitLiquidityRatio * 100),
    maxMarketUtilizationPct: round2(maxMarketUtilization * 100),
    netApyPct: round2(netApy * 100),
    curatorFeePct: round2(fee * 100),
    exoticCollateralPct: round2(exoticCollateralExposure * 100),
    highLltvExposurePct: round2(highLltvExposure * 100),
    timelockHours: round2(timelockSec / 3600),
    curator: state.curator || null,
    owner: state.owner || null,
    guardian: state.guardian || null,
    safetyScore: score,
    grade,
    isTrap,
    trapFlags,
    vaultWarnings: vaultWarnings.map((w) => `${w.level}:${w.type}`),
    marketCount: markets.length,
    markets,
  };
}

/**
 * Deterministic Bad-Debt & Depeg Stress Simulation (5%, 10%, 20% shock on top active collateral).
 */
export function simulateBadDebtStress(scoredVault) {
  const activeMarkets = (scoredVault.markets || []).filter(
    (m) => !m.isIdle && m.supplyAssetsUsd > 0
  );
  const totalTvl = Math.max(scoredVault.totalAssetsUsd || 0, 1);

  if (activeMarkets.length === 0) {
    return {
      targetCollateral: "NONE (100% Idle)",
      targetExposureUsd: 0,
      targetExposurePct: 0,
      scenarios: [5, 10, 20].map((shockPct) => ({
        depegPct: shockPct,
        atRiskMarkets: 0,
        estimatedFrozenUsd: 0,
        exitFreezePct: 0,
        estimatedBadDebtUsd: 0,
        lpHaircutPct: 0,
        verdict: "SAFE",
      })),
    };
  }

  // Pick riskiest significant collateral (prefer exotic with highest exposure, else largest active market)
  const exoticSorted = activeMarkets
    .filter((m) => m.exoticCollateral)
    .sort((a, b) => b.supplyAssetsUsd - a.supplyAssetsUsd);
  const primary = exoticSorted[0] || activeMarkets[0];
  const targetCollateral = primary.collateralSymbol;

  const exposedMarkets = activeMarkets.filter(
    (m) => m.collateralSymbol === targetCollateral
  );
  const targetExposureUsd = exposedMarkets.reduce(
    (s, m) => s + m.supplyAssetsUsd,
    0
  );

  const scenarios = [5, 10, 20].map((shockPct) => {
    const shock = shockPct / 100;
    let frozenUsd = 0;
    let badDebtUsd = 0;

    for (const m of exposedMarkets) {
      const lltv = (m.lltvPct || 86) / 100;
      const util = (m.utilizationPct || 0) / 100;
      // Headroom before insolvency = (1 - lltv). If collateral drops > (1 - lltv), bad debt accrues.
      const buffer = Math.max(0.01, 1 - lltv);
      // Even below insolvency, high utilization (>85%) + depeg freezes withdrawals on allocated capital
      const freezeFactor =
        shock >= buffer
          ? 1.0
          : Math.min(1.0, (shock / buffer) * Math.max(util, 0.5));
      frozenUsd += m.supplyAssetsUsd * freezeFactor;

      if (shock > buffer) {
        const deficitRatio = Math.min(1, (shock - buffer) / (1 - shock + 0.001));
        badDebtUsd += m.supplyAssetsUsd * Math.max(util, 0.25) * deficitRatio;
      }
    }

    // Add already-illiquid capital in other markets
    const baselineLockedUsd = Math.max(
      0,
      totalTvl - (scoredVault.realExitLiquidityUsd || 0)
    );
    const totalFrozenUsd = Math.min(totalTvl, Math.max(frozenUsd, baselineLockedUsd));
    const exitFreezePct = round2((totalFrozenUsd / totalTvl) * 100);
    const lpHaircutPct = round2((badDebtUsd / totalTvl) * 100);

    let verdict = "RESILIENT";
    if (lpHaircutPct >= 5 || exitFreezePct >= 75) verdict = "SEVERE_TRAP";
    else if (lpHaircutPct >= 1 || exitFreezePct >= 40) verdict = "ELEVATED_RISK";
    else if (exitFreezePct >= 20) verdict = "WATCH";

    return {
      depegPct: shockPct,
      atRiskMarkets: exposedMarkets.length,
      estimatedFrozenUsd: round2(totalFrozenUsd),
      exitFreezePct,
      estimatedBadDebtUsd: round2(badDebtUsd),
      lpHaircutPct,
      verdict,
    };
  });

  return {
    targetCollateral,
    targetExposureUsd: round2(targetExposureUsd),
    targetExposurePct: round2((targetExposureUsd / totalTvl) * 100),
    scenarios,
  };
}

/**
 * Score a live Solana Kamino Vault from kvaults API + optional /metrics payload.
 */
export function scoreKaminoVault(raw, metrics = null) {
  const s = raw?.state || {};
  let name = "Kamino Vault";
  if (Array.isArray(s.name)) {
    name = Buffer.from(s.name).toString("utf8").replace(/\0/g, "").trim() || name;
  } else if (typeof s.name === "string" && s.name.trim()) {
    name = s.name.trim();
  }

  const decimals = Number(s.tokenMintDecimals ?? 6);
  const scale = Math.pow(10, decimals);
  const rawAumTokens = Number(s.prevAum || 0) / scale;
  const rawAvailTokens = Number(s.tokenAvailable || 0) / scale;

  const isStable =
    s.tokenMint === "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" ||
    s.tokenMint === "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" ||
    /USD|PYUSD|USDS|USDG/i.test(name);

  let totalAssetsUsd = isStable ? rawAumTokens : 0;
  let idleLiquidityUsd = isStable ? rawAvailTokens : 0;
  let apyPct = 0;

  if (metrics) {
    const availUsd = Number(metrics.tokensAvailableUsd || 0);
    const invUsd = Number(metrics.tokensInvestedUsd || 0);
    if (availUsd + invUsd > 0) {
      totalAssetsUsd = availUsd + invUsd;
      idleLiquidityUsd = availUsd;
    }
    apyPct = Number(metrics.apy || metrics.apy7d || 0) * 100;
  }

  const activeAllocations = (s.vaultAllocationStrategy || []).filter(
    (a) =>
      a?.reserve &&
      a.reserve !== "11111111111111111111111111111111" &&
      Number(a.ctokenAllocation || 0) > 0
  );

  const perfFeePct = Number(s.performanceFeeBps || 0) / 100;
  const mgmtFeePct = Number(s.managementFeeBps || 0) / 100;
  const totalFeePct = perfFeePct + mgmtFeePct;
  const idleLiquidityPct =
    totalAssetsUsd > 0 ? Math.min(100, (idleLiquidityUsd / totalAssetsUsd) * 100) : 0;
  const investedPct = Math.max(0, 100 - idleLiquidityPct);

  let score = 88; // Baseline for Solana Kamino vault (reserve-level liquidity requires per-reserve fetch)
  const trapFlags = [];

  if (idleLiquidityPct < 0.1 && totalAssetsUsd > 1_000_000) {
    score -= 22;
    trapFlags.push(
      `ZERO_IDLE_BUFFER (${idleLiquidityPct.toFixed(3)}% idle; 100% deployed into reserves)`
    );
  } else if (idleLiquidityPct < 2 && totalAssetsUsd > 1_000_000) {
    score -= 12;
    trapFlags.push(`THIN_IDLE_BUFFER (${idleLiquidityPct.toFixed(2)}% instant idle)`);
  }

  if (activeAllocations.length === 1 && totalAssetsUsd > 5_000_000) {
    score -= 14;
    trapFlags.push("SINGLE_RESERVE_CONCENTRATION (100% in 1 reserve)");
  }

  if (isExoticCollateral(name.split(/\s+/)[0]) && /RWA|WYLDS|PYUSD|USDG|PLUME/i.test(name)) {
    score -= 12;
    trapFlags.push("EXOTIC_OR_RWA_STRATEGY");
  }

  if (totalFeePct >= 15) {
    score -= 10;
    trapFlags.push(`HIGH_CURATOR_FEE (${totalFeePct.toFixed(1)}%)`);
  }

  if (
    s.pendingAdmin &&
    s.pendingAdmin !== "11111111111111111111111111111111"
  ) {
    score -= 10;
    trapFlags.push(`PENDING_ADMIN_HANDOFF (${s.pendingAdmin})`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade = gradeFromScore(score);
  const isTrap = score < 55 || (idleLiquidityPct < 0.1 && activeAllocations.length <= 2 && totalAssetsUsd > 5_000_000);

  return {
    protocol: "kamino",
    chain: "solana",
    chainId: "solana",
    address: raw?.address || "",
    name,
    symbol: isStable ? "USD-STABLE" : "SPL",
    asset: isStable ? "USDC/USD" : s.tokenMint?.slice(0, 8) || "SPL",
    tokenMint: s.tokenMint || null,
    totalAssetsUsd: round2(totalAssetsUsd),
    realExitLiquidityUsd: round2(idleLiquidityUsd),
    exitLiquidityPct: round2(idleLiquidityPct),
    maxMarketUtilizationPct: round2(investedPct),
    netApyPct: round2(apyPct),
    curatorFeePct: round2(totalFeePct),
    exoticCollateralPct: /RWA|WYLDS|PYUSD|USDG|PLUME/i.test(name) ? 100 : 0,
    highLltvExposurePct: 0,
    timelockHours: null,
    curator: s.vaultAdminAuthority || null,
    owner: s.allocationAdmin || s.vaultAdminAuthority || null,
    guardian: null,
    safetyScore: score,
    grade,
    isTrap,
    trapFlags,
    vaultWarnings: [],
    marketCount: activeAllocations.length,
    reserves: activeAllocations.map((a) => ({
      reserve: a.reserve,
      targetWeight: a.targetAllocationWeight,
      ctokenAllocation: a.ctokenAllocation,
    })),
    liquidityNote:
      "Kamino exitLiquidityPct reflects instant idle vault buffer (`tokenAvailable`); additional liquidity depends on underlying Kamino Lending reserve utilization.",
  };
}

function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}
