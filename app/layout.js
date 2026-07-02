import "./globals.css";

export const metadata = {
  title: "TALONS HOODSCAN — Robinhood Chain Wallet Scanner",
  description:
    "Wallet metrics analyzer and 0-100 scorer for Robinhood Chain. Fully public Blockscout API, no keys.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&family=JetBrains+Mono:wght@400;600;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
