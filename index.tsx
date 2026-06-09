import React from "react";
import ReactDOM from "react-dom/client";
import StockTicker from "./StockTicker";

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement
);

root.render(
  <React.StrictMode>
    <div
      style={{
        minHeight: "100vh",
        background: "#0a0a1a",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Pass your own API key: <StockTicker apiKey="YOUR_KEY" /> */}
      <StockTicker />
    </div>
  </React.StrictMode>
);
