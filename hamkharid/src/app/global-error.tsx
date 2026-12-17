"use client";

/**
 * Last-resort error screen: shown when the root layout itself crashes.
 * It must render its own <html>/<body> and cannot rely on app components or fonts.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body
        style={{
          fontFamily: "Tahoma, system-ui, sans-serif",
          background: "#FEFBF6",
          color: "#1B2B26",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: "1rem",
        }}
      >
        <div>
          <h1 style={{ color: "#0F493C" }}>مشکلی پیش آمد</h1>
          <p>درخواست شما انجام نشد. لطفاً دوباره تلاش کنید.</p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1rem",
              height: "2.75rem",
              padding: "0 1.5rem",
              border: 0,
              borderRadius: "0.875rem",
              background: "#0A5B42",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            تلاش دوباره
          </button>
        </div>
      </body>
    </html>
  );
}
