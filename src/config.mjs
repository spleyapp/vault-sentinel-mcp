/**
 * VaultSentinel MCP — Verified Live Production Constants (Dec 2026)
 * 100% read-only; zero private keys stored or requested anywhere.
 */

export const VERSION = "1.0.0";

// Live hosted site URL (replaced cleanly on Netlify deploy or overridden via env)
export const HOSTED_SITE_URL =
  (process.env.VAULT_SENTINEL_API_URL || "").replace(/\/+$/, "") ||
  "https://vaultsentinel.netlify.app";

export const HAS_HOSTED_API =
  Boolean(process.env.VAULT_SENTINEL_API_URL) &&
  /^https?:\/\//i.test(process.env.VAULT_SENTINEL_API_URL);

// Verified Public Receiving Wallets (Non-Custodial, Read-Only Constants)
export const WALLETS = {
  evm: "0xa32816145ddB4c141E635022fE50917f3ec4b978",
  solana: "7dhXhA8b3CPP8oZDK8kF74jPWmHnwK8ykDUNyFZecce4",
};

// Verified Live Public Data Endpoints
export const ENDPOINTS = {
  morphoGraphql: "https://api.morpho.org/graphql",
  kaminoVaults: "https://api.kamino.finance/kvaults/vaults",
  sourcifyV2: "https://sourcify.dev/server/v2/contract",
  rpc: {
    ethereum: "https://ethereum-rpc.publicnode.com",
    base: "https://base-rpc.publicnode.com",
    polygon: "https://polygon-bor-rpc.publicnode.com",
    solana: "https://api.mainnet-beta.solana.com",
  },
};

export const CHAIN_IDS = {
  ethereum: 1,
  eth: 1,
  mainnet: 1,
  base: 8453,
};

// EIP-1967 & Legacy Proxy Storage Slots
export const PROXY_SLOTS = {
  // bytes32(uint256(keccak256('eip1967.proxy.implementation')) - 1)
  eip1967Implementation:
    "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
  // bytes32(uint256(keccak256('eip1967.proxy.admin')) - 1)
  eip1967Admin:
    "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103",
  // bytes32(uint256(keccak256('eip1967.proxy.beacon')) - 1)
  eip1967Beacon:
    "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50",
  // keccak256("org.zeppelinos.proxy.implementation")
  zeppelinImplementation:
    "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3",
};

// Verified Mainnet x402 & Non-Custodial Subscription Specs
export const X402_CONFIG = {
  protocol: "x402",
  versionsSupported: [1, 2],
  facilitator: {
    primary: "https://facilitator.payai.network",
    fallback: "https://x402.dexter.cash",
    authRequired: false,
    note: "Zero-KYC mainnet facilitators verified live (do NOT use x402.org/facilitator which is testnet-only).",
  },
  network: "eip155:8453",
  networkName: "Base Mainnet",
  asset: {
    symbol: "USDC",
    address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    decimals: 6,
  },
  payTo: WALLETS.evm,
  endpoints: [
    {
      path: "/api/x402/vault-score",
      method: "GET",
      queryParams: { chain: "ethereum|base|solana", address: "vault address" },
      priceUsd: "$0.02",
      amountAtomic: "20000",
      description:
        "Deterministic curated DeFi vault real exit-liquidity score, bad-debt stress simulation, and EIP-1967 curator proxy governance audit.",
    },
    {
      path: "/api/x402/wallet-xray",
      method: "GET",
      queryParams: { address: "0x wallet address (100% read-only)" },
      priceUsd: "$0.05",
      amountAtomic: "50000",
      description:
        "Full read-only multi-chain wallet vault exposure stress dossier with per-position exit-freeze metrics and trap flags.",
    },
  ],
  subscriptions: {
    paymentChains: [
      {
        chain: "Base Mainnet",
        asset: "USDC",
        contract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        recipient: WALLETS.evm,
        recommended: true,
      },
      {
        chain: "Polygon Mainnet",
        asset: "USDC",
        contract: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
        recipient: WALLETS.evm,
      },
      {
        chain: "Solana Mainnet",
        asset: "SOL / USDC",
        contract: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        recipient: WALLETS.solana,
      },
    ],
    tiers: [
      {
        id: "stress-dossier",
        name: "One-Time Full Wallet & Multi-Vault Stress Dossier",
        priceUsd: 29,
        billing: "one-time",
        includes:
          "Complete per-vault depeg stress breakdown, JSON/Markdown audit export, EIP-1967 proxy & curator key checks.",
      },
      {
        id: "lp-guardian",
        name: "LP Guardian Pro",
        priceUsd: 49,
        billing: "monthly ($125/quarter)",
        includes:
          "Unlimited vault & wallet X-Rays, real-time utilization >88% & exit-liquidity drop webhook/Telegram alerts, API key.",
      },
      {
        id: "fund-shield",
        name: "Fund / Treasury Shield",
        priceUsd: 199,
        billing: "monthly ($499/quarter)",
        includes:
          "Multi-wallet DAO/fund monitoring, automated emergency-exit webhook triggers, 50k API calls/mo, priority institutional support.",
      },
    ],
  },
};

export const BLUECHIP_COLLATERALS = new Set([
  "WETH",
  "ETH",
  "WBTC",
  "CBBTC",
  "WSTETH",
  "STETH",
  "RETH",
  "CBETH",
  "USDC",
  "USDT",
  "DAI",
  "USDS",
  "SOL",
  "WSOL",
  "JITOSOL",
  "MSOL",
  "BNSOL",
]);

export const EXOTIC_PATTERNS = [
  /YUSD/i,
  /XUSD/i,
  /SDEUSD/i,
  /DEUSD/i,
  /USR/i,
  /PT-/i,
  /YT-/i,
  /SUSDE/i,
  /USDE/i,
  /SYRUP/i,
  /USD0/i,
  /USDG/i,
  /RLP/i,
  /LVLUSD/i,
  /PYUSD/i,
  /RWA/i,
  /WYLDS/i,
];
