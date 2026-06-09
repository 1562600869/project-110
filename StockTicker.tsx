import React, { useState, useCallback, useRef, useEffect } from "react";

/* ─── Types ─────────────────────────────────────────── */
interface StockQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  high: number;
  low: number;
  open: number;
  previousClose: number;
}

type FetchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: StockQuote }
  | { status: "error"; message: string; isInvalidSymbol: boolean };

/* ─── API helper ────────────────────────────────────── */
const API_KEY = "demo"; // free tier key from alphavantage.co

async function fetchStockQuote(symbol: string): Promise<StockQuote> {
  const url =
    `https://www.alphavantage.co/query?function=GLOBAL_QUOTE` +
    `&symbol=${encodeURIComponent(symbol)}&apikey=${API_KEY}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();

    // Alpha Vantage returns a "Note" field when rate-limited
    if (json["Note"] || json["Information"]) {
      throw new Error("API 请求频率超限，请稍后重试或使用自己的 API Key");
    }

    const gq = json["Global Quote"];
    if (!gq || !gq["05. price"] || gq["05. price"] === "0") {
      const err = new Error("invalid_symbol") as Error & { isInvalidSymbol?: boolean };
      err.isInvalidSymbol = true;
      throw err;
    }

    const price = parseFloat(gq["05. price"]);
    const change = parseFloat(gq["09. change"]);
    const changePercent = parseFloat(gq["10. change percent"].replace("%", ""));
    const volume = parseInt(gq["06. volume"], 10);
    const open = parseFloat(gq["02. open"]);
    const high = parseFloat(gq["03. high"]);
    const low = parseFloat(gq["04. low"]);
    const previousClose = parseFloat(gq["08. previous close"]);

    // Alpha Vantage doesn't return company name in GLOBAL_QUOTE,
    // so we use the symbol as the name
    return {
      symbol: gq["01. symbol"] || symbol.toUpperCase(),
      name: gq["01. symbol"] || symbol.toUpperCase(),
      price,
      change,
      changePercent,
      volume,
      high,
      low,
      open,
      previousClose,
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ─── Utility ───────────────────────────────────────── */
function formatNumber(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2) + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(2) + "K";
  return n.toLocaleString();
}

/* ─── Component ─────────────────────────────────────── */
export default function StockTicker() {
  const [inputValue, setInputValue] = useState("");
  const [state, setState] = useState<FetchState>({ status: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-focus on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSearch = useCallback(async (overrideSymbol?: string) => {
    const symbol = (overrideSymbol ?? inputValue).trim().toUpperCase();
    if (!symbol) return;

    setState({ status: "loading" });
    try {
      const data = await fetchStockQuote(symbol);
      setState({ status: "success", data });
    } catch (e: any) {
      if (e.name === "AbortError") {
        setState({ status: "error", message: "请求超时，请检查网络后重试", isInvalidSymbol: false });
      } else if (e.isInvalidSymbol) {
        setState({
          status: "error",
          message: `未找到股票代码 "${symbol}" 的行情数据，请检查代码是否正确`,
          isInvalidSymbol: true,
        });
      } else {
        setState({ status: "error", message: e.message || "获取数据失败", isInvalidSymbol: false });
      }
    }
  }, [inputValue]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSearch();
  };

  const handleReset = () => {
    setInputValue("");
    setState({ status: "idle" });
    inputRef.current?.focus();
  };

  const isUp = state.status === "success" ? state.data.change >= 0 : false;
  const accentColor = isUp ? "#16a34a" : "#dc2626";

  return (
    <div style={styles.container}>
      {/* Spinner keyframes */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* ── Header ── */}
      <h1 style={styles.title}>📈 Stock Ticker</h1>
      <p style={styles.subtitle}>输入股票代码查询实时行情</p>

      {/* ── Search bar ── */}
      <div style={styles.searchRow}>
        <input
          ref={inputRef}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value.toUpperCase())}
          onKeyDown={handleKeyDown}
          placeholder="例如 AAPL、MSFT、GOOGL"
          disabled={state.status === "loading"}
          style={styles.input}
        />
        <button
          onClick={() => handleSearch()}
          disabled={state.status === "loading" || !inputValue.trim()}
          style={{
            ...styles.button,
            opacity: state.status === "loading" || !inputValue.trim() ? 0.5 : 1,
          }}
        >
          {state.status === "loading" ? "查询中..." : "查询"}
        </button>
        {state.status !== "idle" && (
          <button onClick={handleReset} style={styles.resetButton} title="重置">
            ✕
          </button>
        )}
      </div>

      {/* ── Loading state ── */}
      {state.status === "loading" && (
        <div style={styles.loadingContainer}>
          <div style={styles.spinner} />
          <p style={styles.loadingText}>正在获取行情数据...</p>
        </div>
      )}

      {/* ── Error / Invalid symbol state ── */}
      {state.status === "error" && (
        <div
          style={{
            ...styles.messageBox,
            borderLeft: `4px solid ${state.isInvalidSymbol ? "#f59e0b" : "#dc2626"}`,
            backgroundColor: state.isInvalidSymbol ? "#fffbeb" : "#fef2f2",
          }}
        >
          <div style={{ fontSize: 24, marginBottom: 8 }}>
            {state.isInvalidSymbol ? "🔍" : "⚠️"}
          </div>
          <p style={{ margin: 0, color: state.isInvalidSymbol ? "#92400e" : "#991b1b" }}>
            {state.message}
          </p>
          {state.isInvalidSymbol && (
            <p style={{ margin: "8px 0 0", fontSize: 13, color: "#a16207" }}>
              提示：美股代码通常由 1-5 个大写字母组成，如 AAPL、TSLA、NVDA
            </p>
          )}
        </div>
      )}

      {/* ── Empty / Idle state ── */}
      {state.status === "idle" && (
        <div style={styles.emptyState}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📊</div>
          <p style={{ color: "#6b7280", margin: 0 }}>
            输入股票代码并点击查询，或按 Enter 键
          </p>
          <div style={styles.quickPicks}>
            {["AAPL", "MSFT", "GOOGL", "AMZN", "TSLA"].map((s) => (
              <button
                key={s}
                style={styles.chip}
                onClick={() => {
                  setInputValue(s);
                  handleSearch(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Success state ── */}
      {state.status === "success" && (
        <div style={styles.card}>
          {/* Symbol & Price */}
          <div style={styles.cardHeader}>
            <div>
              <span style={styles.symbolBadge}>{state.data.symbol}</span>
            </div>
            <div style={{ ...styles.price, color: accentColor }}>
              ${state.data.price.toFixed(2)}
            </div>
          </div>

          {/* Change */}
          <div style={{ ...styles.changeRow, color: accentColor }}>
            <span style={styles.changeArrow}>{isUp ? "▲" : "▼"}</span>
            <span>
              {isUp ? "+" : ""}
              {state.data.change.toFixed(2)}
            </span>
            <span style={styles.changePct}>
              ({isUp ? "+" : ""}
              {state.data.changePercent.toFixed(2)}%)
            </span>
          </div>

          {/* Divider */}
          <hr style={styles.divider} />

          {/* Details grid */}
          <div style={styles.grid}>
            <DetailItem label="开盘价" value={`$${state.data.open.toFixed(2)}`} />
            <DetailItem label="最高价" value={`$${state.data.high.toFixed(2)}`} />
            <DetailItem label="最低价" value={`$${state.data.low.toFixed(2)}`} />
            <DetailItem label="昨收价" value={`$${state.data.previousClose.toFixed(2)}`} />
            <DetailItem
              label="成交量"
              value={formatNumber(state.data.volume)}
              highlight
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Sub-component: detail item ────────────────────── */
function DetailItem({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div style={styles.gridItem}>
      <span style={styles.gridLabel}>{label}</span>
      <span style={{ ...styles.gridValue, fontWeight: highlight ? 700 : 500 }}>{value}</span>
    </div>
  );
}

/* ─── Styles (inline for portability) ──────────────── */
const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: 480,
    margin: "40px auto",
    padding: "0 16px",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    margin: "0 0 4px",
    color: "#111827",
  },
  subtitle: {
    fontSize: 14,
    color: "#6b7280",
    margin: "0 0 20px",
  },
  searchRow: {
    display: "flex",
    gap: 8,
    alignItems: "center",
  },
  input: {
    flex: 1,
    padding: "10px 14px",
    fontSize: 16,
    border: "1.5px solid #d1d5db",
    borderRadius: 8,
    outline: "none",
    letterSpacing: 1,
    fontFamily: "monospace",
  },
  button: {
    padding: "10px 20px",
    fontSize: 15,
    fontWeight: 600,
    color: "#fff",
    backgroundColor: "#2563eb",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
    whiteSpace: "nowrap" as const,
  },
  resetButton: {
    padding: "10px 12px",
    fontSize: 14,
    color: "#6b7280",
    backgroundColor: "#f3f4f6",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
  },
  loadingContainer: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    padding: "40px 0",
  },
  spinner: {
    width: 36,
    height: 36,
    border: "3px solid #e5e7eb",
    borderTopColor: "#2563eb",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  loadingText: {
    marginTop: 12,
    color: "#6b7280",
    fontSize: 14,
  },
  messageBox: {
    marginTop: 20,
    padding: "16px 20px",
    borderRadius: 8,
    textAlign: "center" as const,
  },
  emptyState: {
    marginTop: 40,
    textAlign: "center" as const,
    padding: "32px 0",
  },
  quickPicks: {
    display: "flex",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    flexWrap: "wrap" as const,
  },
  chip: {
    padding: "6px 14px",
    fontSize: 13,
    fontFamily: "monospace",
    fontWeight: 600,
    color: "#2563eb",
    backgroundColor: "#eff6ff",
    border: "1px solid #bfdbfe",
    borderRadius: 20,
    cursor: "pointer",
  },
  card: {
    marginTop: 24,
    padding: 24,
    backgroundColor: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  symbolBadge: {
    display: "inline-block",
    padding: "4px 10px",
    fontSize: 13,
    fontWeight: 700,
    fontFamily: "monospace",
    color: "#1e40af",
    backgroundColor: "#dbeafe",
    borderRadius: 6,
  },
  price: {
    fontSize: 36,
    fontWeight: 700,
    letterSpacing: -1,
  },
  changeRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 18,
    fontWeight: 600,
    marginTop: 4,
  },
  changeArrow: {
    fontSize: 14,
  },
  changePct: {
    fontSize: 16,
    opacity: 0.85,
  },
  divider: {
    border: "none",
    borderTop: "1px solid #f3f4f6",
    margin: "16px 0",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px 24px",
  },
  gridItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  gridLabel: {
    fontSize: 13,
    color: "#9ca3af",
  },
  gridValue: {
    fontSize: 15,
    color: "#111827",
    fontFamily: "monospace",
  },
};
