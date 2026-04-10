import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig, Img, staticFile } from "remotion";

export const Scene4TTS = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  // Screenshot with zoom to TTS area
  const containerS = spring({ frame: frame - 15, fps, config: { damping: 18 } });
  const containerOp = interpolate(containerS, [0, 1], [0, 1]);

  // Zoom into the top-right TTS controls area
  const zoomScale = interpolate(frame, [40, 80], [1, 2.2], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const zoomX = interpolate(frame, [40, 80], [0, -550], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const zoomY = interpolate(frame, [40, 80], [0, 80], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30, zIndex: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Listen to Your Text — Text-to-Speech
        </span>
      </div>

      <div style={{ display: "flex", gap: 40, alignItems: "center" }}>
        {/* App screenshot */}
        <div style={{
          width: 800,
          height: 500,
          borderRadius: 18,
          overflow: "hidden",
          boxShadow: "0 25px 80px rgba(61,48,36,0.12)",
          border: "2px solid #E0D8CE",
          opacity: containerOp,
          position: "relative",
        }}>
          <div style={{
            transform: `scale(${zoomScale}) translate(${zoomX}px, ${zoomY}px)`,
            transformOrigin: "center center",
            width: "100%",
            height: "100%",
          }}>
            <Img src={staticFile("images/screenshot-reading.png")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>

          {/* Highlight the Listen button area */}
          <div style={{
            position: "absolute",
            right: 40,
            top: 120,
            opacity: interpolate(frame, [85, 100], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }),
          }}>
            <div style={{
              width: 140, height: 44, borderRadius: 12,
              border: "3px solid #D4762C",
              animation: "none",
              boxShadow: `0 0 0 ${interpolate(frame, [100, 130, 160], [0, 12, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" })}px rgba(212,118,44,0.2)`,
            }} />
          </div>
        </div>

        {/* TTS Feature cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {[
            { icon: "🔊", title: "MiniMax AI Voices", desc: "Premium, natural-sounding voices" },
            { icon: "🌐", title: "Browser TTS", desc: "Works offline, many languages" },
            { icon: "⏩", title: "Speed Control", desc: "0.5x to 2.0x playback speed" },
            { icon: "🎯", title: "Highlight as You Listen", desc: "Follow along with the reading" },
          ].map((item, i) => {
            const delay = 60 + i * 15;
            const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
            const x = interpolate(s, [0, 1], [60, 0]);
            const op = interpolate(s, [0, 1], [0, 1]);
            return (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 14,
                padding: "14px 20px",
                background: "white",
                borderRadius: 14,
                boxShadow: "0 4px 20px rgba(0,0,0,0.04)",
                transform: `translateX(${x}px)`,
                opacity: op,
                width: 340,
              }}>
                <span style={{ fontSize: 28 }}>{item.icon}</span>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: "#3D3024" }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: "#9B8E80" }}>{item.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
