import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig, Img, staticFile } from "remotion";

const MODES = [
  { name: "Dyslexia Mode", file: "screenshot-dyslexia.png", desc: "OpenDyslexic font • Focus mode • Extra spacing", color: "#7B5EA7" },
  { name: "ADHD Mode", file: "screenshot-adhd.png", desc: "Bionic reading • Focus mode • Calm layout", color: "#D4762C" },
  { name: "Low Vision Mode", file: "screenshot-lowvision.png", desc: "Large text • High contrast • Atkinson Hyperlegible", color: "#C9A800" },
];

export const Scene3Modes = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Accessibility Modes — Choose What Works for You
        </span>
      </div>

      <div style={{ display: "flex", gap: 24 }}>
        {MODES.map((mode, i) => {
          const delay = 20 + i * 20;
          const s = spring({ frame: frame - delay, fps, config: { damping: 15 } });
          const y = interpolate(s, [0, 1], [80, 0]);
          const op = interpolate(s, [0, 1], [0, 1]);

          // Highlight: each mode gets a moment
          const hlStart = 100 + i * 50;
          const isHl = frame >= hlStart && frame < hlStart + 50;
          const hlScale = isHl
            ? interpolate(frame, [hlStart, hlStart + 10, hlStart + 40, hlStart + 50], [1, 1.03, 1.03, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" })
            : 1;

          return (
            <div key={i} style={{
              width: 460,
              transform: `translateY(${y}px) scale(${hlScale})`,
              opacity: op,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}>
              {/* Mode label */}
              <div style={{
                background: mode.color,
                color: "white",
                padding: "6px 18px",
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 700,
                marginBottom: 12,
                boxShadow: `0 4px 15px ${mode.color}44`,
              }}>
                {mode.name}
              </div>

              {/* Screenshot in frame */}
              <div style={{
                width: 440,
                height: 280,
                borderRadius: 14,
                overflow: "hidden",
                border: isHl ? `3px solid ${mode.color}` : "2px solid #E0D8CE",
                boxShadow: isHl ? `0 15px 50px ${mode.color}22` : "0 8px 30px rgba(0,0,0,0.06)",
              }}>
                <Img src={staticFile(`images/${mode.file}`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>

              {/* Description */}
              <div style={{
                fontSize: 13,
                color: "#6B5D4F",
                textAlign: "center",
                marginTop: 12,
                lineHeight: 1.5,
                opacity: interpolate(frame, [delay + 20, delay + 35], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }),
              }}>
                {mode.desc}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
