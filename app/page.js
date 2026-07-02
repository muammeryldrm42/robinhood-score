"use client";

import { useState } from "react";

function fmt(n, d = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return "-";
  if (n === 0) return "0";
  if (Math.abs(n) < 0.0001) return n.toExponential(2);
  return n.toLocaleString("en-US", { maximumFractionDigits: d });
}
function usd(n) {
  return n === null || n === undefined ? "-" : `$${fmt(n, 2)}`;
}
function dateStr(ts) {
  return ts ? new Date(ts).toISOString().slice(0, 10) : "-";
}
function short(a) {
  return a ? `${a.slice(0, 8)}…${a.slice(-6)}` : "";
}

function Gauge({ score, grade }) {
  const r = 96;
  const c = 2 * Math.PI * r;
  const off = c - (score / 100) * c;
  const color = score >= 70 ? "#00c805" : score >= 40 ? "#ffb020" : "#ff5e5e";
  return (
    <div className="gauge">
      <svg width="220" height="220" viewBox="0 0 220 220">
        <circle cx="110" cy="110" r={r} fill="none" stroke="#1a2418" strokeWidth="14" />
        <circle
          cx="110" cy="110" r={r} fill="none"
          stroke={color} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={off}
          style={{ transition: "stroke-dashoffset 1s ease" }}
        />
      </svg>
      <div className="num">
        <b style={{ color }}>{score}</b>
        <span>/ 100 · GRADE {grade}</span>
      </div>
    </div>
  );
}

export default function Home() {
  const [address, setAddress] = useState("");
  const [network, setNetwork] = useState("mainnet");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  async function scan() {
    const addr = address.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
      setError("Invalid address format. Example: 0x1234...abcd (42 characters)");
      return;
    }
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: addr, network }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unknown error");
      setData(json);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const a = data?.activity;
  const b = data?.balances;

  return (
    <main className="wrap">
      <header className="head">
        <div className="brand">
          TALONS<em>//</em>HOODSCAN
        </div>
        <div className="tag">robinhood chain wallet scanner · public blockscout api</div>
      </header>

      <div className="scanbar">
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !loading && scan()}
          placeholder="Paste a 0x wallet address..."
          spellCheck={false}
        />
        <button className="btn" onClick={scan} disabled={loading}>
          {loading ? "SCANNING..." : "SCAN"}
        </button>
      </div>

      <div className="nets">
        <button className={`net ${network === "mainnet" ? "on" : ""}`} onClick={() => setNetwork("mainnet")}>
          MAINNET
        </button>
        <button className={`net ${network === "testnet" ? "on" : ""}`} onClick={() => setNetwork("testnet")}>
          TESTNET
        </button>
      </div>

      {error && <div className="err">✕ {error}</div>}

      {data && (
        <>
          <section className="hero">
            <Gauge score={data.score} grade={data.grade} />
            <div>
              <div className="gradechip">
                {data.networkLabel} · {data.isContract ? "CONTRACT" : "EOA WALLET"}
              </div>
              <div className="addr">
                <a href={`${data.explorer}/address/${data.address}`} target="_blank" rel="noreferrer">
                  {data.address}
                </a>
                {data.ensName ? ` · ${data.ensName}` : ""}
              </div>
              <div className="bars">
                {data.breakdown.map((row) => (
                  <div className="bar" key={row.key}>
                    <span className="lbl">{row.label}</span>
                    <span className="track">
                      <span className="fill" style={{ width: `${(row.value / row.max) * 100}%` }} />
                    </span>
                    <span className="val">
                      {row.value}/{row.max} <span className="muted">· {row.detail}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <div className="grid">
            <div className="stat hi"><div className="k">Wallet Age</div><div className="v">{a.walletAgeDays}<small>days</small></div></div>
            <div className="stat"><div className="k">Active Days</div><div className="v">{a.activeDays}</div></div>
            <div className="stat"><div className="k">Active Weeks</div><div className="v">{a.activeWeeks}</div></div>
            <div className="stat"><div className="k">Active Months</div><div className="v">{a.activeMonths}</div></div>
            <div className="stat hi"><div className="k">Total Txs</div><div className="v">{fmt(a.txCount, 0)}</div></div>
            <div className="stat"><div className="k">Out / In</div><div className="v">{a.outgoing}<small>/ {a.incoming}</small></div></div>
            <div className="stat"><div className="k">Token Transfers</div><div className="v">{fmt(a.transfersCount, 0)}</div></div>
            <div className="stat hi"><div className="k">Contracts Deployed</div><div className="v">{a.contractsDeployed}</div></div>
            <div className="stat"><div className="k">NFTs Held</div><div className="v">{data.nfts.count}</div></div>
            <div className="stat"><div className="k">Unique Counterparties</div><div className="v">{a.counterparties}</div></div>
            <div className="stat"><div className="k">Failed Txs</div><div className="v">{a.failed}</div></div>
            <div className="stat"><div className="k">First Tx</div><div className="v" style={{ fontSize: 14 }}>{dateStr(a.firstTx)}</div></div>
            <div className="stat"><div className="k">Last Tx</div><div className="v" style={{ fontSize: 14 }}>{dateStr(a.lastTx)}{a.daysSinceLast !== null && <small>({a.daysSinceLast}d ago)</small>}</div></div>
            <div className="stat hi"><div className="k">Liquidity Actions</div><div className="v">{a.liqAdds}<small>adds / {a.liqRemoves} removes</small></div></div>
          </div>
          {a.txTruncated && (
            <p className="note">* Activity metrics computed from the latest {a.analyzedTxs} transactions (API paging limit).</p>
          )}

          <section className="sec">
            <h2>Balances</h2>
            <table>
              <thead>
                <tr><th>Asset</th><th>Address</th><th className="num">Amount</th><th className="num">USD</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td><span className="sym">ETH</span> <span className="muted">native</span></td>
                  <td className="muted">-</td>
                  <td className="num">{fmt(b.eth, 6)}</td>
                  <td className="num">{usd(b.ethUsd)}</td>
                </tr>
                {b.erc20.map((t, i) => (
                  <tr key={i}>
                    <td><span className="sym">{t.symbol}</span> <span className="muted">{t.name}</span></td>
                    <td className="muted">{short(t.address)}</td>
                    <td className="num">{fmt(t.balance, 4)}</td>
                    <td className="num">{usd(t.usd)}</td>
                  </tr>
                ))}
              </tbody>
              {b.portfolioUsd !== null && b.portfolioUsd !== undefined && (
                <tfoot>
                  <tr>
                    <td className="sym">TOTAL PORTFOLIO</td>
                    <td></td>
                    <td></td>
                    <td className="num sym">{usd(b.portfolioUsd)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
            {b.erc20.length === 0 && <p className="empty">No ERC-20 tokens found.</p>}
          </section>

          <section className="sec">
            <h2>Liquidity (LP Tokens)</h2>
            {b.lpTokens.length > 0 ? (
              <table>
                <thead><tr><th>LP Token</th><th>Address</th><th className="num">Amount</th></tr></thead>
                <tbody>
                  {b.lpTokens.map((t, i) => (
                    <tr key={i}>
                      <td><span className="sym">{t.symbol}</span> <span className="muted">{t.name}</span></td>
                      <td className="muted">{short(t.address)}</td>
                      <td className="num">{fmt(t.balance, 6)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">
                No LP tokens in this wallet. Detected liquidity calls: {a.liqAdds} adds, {a.liqRemoves} removes.
              </p>
            )}
          </section>

          <section className="sec">
            <h2>NFT Collections</h2>
            {data.nfts.collections.length > 0 ? (
              <table>
                <thead><tr><th>Collection</th><th>Type</th><th>Address</th><th className="num">Count</th></tr></thead>
                <tbody>
                  {data.nfts.collections.map((n, i) => (
                    <tr key={i}>
                      <td><span className="sym">{n.symbol}</span> <span className="muted">{n.name}</span></td>
                      <td><span className="pill">{n.type}</span></td>
                      <td className="muted">{short(n.address)}</td>
                      <td className="num">{n.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">No NFTs found.</p>
            )}
          </section>
        </>
      )}

      {!data && !error && !loading && (
        <section className="sec">
          <h2>How It Works</h2>
          <p className="empty" style={{ lineHeight: 1.9 }}>
            Enter a wallet address on Robinhood Chain (Arbitrum Orbit L2) and hit SCAN.
            Transaction history, balances, NFTs and contract deployments are pulled from the public
            Blockscout API, then a 0-100 score is computed from wallet age, active days/weeks/months,
            transaction volume, liquidity activity and portfolio diversity. No API key needed, everything is public.
          </p>
        </section>
      )}

      <footer className="foot">
        TALONS PROTOCOL <em>//</em> HOODSCAN · data: blockscout public api · not financial advice
      </footer>
    </main>
  );
}
