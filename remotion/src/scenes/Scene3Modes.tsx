import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

const MODES = [
  { name: "Dyslexia", color: "#4A90D9", bg: "#EEF4FA", desc: "OpenDyslexic font\nExtra letter spacing\nColored overlays", font: "sans-serif" },
  { name: "ADHD", color: "#D4762C", bg: "#FDF5ED", desc: "Bionic reading\nFocus mode\nReduced distractions", font: "sans-serif" },
  { name: "Low Vision", color: "#5B8A3C", bg: "#F0F5EC", desc: "Large text (24px+)\nHigh contrast\nWide spacing", font: "sans-serif" },
];

export const Scene3Modes = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 100 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 50 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Accessibility Modes
        </span>
      </div>

      <div style={{ display: "flex", gap: 40 }}>
        {MODES.map((mode, i) => {
          const delay = 20 + i * 15;
          const s = spring({ frame: frame - delay, fps, config: { damping: 15 } });
          const y = interpolate(s, [0, 1], [80, 0]);
          const op = interpolate(s, [0, 1], [0, 1]);

          // Highlight animation
          const highlightFrame = 100 + i * 30;
          const isHighlighted = frame >= highlightFrame && frame < highlightFrame + 40;
          const highlightScale = isHighlighted
            ? interpolate(frame, [highlightFrame, highlightFrame + 10, highlightFrame + 30, highlightFrame + 40], [1, 1.05, 1.05, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" })
            : 1;

          return (
            <div
              key={i}
              style={{
                width: 460,
                background: mode.bg,
                borderRadius: 24,
                padding: 40,
                transform: `translateY(${y}px) scale(${highlightScale})`,
                opacity: op,
                border: isHighlighted ? `3px solid ${mode.color}` : "2px solid transparent",
                boxShadow: isHighlighted ? `0 20px 60px ${mode.color}22` : "0 10px 40px rgba(0,0,0,0.04)",
                transition: "none",
              }}
            >
              {/* Mode badge */}
              <div
                style={{
                  display: "inline-block",
                  padding: "6px 16px",
                  borderRadius: 8,
                  background: mode.color,
                  color: "white",
                  fontSize: 14,
                  fontWeight: 600,
                  marginBottom: 20,
                }}
              >
                {mode.name} Mode
              </div>

              {/* Sample text */}
              <div style={{ fontSize: 16, lineHeight: 2, color: "#3D3024", whiteSpace: "pre-line" }}>
                {mode.desc}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
