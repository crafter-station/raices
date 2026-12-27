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
        backgroundColor: "#ECEBE5",
        padding: "56px",
        color: "#191D24",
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
          backgroundColor: "#FCFBF5",
          border: "2px solid #CBCDC9",
          padding: "52px 58px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid rgba(25,29,36,0.16)",
            paddingBottom: "22px",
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
              <path fill="#191D24" d="M2 3H8V6A15 15 0 0 1 17 3H22V9H17A9 9 0 0 0 8 18V21H2Z" />
              <path fill="#1746A2" d="M10 21V18A7 7 0 0 1 17 11H22V16H17A2 2 0 0 0 15 18V21Z" />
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
              color: "#1746A2",
            }}
          >
            @CRAFTER/RAICES · LATAM
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "74px",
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
              color: "#515862",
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
            borderTop: "1px solid rgba(25,29,36,0.16)",
            paddingTop: "20px",
            fontFamily: "monospace",
            fontSize: "20px",
            color: "#191D24",
          }}
        >
          <span>npm i -g @crafter/raices</span>
          <span style={{ color: "#1746A2" }}>npx skills add crafter-station/raices</span>
        </div>
      </div>
    </div>,
    size,
  );
}
