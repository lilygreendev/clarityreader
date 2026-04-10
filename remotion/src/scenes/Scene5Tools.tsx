import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

const TOOLS = [
  { icon: "🌐", title: "Translate", desc: "Instant translation to 15+ languages" },
  { icon: "✨", title: "Simplify", desc: "AI-powered text simplification" },
  { icon: "📖", title: "Define", desc: "Look up any word instantly" },
  { icon: "🃏", title: "Flashcards", desc: "Study saved vocabulary" },
];

export const Scene5Tools = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 100 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 50 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Smart Tools
        </span>
      </div>

      {/* Selection popup mockup */}
      <SelectionPopupAnim frame={frame} fps={fps} />

      {/* Tool cards */}
      <div style={{ display: "flex", gap: 30, marginTop: 50 }}>
        {TOOLS.map((tool, i) => {
          const delay = 80 + i * 12;
          const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
          const y = interpolate(s, [0, 1], [50, 0]);
          const op = interpolate(s, [0, 1], [0, 1]);

          return (
            <div
              key={i}
              style={{
                width: 220,
                padding: 28,
                background: "white",
                borderRadius: 18,
                boxShadow: "0 8px 30px rgba(0,0,0,0.04)",
                transform: `translateY(${y}px)`,
                opacity: op,
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 36, marginBottom: 12 }}>{tool.icon}</div>
              <div style={{ fontSize: 18, fontWeight: 600, color: "#3D3024", marginBottom: 6 }}>{tool.title}</div>
              <div style={{ fontSize: 13, color: "#6B5D4F", lineHeight: 1.5 }}>{tool.desc}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const SelectionPopupAnim = ({ frame, fps }: { frame: number; fps: number }) => {
  const popupS = spring({ frame: frame - 30, fps, config: { damping: 12, stiffness: 120 } });
  const popupScale = interpolate(popupS, [0, 1], [0.6, 1]);
  const popupOp = interpolate(popupS, [0, 1], [0, 1]);

  // Highlight effect on a word
  const highlightOp = interpolate(frame, [15, 25], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <div style={{ position: "relative" }}>
      {/* Mock selected text */}
      <div style={{ fontSize: 22, color: "#3D3024", fontWeight: 400 }}>
        {"The concept of "}
        <span style={{ background: `rgba(74,144,217,${highlightOp * 0.25})`, borderRadius: 4, padding: "2px 4px" }}>
          neuroplasticity
        </span>
        {" refers to the brain's ability to reorganize itself."}
      </div>

      {/* Popup */}
      <div
        style={{
          position: "absolute",
          top: -65,
          left: 180,
          display: "flex",
          gap: 6,
          padding: "8px 12px",
          background: "#3D3024",
          borderRadius: 12,
          transform: `scale(${popupScale})`,
          opacity: popupOp,
          boxShadow: "0 8px 30px rgba(0,0,0,0.15)",
        }}
      >
        {["Translate", "Simplify", "Define", "Read"].map((label, i) => (
          <div
            key={i}
            style={{
              padding: "6px 14px",
              borderRadius: 8,
              background: i === 0 ? "#D4762C" : "transparent",
              color: "white",
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>
  );
};
