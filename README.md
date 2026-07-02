# TALONS // HOODSCAN

Wallet metrics scanner and scorer for Robinhood Chain (Arbitrum Orbit L2). Uses only the public Blockscout API v2 — no API keys required.

- Mainnet: `robinhoodchain.blockscout.com`
- Testnet: `explorer.testnet.chain.robinhood.com`

## Metrics

- Wallet age (days since first transaction)
- Active days / weeks / months
- Total transactions, out/in, failed txs
- Contracts deployed
- NFTs held + collections (ERC-721 / ERC-1155)
- ETH + ERC-20 balances (USD value when available)
- Liquidity: addLiquidity/removeLiquidity calls + LP tokens held
- Token transfer count, gas spent (ETH), unique counterparties

## Scoring (out of 100)

| Category | Max | Rule |
|---|---|---|
| Wallet age | 13 | caps at 365 days |
| Active days | 13 | caps at ~33 active days |
| Active weeks | 9 | caps at 18 weeks |
| Active months | 5 | caps at 6 months |
| Tx volume | 13 | log scale, caps around ~1,800 txs |
| Contracts deployed | 8 | 1 pt each, caps at 8 |
| NFTs | 10 | 0.4 pt each, caps at 25 NFTs |
| Portfolio value (USD) | 15 | log scale: $100 -> ~7.5, $1k -> ~11, $10k -> 15 (ETH + all priced ERC-20s) |
| Token diversity | 5 | 0.5 pt each, caps at 10 tokens |
| Liquidity | 9 | 1 pt per add call + 1.5 per LP token |

Grades: S (85+), A (70+), B (50+), C (30+), D (15+), F.

Note: activity metrics analyze up to the latest 400 transactions (Blockscout paging). A notice is shown in the UI when truncated. Gas spent is summed from tx fees (sender side) over the analyzed transactions and shown in ETH.

## Run locally

```
npm install
npm run dev
```

http://localhost:3000

## Deploy (GitHub + Vercel)

PowerShell:

```
git init; git add .; git commit -m "talons hoodscan v1"; git branch -M main; git remote add origin https://github.com/muammeryldrm42/talons-hoodscan.git; git push origin main --force
```

Then import the repo on Vercel. No env vars needed, the Next.js preset is auto-detected.
