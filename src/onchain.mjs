/**
 * Live On-Chain EIP-1967 Proxy, Curator EOA vs Contract, and Sourcify v2 Verification
 * Uses verified PublicNode RPCs (ZERO private keys, 100% read-only).
 */

import { ENDPOINTS, PROXY_SLOTS } from "./config.mjs";

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

async function rpcCall(rpcUrl, method, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || "RPC error");
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

function extractSlotAddress(hex32) {
  if (!hex32 || typeof hex32 !== "string" || !hex32.startsWith("0x")) return null;
  const clean = hex32.slice(2).padStart(64, "0");
  const addr = "0x" + clean.slice(24, 64).toLowerCase();
  return addr === ZERO_ADDR ? null : addr;
}

async function classifyAddress(rpcUrl, address) {
  if (!address || address.toLowerCase() === ZERO_ADDR) {
    return { address: address || null, kind: "NONE" };
  }
  try {
    const code = await rpcCall(rpcUrl, "eth_getCode", [address, "latest"]);
    if (!code || code === "0x" || code === "0x0") {
      return {
        address,
        kind: "EOA_SINGLE_KEY",
        risk: "HIGH — Single externally-owned private key (not a multisig or timelock contract)",
      };
    }
    const byteLen = (code.length - 2) / 2;
    return {
      address,
      kind: "SMART_CONTRACT",
      bytecodeBytes: byteLen,
      risk: "Contract (multisig, Safe, timelock, or governance module)",
    };
  } catch (err) {
    return { address, kind: "RPC_UNKNOWN", error: err.message };
  }
}

async function checkSourcify(chainId, address) {
  if (!address || address.toLowerCase() === ZERO_ADDR) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const url = `${ENDPOINTS.sourcifyV2}/${chainId}/${address}`;
    const res = await fetch(url, {
      headers: { "user-agent": "VaultSentinelMCP/1.0" },
      signal: controller.signal,
    });
    if (res.status === 404) {
      return { verified: false, match: "UNVERIFIED_ON_SOURCIFY" };
    }
    if (!res.ok) {
      return { verified: null, status: res.status };
    }
    const data = await res.json();
    return {
      verified: true,
      match: data.match || "verified",
      contractName: data.compilation?.name || data.name || null,
      proxyResolution: data.proxyResolution || null,
    };
  } catch (err) {
    return { verified: null, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Performs live EIP-1967 proxy slot inspection + curator/owner/guardian EOA check + Sourcify verification.
 */
export async function auditEvmGovernance({
  chain,
  vaultAddress,
  curator,
  owner,
  guardian,
}) {
  const normChain = (chain || "ethereum").toLowerCase();
  const rpcUrl =
    normChain === "base" ? ENDPOINTS.rpc.base : ENDPOINTS.rpc.ethereum;
  const chainId = normChain === "base" ? 8453 : 1;

  const [
    eip1967ImplRaw,
    eip1967AdminRaw,
    eip1967BeaconRaw,
    zepImplRaw,
    vaultCode,
    curatorInfo,
    ownerInfo,
    guardianInfo,
    sourcify,
  ] = await Promise.all([
    rpcCall(rpcUrl, "eth_getStorageAt", [
      vaultAddress,
      PROXY_SLOTS.eip1967Implementation,
      "latest",
    ]).catch(() => null),
    rpcCall(rpcUrl, "eth_getStorageAt", [
      vaultAddress,
      PROXY_SLOTS.eip1967Admin,
      "latest",
    ]).catch(() => null),
    rpcCall(rpcUrl, "eth_getStorageAt", [
      vaultAddress,
      PROXY_SLOTS.eip1967Beacon,
      "latest",
    ]).catch(() => null),
    rpcCall(rpcUrl, "eth_getStorageAt", [
      vaultAddress,
      PROXY_SLOTS.zeppelinImplementation,
      "latest",
    ]).catch(() => null),
    rpcCall(rpcUrl, "eth_getCode", [vaultAddress, "latest"]).catch(() => null),
    classifyAddress(rpcUrl, curator),
    classifyAddress(rpcUrl, owner),
    classifyAddress(rpcUrl, guardian),
    checkSourcify(chainId, vaultAddress),
  ]);

  const implAddress =
    extractSlotAddress(eip1967ImplRaw) || extractSlotAddress(zepImplRaw);
  const proxyAdmin = extractSlotAddress(eip1967AdminRaw);
  const beaconAddress = extractSlotAddress(eip1967BeaconRaw);
  const isUpgradeableProxy = Boolean(implAddress || beaconAddress);

  const governanceFlags = [];
  if (isUpgradeableProxy) {
    governanceFlags.push(
      `UPGRADEABLE_PROXY (impl=${implAddress || beaconAddress})`
    );
  }
  if (ownerInfo.kind === "EOA_SINGLE_KEY") {
    governanceFlags.push(`EOA_OWNER (${ownerInfo.address})`);
  }
  if (curatorInfo.kind === "EOA_SINGLE_KEY") {
    governanceFlags.push(`EOA_CURATOR (${curatorInfo.address})`);
  }
  if (sourcify && sourcify.verified === false) {
    governanceFlags.push("CONTRACT_UNVERIFIED_ON_SOURCIFY");
  }

  return {
    rpcUsed: rpcUrl,
    chainId,
    vaultIsContract: Boolean(vaultCode && vaultCode !== "0x"),
    proxy: {
      isUpgradeableProxy,
      implementationAddress: implAddress,
      proxyAdminAddress: proxyAdmin,
      beaconAddress,
    },
    roles: {
      curator: curatorInfo,
      owner: ownerInfo,
      guardian: guardianInfo,
    },
    sourcify,
    governanceFlags,
  };
}
