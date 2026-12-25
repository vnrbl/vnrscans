"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global root boundary caught error:", error);
  }, [error]);

  return (
    <html lang="en" className="dark">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Temporary Error | MommyScans</title>
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          backgroundColor: "#0D0E11",
          color: "#F2F3F5",
          fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "480px",
            borderRadius: "16px",
            border: "1px solid #2A2F3A",
            backgroundColor: "#14161B",
            padding: "28px",
            boxSizing: "border-box",
          }}
        >
          <div role="alert" style={{ display: "grid", gap: "12px" }}>
            <p
              style={{
                margin: 0,
                fontSize: "12px",
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#F2705C",
              }}
            >
              MommyScans · Reader Recovery
            </p>
            <h1
              style={{
                margin: 0,
                fontSize: "24px",
                lineHeight: 1.2,
                fontWeight: 700,
                color: "#F2F3F5",
              }}
            >
              This page hit a temporary snag
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: "15px",
                lineHeight: 1.55,
                color: "#C8CDD8",
              }}
            >
              The archive could not finish rendering this request. Try reloading the page or jump straight to Reader Home.
            </p>
            {error?.digest ? (
              <p
                style={{
                  margin: 0,
                  fontSize: "12px",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  color: "#969DAB",
                }}
              >
                Reference: {error.digest}
              </p>
            ) : null}
          </div>

          <div
            style={{
              marginTop: "22px",
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (typeof reset === "function") {
                  reset();
                } else {
                  window.location.reload();
                }
              }}
              style={{
                minHeight: "44px",
                padding: "0 18px",
                borderRadius: "10px",
                border: "none",
                backgroundColor: "#C93A28",
                color: "#FFFFFF",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try Again
            </button>
            <a
              href="/home"
              style={{
                minHeight: "44px",
                padding: "0 18px",
                borderRadius: "10px",
                border: "1px solid #2A2F3A",
                backgroundColor: "#1C1F26",
                color: "#F2F3F5",
                fontSize: "14px",
                fontWeight: 600,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
              }}
            >
              Open Reader Home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
