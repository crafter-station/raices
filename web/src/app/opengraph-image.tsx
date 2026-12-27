import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        backgroundColor: "#F3EFE6",
        padding: "52px",
        color: "#0B1B38",
        fontFamily: "Georgia, serif",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FBF9F4",
          border: "2px solid #C8C1B3",
          borderTop: "6px solid #C21E48",
          padding: "48px 56px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid #E2DDD2",
            paddingBottom: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              role="img"
              aria-label="raices"
            >
              <path fill="#0B1B38" d="M2 3H8V6A15 15 0 0 1 17 3H22V9H17A9 9 0 0 0 8 18V21H2Z" />
              <path fill="#C21E48" d="M10 21V18A7 7 0 0 1 17 11H22V16H17A2 2 0 0 0 15 18V21Z" />
            </svg>
            <span style={{ fontSize: "34px", fontWeight: 700, letterSpacing: "-0.04em" }}>
              raices
            </span>
          </div>
          <span
            style={{
              fontFamily: "monospace",
              fontSize: "18px",
              letterSpacing: "0.08em",
              color: "#C21E48",
            }}
          >
            @CRAFTER/RAICES · PERU &amp; LATAM
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "76px",
              fontWeight: 700,
              lineHeight: 0.96,
              letterSpacing: "-0.04em",
            }}
          >
            Cada dato con su partida.
          </div>
          <div
            style={{
              fontFamily: "sans-serif",
              fontSize: "26px",
              color: "#24334D",
              lineHeight: 1.4,
            }}
          >
            Tu árbol genealógico con tu agente de IA. Escala G0-G4 calculada, catálogo LATAM y copia
            al carbón sin nombres de vivos.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid #E2DDD2",
            paddingTop: "20px",
            fontFamily: "monospace",
            fontSize: "20px",
            color: "#0B1B38",
          }}
        >
          <span>npm i -g @crafter/raices</span>
          <span style={{ color: "#1F5494" }}>raices.crafter.run</span>
        </div>
      </div>
    </div>,
    size,
  );
}
