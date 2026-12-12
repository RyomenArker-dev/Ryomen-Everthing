import { ImageResponse } from "next/og";

export const alt = "Movie Radar — Never miss a movie. Never miss a ticket.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "radial-gradient(circle at 80% 20%, #3a2a0a 0%, #0b0b0f 55%)", color: "#f5f1e8" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 36, border: "6px solid #e8b04b", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 20, height: 20, borderRadius: 10, background: "#e8b04b" }} />
          </div>
          <div style={{ fontSize: 56, fontWeight: 700 }}>Movie Radar</div>
        </div>
        <div style={{ marginTop: 40, fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>Never miss a movie.</div>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, color: "#e8b04b" }}>Never miss a ticket.</div>
        <div style={{ marginTop: 36, fontSize: 30, color: "#b9b3a6" }}>Personalised picks and verified ticket alerts · Visakhapatnam</div>
      </div>
    ),
    size,
  );
}
