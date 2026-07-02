// TALONS HOODSCAN - Robinhood Chain wallet scanner
// Fully public APIs: Blockscout v2 (mainnet + testnet explorers)

export const dynamic = "force-dynamic";

const NETWORKS = {
  mainnet: {
    label: "Robinhood Chain",
    base: "https://robinhoodchain.blockscout.com",
    explorer: "https://robinhoodchain.blockscout.com",
  },
  testnet: {
    label: "Robinhood Chain Testnet",
    base: "https://explorer.testnet.chain.robinhood.com",
    explorer: "https://explorer.testnet.chain.robinhood.com",
  },
};

const MAX_TX_PAGES = 8; // 8 x 50 = up to 400 txs analyzed for activity
const LP_HINTS = ["LP", "UNI-V2", "SLP", "CAKE-LP", "-LP", "PAIR", "V2", "UNISWAP", "LIQUIDITY"];
const LIQ_METHODS = [
  "addliquidity",
  "addliquidityeth",
  "increaseliquidity",
  "mint", // position manager mint
  "removeliquidity",
  "removeliquidityeth",
  "decreaseliquidity",
];

async function bs(base, path) {
  const res = await fetch(`${base}/api/v2${path}`, {
    headers: { accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Blockscout ${res.status} on ${path}`);
  return res.json();
}

function toQuery(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== null && v !== undefined) q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

async function fetchAllTxs(base, address) {
  const txs = [];
  let params = null;
  let truncated = false;
  for (let page = 0; page < MAX_TX_PAGES; page++) {
    const data = await bs(base, `/addresses/${address}/transactions${toQuery(params)}`);
    if (Array.isArray(data.items)) txs.push(...data.items);
    if (data.next_page_params) {
      params = data.next_page_params;
      if (page === MAX_TX_PAGES - 1) truncated = true;
    } else {
      break;
    }
  }
  return { txs, truncated };
}

function isoDay(ts) {
  return ts.slice(0, 10);
}
function isoWeek(ts) {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}
function isoMonth(ts) {
  return ts.slice(0, 7);
}

function clamp(v, max) {
  return Math.max(0, Math.min(max, v));
}

export async function POST(req) {
  try {
    const body = await req.json();
    const address = String(body.address || "").trim();
    const network = body.network === "testnet" ? "testnet" : "mainnet";

    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return Response.json({ error: "Invalid address. Enter a 42-character EVM address starting with 0x." }, { status: 400 });
    }

    const net = NETWORKS[network];
    const base = net.base;

    // Parallel: address info, counters, token balances
    const [infoR, countersR, tokensR] = await Promise.allSettled([
      bs(base, `/addresses/${address}`),
      bs(base, `/addresses/${address}/counters`),
      bs(base, `/addresses/${address}/token-balances`),
    ]);

    if (infoR.status === "rejected") {
      return Response.json(
        { error: "Address not found on the explorer or the API did not respond. Check the address and network." },
        { status: 502 }
      );
    }

    const info = infoR.value;
    const counters = countersR.status === "fulfilled" ? countersR.value : {};
    const tokenBalances = tokensR.status === "fulfilled" && Array.isArray(tokensR.value) ? tokensR.value : [];

    // Transactions (paginated)
    let txs = [];
    let txTruncated = false;
    try {
      const r = await fetchAllTxs(base, address);
      txs = r.txs;
      txTruncated = r.truncated;
    } catch (e) {
      // continue with what we have
    }

    // ---- Activity metrics ----
    const days = new Set();
    const weeks = new Set();
    const months = new Set();
    const counterparties = new Set();
    let firstTs = null;
    let lastTs = null;
    let contractsDeployed = 0;
    let liqAdds = 0;
    let liqRemoves = 0;
    let outgoing = 0;
    let incoming = 0;
    let failed = 0;
    let feeWei = 0;

    const me = address.toLowerCase();
    for (const tx of txs) {
      const ts = tx.timestamp;
      if (ts) {
        days.add(isoDay(ts));
        weeks.add(isoWeek(ts));
        months.add(isoMonth(ts));
        if (!firstTs || ts < firstTs) firstTs = ts;
        if (!lastTs || ts > lastTs) lastTs = ts;
      }
      const from = tx.from?.hash?.toLowerCase();
      const toHash = tx.to?.hash?.toLowerCase();
      const isOut = from === me;
      if (isOut) outgoing++; else incoming++;
      if (tx.status && tx.status !== "ok") failed++;

      // gas fee paid (only sender pays)
      if (isOut && tx.fee?.value) feeWei += Number(tx.fee.value);

      // contract deployment: created_contract present or no "to"
      if (isOut && (tx.created_contract?.hash || (!tx.to && tx.raw_input && tx.raw_input !== "0x"))) {
        contractsDeployed++;
      }

      const method = (tx.method || "").toLowerCase();
      if (method) {
        if (LIQ_METHODS.slice(0, 4).includes(method)) liqAdds++;
        else if (LIQ_METHODS.slice(4).includes(method)) liqRemoves++;
      }

      const other = isOut ? toHash : from;
      if (other && other !== me) counterparties.add(other);
    }

    const now = Date.now();
    const walletAgeDays = firstTs ? Math.max(1, Math.floor((now - new Date(firstTs).getTime()) / 86400000) + 1) : 0;
    const daysSinceLast = lastTs ? Math.floor((now - new Date(lastTs).getTime()) / 86400000) : null;

    // ---- Balances ----
    const decimalsEth = 1e18;
    const ethBalance = info.coin_balance ? Number(info.coin_balance) / decimalsEth : 0;
    const ethRate = info.exchange_rate ? Number(info.exchange_rate) : null;
    const ethUsd = ethRate ? ethBalance * ethRate : null;

    const erc20 = [];
    const nfts = [];
    const lpTokens = [];
    for (const tb of tokenBalances) {
      const t = tb.token || {};
      const type = t.type || "";
      if (type === "ERC-20") {
        const dec = Number(t.decimals || 18);
        const bal = Number(tb.value || 0) / Math.pow(10, dec);
        const rate = t.exchange_rate ? Number(t.exchange_rate) : null;
        const row = {
          name: t.name || "Unknown",
          symbol: t.symbol || "?",
          address: t.address_hash || t.address || "",
          balance: bal,
          usd: rate ? bal * rate : null,
        };
        erc20.push(row);
        const hint = `${t.name || ""} ${t.symbol || ""}`.toUpperCase();
        if (LP_HINTS.some((h) => hint.includes(h)) && (hint.includes("LP") || hint.includes("PAIR") || hint.includes("LIQUIDITY"))) {
          lpTokens.push(row);
        }
      } else if (type === "ERC-721" || type === "ERC-1155") {
        nfts.push({
          name: t.name || "Unknown NFT",
          symbol: t.symbol || "?",
          type,
          address: t.address_hash || t.address || "",
          count: Number(tb.value || 0),
        });
      }
    }
    erc20.sort((a, b) => (b.usd || 0) - (a.usd || 0) || b.balance - a.balance);
    const nftCount = nfts.reduce((s, n) => s + (n.count || 0), 0);

    const txCount = Number(counters.transactions_count || txs.length || 0);
    const transfersCount = Number(counters.token_transfers_count || 0);
    const gasSpentEth = feeWei / 1e18; // total fees paid in ETH (analyzed txs)

    // Total portfolio value in USD: native ETH + all priced ERC-20s
    const tokenUsd = erc20.reduce((s, t) => s + (t.usd || 0), 0);
    const portfolioUsd = (ethUsd || 0) + tokenUsd;
    // Fallback if no price data at all: value ETH-only at a rough log scale
    const hasPrices = ethUsd !== null || erc20.some((t) => t.usd !== null);

    // ---- Scoring (0-100), strict mode ----
    // Portfolio value: log scale, full 15 pts at ~$10,000 ($100 -> 7.5, $1k -> 11.25, $10k -> 15)
    const valueScore = hasPrices
      ? clamp(Math.log10(portfolioUsd + 1) * 3.75, 15)
      : clamp(Math.log10(ethBalance * 1000 + 1) * 3.75, 15);

    const breakdown = [
      { key: "age", label: "Wallet Age", value: clamp((walletAgeDays / 365) * 13, 13), max: 13, detail: `${walletAgeDays} days` },
      { key: "activeDays", label: "Active Days", value: clamp(days.size * 0.4, 13), max: 13, detail: `${days.size} days` },
      { key: "activeWeeks", label: "Active Weeks", value: clamp(weeks.size * 0.5, 9), max: 9, detail: `${weeks.size} weeks` },
      { key: "activeMonths", label: "Active Months", value: clamp(months.size * (5 / 6), 5), max: 5, detail: `${months.size} months` },
      { key: "tx", label: "Tx Volume", value: clamp(Math.log10(txCount + 1) * 4, 13), max: 13, detail: `${txCount} txs` },
      { key: "contracts", label: "Contracts Deployed", value: clamp(contractsDeployed * 1, 8), max: 8, detail: `${contractsDeployed} contracts` },
      { key: "nft", label: "NFT Portfolio", value: clamp(nftCount * 0.4, 10), max: 10, detail: `${nftCount} NFTs` },
      { key: "value", label: "Portfolio Value", value: valueScore, max: 15, detail: hasPrices ? `$${portfolioUsd.toFixed(2)}` : `${ethBalance.toFixed(4)} ETH (no price data)` },
      { key: "tokens", label: "Token Diversity", value: clamp(erc20.length * 0.5, 5), max: 5, detail: `${erc20.length} tokens` },
      { key: "liquidity", label: "Liquidity", value: clamp(liqAdds * 1 + lpTokens.length * 1.5, 9), max: 9, detail: `${liqAdds} adds / ${lpTokens.length} LP tokens` },
    ].map((b) => ({ ...b, value: Math.round(b.value * 10) / 10 }));

    const score = Math.round(breakdown.reduce((s, b) => s + b.value, 0));
    const grade =
      score >= 85 ? "S" : score >= 70 ? "A" : score >= 50 ? "B" : score >= 30 ? "C" : score >= 15 ? "D" : "F";

    return Response.json({
      network,
      networkLabel: net.label,
      explorer: net.explorer,
      address,
      isContract: !!info.is_contract,
      ensName: info.ens_domain_name || null,
      score,
      grade,
      breakdown,
      activity: {
        walletAgeDays,
        firstTx: firstTs,
        lastTx: lastTs,
        daysSinceLast,
        activeDays: days.size,
        activeWeeks: weeks.size,
        activeMonths: months.size,
        txCount,
        analyzedTxs: txs.length,
        txTruncated,
        outgoing,
        incoming,
        failed,
        transfersCount,
        gasSpentEth,
        contractsDeployed,
        counterparties: counterparties.size,
        liqAdds,
        liqRemoves,
      },
      balances: {
        eth: ethBalance,
        ethUsd,
        portfolioUsd: hasPrices ? portfolioUsd : null,
        ethRate,
        erc20: erc20.slice(0, 50),
        lpTokens,
      },
      nfts: { count: nftCount, collections: nfts.slice(0, 50) },
    });
  } catch (e) {
    return Response.json({ error: `Scan failed: ${e.message}` }, { status: 500 });
  }
}
