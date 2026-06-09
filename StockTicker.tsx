import React, { useState, useCallback } from "react";

// ── Types ──────────────────────────────────────────────

interface QuoteData {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  volume: string;
  latestDay: string;
}

interface CandleData {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

type ErrorKind = "rate-limit" | "invalid-symbol" | "network" | "unknown";

interface StockTickerProps {
  /** Alpha Vantage API key. Get free at https://www.alphavantage.co/support/#api-key */
  apiKey?: string;
}

// ── API helpers ────────────────────────────────────────

const BASE_URL = "https://www.alphavantage.co/query";

async function fetchQuote(
  symbol: string,
  apiKey: string
): Promise<QuoteData> {
  const url = `${BASE_URL}?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw { kind: "network" as ErrorKind };

  const data = await res.json();

  if (data["Note"]) throw { kind: "rate-limit" as ErrorKind };
  if (data["Information"]?.includes("rate"))
    throw { kind: "rate-limit" as ErrorKind };

  const q = data["Global Quote"];
  if (!q || Object.keys(q).length === 0)
    throw { kind: "invalid-symbol" as ErrorKind };

  return {
    symbol: q["01. symbol"],
    price: parseFloat(q["05. price"]),
    change: parseFloat(q["09. change"]),
    changePercent: parseFloat(q["10. change percent"]?.replace("%", "")),
    volume: q["06. volume"],
    latestDay: q["07. latest trading day"],
  };
}

async function fetchDailySeries(
  symbol: string,
  apiKey: string
): Promise<CandleData[]> {
  const url = `${BASE_URL}?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=compact&apikey=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw { kind: "network" as ErrorKind };

  const data = await res.json();

  if (data["Note"]) throw { kind: "rate-limit" as ErrorKind };
  if (data["Information"]?.includes("rate"))
    throw { kind: "rate-limit" as ErrorKind };

  const series = data["Time Series (Daily)"];
  if (!series) throw { kind: "invalid-symbol" as ErrorKind };

  return Object.entries(series)
    .slice(0, 30)
    .map(([date, v]) => {
      const vals = v as Record<string, string>;
      return {
        date,
        open: parseFloat(vals["1. open"]),
        high: parseFloat(vals["2. high"]),
        low: parseFloat(vals["3. low"]),
        close: parseFloat(vals["4. close"]),
      };
    })
    .reverse();
}

// ── Mini Candlestick Chart (SVG) ──────────────────────

const CHART_W = 320;
const CHART_H = 120;
const CHART_PAD = 8;

function MiniCandleChart({ candles }: { candles: CandleData[] }) {
  if (candles.length === 0) return null;

  const allHigh = Math.max(...candles.map((c) => c.high));
  const allLow = Math.min(...candles.map((c) => c.low));
  const range = allHigh - allLow || 1;

  const toY = (price: number) =>
    CHART_PAD + ((allHigh - price) / range) * (CHART_H - CHART_PAD * 2);

  const candleWidth = Math.max(
    2,
    (CHART_W - CHART_PAD * 2) / candles.length - 2
  );

  return (
    <svg
      width={CHART_W}
      height={CHART_H}
      style={{ background: "#1a1a2e", borderRadius: 8 }}
    >
      {candles.map((c, i) => {
        const x =
          CHART_PAD +
          (i * (CHART_W - CHART_PAD * 2)) / candles.length +
          candleWidth / 2;
        const isUp = c.close >= c.open;
        const color = isUp ? "#00c853" : "#ff1744";
        const bodyTop = toY(Math.max(c.open, c.close));
        const bodyBot = toY(Math.min(c.open, c.close));
        const bodyH = Math.max(1, bodyBot - bodyTop);

        return (
          <g key={c.date}>
            {/* wick */}
            <line
              x1={x}
              y1={toY(c.high)}
              x2={x}
              y2={toY(c.low)}
              stroke={color}
              strokeWidth={1}
            />
            {/* body */}
            <rect
              x={x - candleWidth / 2}
              y={bodyTop}
              width={candleWidth}
              height={bodyH}
              fill={color}
              rx={1}
            />
          </g>
        );
      })}
    </svg>
  );
}

// ── Error message helper ──────────────────────────────

function errorMessage(kind: ErrorKind): string {
  switch (kind) {
    case "rate-limit":
      return "API request limit reached (5 calls/min). Please wait a moment and try again.";
    case "invalid-symbol":
      return "Invalid stock symbol. Please enter a valid ticker (e.g. AAPL, MSFT, GOOGL).";
    case "network":
      return "Network error. Please check your connection and try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}

// ── Styles ─────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  container: {
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    maxWidth: 400,
    margin: "40px auto",
    padding: 24,
    background: "#16162a",
    borderRadius: 16,
    color: "#e0e0e0",
    boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
  },
  title: {
    margin: 0,
    fontSize: 18,
    fontWeight: 600,
    color: "#fff",
    marginBottom: 16,
  },
  searchRow: {
    display: "flex",
    gap: 8,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    padding: "10px 14px",
    fontSize: 15,
    border: "1px solid #333",
    borderRadius: 8,
    background: "#0d0d1a",
    color: "#fff",
    outline: "none",
  },
  button: {
    padding: "10px 20px",
    fontSize: 15,
    fontWeight: 600,
    border: "none",
    borderRadius: 8,
    background: "#4f46e5",
    color: "#fff",
    cursor: "pointer",
  },
  buttonDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
  card: {
    background: "#1e1e3a",
    borderRadius: 12,
    padding: 20,
  },
  symbolRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 4,
  },
  symbol: {
    fontSize: 22,
    fontWeight: 700,
    color: "#fff",
  },
  price: {
    fontSize: 28,
    fontWeight: 700,
    color: "#fff",
  },
  changeRow: {
    display: "flex",
    gap: 12,
    marginBottom: 16,
    fontSize: 14,
  },
  meta: {
    fontSize: 12,
    color: "#888",
    marginTop: 12,
  },
  loading: {
    textAlign: "center" as const,
    padding: 32,
    color: "#888",
  },
  error: {
    padding: 16,
    background: "#2a1a1a",
    borderRadius: 8,
    color: "#ff6b6b",
    fontSize: 14,
    lineHeight: 1.5,
  },
  spinner: {
    display: "inline-block",
    width: 24,
    height: 24,
    border: "3px solid #333",
    borderTop: "3px solid #4f46e5",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  hint: {
    fontSize: 12,
    color: "#666",
    marginTop: 8,
  },
};

// ── Component ──────────────────────────────────────────

export default function StockTicker({ apiKey = "demo" }: StockTickerProps) {
  const [symbol, setSymbol] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorKind | null>(null);
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [candles, setCandles] = useState<CandleData[]>([]);

  const handleSearch = useCallback(async () => {
    const trimmed = symbol.trim().toUpperCase();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setQuote(null);
    setCandles([]);

    try {
      const [q, series] = await Promise.all([
        fetchQuote(trimmed, apiKey),
        fetchDailySeries(trimmed, apiKey),
      ]);
      setQuote(q);
      setCandles(series);
    } catch (err: unknown) {
      const e = err as { kind?: ErrorKind };
      setError(e?.kind ?? "unknown");
    } finally {
      setLoading(false);
    }
  }, [symbol, apiKey]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSearch();
  };

  const isUp = quote ? quote.change >= 0 : true;
  const changeColor = isUp ? "#00c853" : "#ff1744";

  return (
    <div style={styles.container}>
      {/* inline keyframe for spinner */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      <h2 style={styles.title}>Stock Ticker</h2>

      <div style={styles.searchRow}>
        <input
          style={styles.input}
          type="text"
          placeholder="Enter symbol (e.g. AAPL)"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          onKeyDown={handleKeyDown}
          disabled={loading}
        />
        <button
          style={{
            ...styles.button,
            ...(loading || !symbol.trim() ? styles.buttonDisabled : {}),
          }}
          onClick={handleSearch}
          disabled={loading || !symbol.trim()}
        >
          {loading ? "..." : "Search"}
        </button>
      </div>

      {loading && (
        <div style={styles.loading}>
          <div style={styles.spinner} />
          <p>Fetching market data...</p>
        </div>
      )}

      {error && (
        <div style={styles.error}>{errorMessage(error)}</div>
      )}

      {quote && !loading && (
        <div style={styles.card}>
          <div style={styles.symbolRow}>
            <span style={styles.symbol}>{quote.symbol}</span>
            <span style={styles.price}>${quote.price.toFixed(2)}</span>
          </div>

          <div style={styles.changeRow}>
            <span style={{ color: changeColor, fontWeight: 600 }}>
              {isUp ? "+" : ""}
              {quote.change.toFixed(2)}
            </span>
            <span style={{ color: changeColor, fontWeight: 600 }}>
              ({isUp ? "+" : ""}
              {quote.changePercent.toFixed(2)}%)
            </span>
            <span style={{ color: "#888" }}>
              Vol: {Number(quote.volume).toLocaleString()}
            </span>
          </div>

          {candles.length > 0 && <MiniCandleChart candles={candles} />}

          <p style={styles.meta}>
            Latest trading day: {quote.latestDay}
          </p>
        </div>
      )}

      {apiKey === "demo" && (
        <p style={styles.hint}>
          Using demo API key (limited to IBM). Get a free key at{" "}
          <a
            href="https://www.alphavantage.co/support/#api-key"
            target="_blank"
            rel="noreferrer"
            style={{ color: "#7c7cf0" }}
          >
            alphavantage.co
          </a>
        </p>
      )}
    </div>
  );
}
