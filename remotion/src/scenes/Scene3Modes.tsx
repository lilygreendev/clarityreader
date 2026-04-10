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

  // Show one mode at a time with a larger view
  const activeMode = Math.min(Math.floor((frame - 30) / 80), 2);

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Accessibility Modes — Choose What Works for You
        </span>
      </div>

      {/* Show each mode one at a time, large and centered */}
      <div style={{ position: "relative", width: 1200, height: 700 }}>
        {MODES.map((mode, i) => {
          const modeStart = 30 + i * 80;
          const modeEnd = modeStart + 80;
          const enterOp = interpolate(frame, [modeStart, modeStart + 15], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
          const exitOp = i < 2
            ? interpolate(frame, [modeEnd - 10, modeEnd], [1, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" })
            : 1;
          const op = Math.min(enterOp, exitOp);
          const s = spring({ frame: frame - modeStart, fps, config: { damping: 15 } });
          const scale = interpolate(s, [0, 1], [0.85, 1]);

          if (frame < modeStart - 5 || (i < 2 && frame > modeEnd + 5)) return null;

          return (
            <div key={i} style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              opacity: op,
              transform: `scale(${scale})`,
            }}>
              {/* Mode label */}
              <div style={{
                background: mode.color,
                color: "white",
                padding: "10px 28px",
                borderRadius: 12,
                fontSize: 22,
                fontWeight: 700,
                marginBottom: 20,
                boxShadow: `0 4px 15px ${mode.color}44`,
              }}>
                {mode.name}
              </div>

              {/* Large screenshot */}
              <div style={{
                width: 1100,
                height: 560,
                borderRadius: 18,
                overflow: "hidden",
                border: `3px solid ${mode.color}`,
                boxShadow: `0 20px 60px ${mode.color}22`,
              }}>
                <Img src={staticFile(`images/${mode.file}`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>

              {/* Description */}
              <div style={{
                fontSize: 18,
                color: "#6B5D4F",
                textAlign: "center",
                marginTop: 16,
                lineHeight: 1.5,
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
