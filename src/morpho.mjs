/**
 * Live Morpho Blue GraphQL Client (Ethereum + Base)
 * 100% read-only; verified against live https://api.morpho.org/graphql schema (Dec 2026).
 */

import { CHAIN_IDS, ENDPOINTS } from "./config.mjs";
import { scoreMorphoVault, simulateBadDebtStress } from "./scoring.mjs";
import { auditEvmGovernance } from "./onchain.mjs";

async function morphoQuery(query, variables = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(ENDPOINTS.morphoGraphql, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "VaultSentinelMCP/1.0",
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Morpho GraphQL HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.errors && json.errors.length > 0 && !json.data) {
      throw new Error(`Morpho GraphQL error: ${json.errors[0].message}`);
    }
    return json.data;
  } finally {
    clearTimeout(timer);
  }
}

const VAULT_FIELDS = `
  address
  symbol
  name
  chain { id network }
  asset { symbol address decimals }
  state {
    totalAssetsUsd
    netApy
    apy
    fee
    curator
    owner
    guardian
    timelock
    allocation {
      supplyAssetsUsd
      supplyCapUsd
      market {
        marketId
        lltv
        loanAsset { symbol }
        collateralAsset { symbol }
        oracle { address type }
        state {
          utilization
          liquidityAssetsUsd
          supplyAssetsUsd
          borrowAssetsUsd
        }
        warnings { type level }
      }
    }
  }
  warnings { type level }
`;

export async function fetchMorphoVaults({ chain = "all", first = 60 } = {}) {
  let chainIds = [1, 8453];
  const norm = String(chain || "all").toLowerCase();
  if (norm === "ethereum" || norm === "eth" || norm === "mainnet") {
    chainIds = [1];
  } else if (norm === "base") {
    chainIds = [8453];
  }

  const query = `
    query VaultRadar($first: Int!, $chainIds: [Int!]) {
      vaults(
        first: $first,
        orderBy: TotalAssetsUsd,
        orderDirection: Desc,
        where: { chainId_in: $chainIds }
      ) {
        items {
          ${VAULT_FIELDS}
        }
      }
    }
  `;

  const data = await morphoQuery(query, {
    first: Math.min(Math.max(Number(first) || 60, 5), 100),
    chainIds,
  });

  const items = data?.vaults?.items || [];
  return items
    .filter((v) => (v?.state?.totalAssetsUsd || 0) >= 50_000)
    .map(scoreMorphoVault);
}

export async function auditMorphoVault({ chain, address }) {
  const normChain = String(chain || "ethereum").toLowerCase();
  const chainId = CHAIN_IDS[normChain];
  if (!chainId) {
    throw new Error(
      `Unsupported Morpho chain "${chain}". Expected "ethereum" or "base".`
    );
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(address || "")) {
    throw new Error(`Invalid EVM vault address: "${address}"`);
  }

  const query = `
    query SingleVault($addr: String!, $chainId: Int!) {
      vaultByAddress(address: $addr, chainId: $chainId) {
        ${VAULT_FIELDS}
      }
    }
  `;

  const data = await morphoQuery(query, { addr: address, chainId });
  const raw = data?.vaultByAddress;
  if (!raw) {
    throw new Error(
      `Morpho vault ${address} not found on ${normChain} (chainId ${chainId}).`
    );
  }

  const scored = scoreMorphoVault(raw);
  const stressSimulation = simulateBadDebtStress(scored);
  const onchainGovernance = await auditEvmGovernance({
    chain: scored.chain,
    vaultAddress: scored.address,
    curator: scored.curator,
    owner: scored.owner,
    guardian: scored.guardian,
  });

  // Merge any critical on-chain governance findings into trap flags
  const combinedFlags = [
    ...scored.trapFlags,
    ...onchainGovernance.governanceFlags,
  ];
  let adjustedScore = scored.safetyScore;
  if (onchainGovernance.roles.owner?.kind === "EOA_SINGLE_KEY") {
    adjustedScore = Math.max(0, adjustedScore - 10);
  }
  if (onchainGovernance.roles.curator?.kind === "EOA_SINGLE_KEY") {
    adjustedScore = Math.max(0, adjustedScore - 6);
  }

  return {
    ...scored,
    safetyScore: adjustedScore,
    trapFlags: combinedFlags,
    stressSimulation,
    onchainGovernance,
  };
}

export async function scanMorphoWallet(address) {
  if (!/^0x[a-fA-F0-9]{40}$/.test(address || "")) {
    throw new Error(`Invalid EVM wallet address: "${address}"`);
  }

  const query = `
    query WalletPositions($addr: String!, $chainId: Int!) {
      userByAddress(address: $addr, chainId: $chainId) {
        address
        vaultPositions {
          state {
            assetsUsd
            shares
            assets
          }
          vault {
            ${VAULT_FIELDS}
          }
        }
      }
    }
  `;

  const [ethRes, baseRes] = await Promise.allSettled([
    morphoQuery(query, { addr: address, chainId: 1 }),
    morphoQuery(query, { addr: address, chainId: 8453 }),
  ]);

  const rawPositions = [];
  for (const res of [ethRes, baseRes]) {
    if (res.status === "fulfilled") {
      const list = res.value?.userByAddress?.vaultPositions || [];
      rawPositions.push(...list);
    }
  }

  const positions = [];
  for (const pos of rawPositions) {
    const depositedUsd = Number(pos?.state?.assetsUsd || 0);
    if (depositedUsd < 1) continue;
    const scored = scoreMorphoVault(pos.vault);
    const instantExitUsd = Math.min(
      depositedUsd,
      scored.realExitLiquidityUsd
    );
    const trappedUsd = Math.max(0, depositedUsd - instantExitUsd);

    positions.push({
      chain: scored.chain,
      protocol: "morpho",
      vaultName: scored.name,
      vaultAddress: scored.address,
      asset: scored.asset,
      depositedUsd: Math.round(depositedUsd * 100) / 100,
      vaultTotalAssetsUsd: scored.totalAssetsUsd,
      vaultRealExitLiquidityUsd: scored.realExitLiquidityUsd,
      vaultExitLiquidityPct: scored.exitLiquidityPct,
      maxMarketUtilizationPct: scored.maxMarketUtilizationPct,
      curatorFeePct: scored.curatorFeePct,
      netApyPct: scored.netApyPct,
      estimatedInstantExitUsd: Math.round(instantExitUsd * 100) / 100,
      estimatedAtRiskOrTrappedUsd: Math.round(trappedUsd * 100) / 100,
      safetyScore: scored.safetyScore,
      grade: scored.grade,
      isTrap: scored.isTrap,
      trapFlags: scored.trapFlags,
    });
  }

  positions.sort((a, b) => b.depositedUsd - a.depositedUsd);

  const totalDepositedUsd = positions.reduce((s, p) => s + p.depositedUsd, 0);
  const trappedPositions = positions.filter((p) => p.isTrap || p.safetyScore < 55);
  const totalInTrapVaultsUsd = trappedPositions.reduce(
    (s, p) => s + p.depositedUsd,
    0
  );
  const totalIlliquidExposureUsd = positions.reduce(
    (s, p) => s + p.estimatedAtRiskOrTrappedUsd,
    0
  );
  const worstScore =
    positions.length > 0
      ? Math.min(...positions.map((p) => p.safetyScore))
      : 100;
  const worstGrade =
    positions.length > 0
      ? positions.reduce((w, p) => (p.safetyScore < w.safetyScore ? p : w)).grade
      : "N/A";

  return {
    readOnly: true,
    wallet: address,
    chainsScanned: ["ethereum", "base"],
    positionCount: positions.length,
    totalDepositedUsd: Math.round(totalDepositedUsd * 100) / 100,
    trapVaultCount: trappedPositions.length,
    totalInTrapVaultsUsd: Math.round(totalInTrapVaultsUsd * 100) / 100,
    totalIlliquidExposureUsd: Math.round(totalIlliquidExposureUsd * 100) / 100,
    worstSafetyScore: worstScore,
    worstGrade,
    positions,
  };
}
