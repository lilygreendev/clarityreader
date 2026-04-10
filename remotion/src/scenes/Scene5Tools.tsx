import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig, Img, staticFile } from "remotion";

export const Scene5Tools = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30, zIndex: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Select Any Word — Instant Actions
        </span>
      </div>

      {/* Main content: mockup of selection popup */}
      <div style={{ display: "flex", gap: 50, alignItems: "center" }}>
        {/* Left: Text with selection popup mockup */}
        <div style={{
          width: 750,
          background: "white",
          borderRadius: 20,
          padding: 50,
          boxShadow: "0 20px 80px rgba(61,48,36,0.08)",
          position: "relative",
        }}>
          {/* Reading text with highlighted word */}
          <div style={{ fontSize: 22, lineHeight: 2, color: "#3D3024" }}>
            {"The concept of "}
            <span style={{
              background: interpolate(frame, [25, 35], [0, 0.25], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }) > 0
                ? `rgba(74,144,217,${interpolate(frame, [25, 35], [0, 0.25], { extrapolateRight: "clamp", extrapolateLeft: "clamp" })})`
                : "transparent",
              borderRadius: 4,
              padding: "2px 6px",
            }}>
              neuroplasticity
            </span>
            {" reveals that our brains are far more adaptable than previously thought."}
          </div>

          {/* Selection popup */}
          <SelectionPopup frame={frame} fps={fps} />
        </div>

        {/* Right: Feature explanation cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {[
            { icon: "🌐", title: "Translate", desc: "Instant translation to 15+ languages", highlight: 0 },
            { icon: "✨", title: "Simplify", desc: "AI-powered text simplification", highlight: 1 },
            { icon: "📖", title: "Define", desc: "Dictionary lookup for any word", highlight: 2 },
            { icon: "🔊", title: "Listen", desc: "Read selected text aloud", highlight: 3 },
            { icon: "📋", title: "Copy", desc: "Copy text to clipboard", highlight: -1 },
            { icon: "🃏", title: "Flashcards", desc: "Save words to study later", highlight: -1 },
          ].map((tool, i) => {
            const delay = 70 + i * 12;
            const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
            const x = interpolate(s, [0, 1], [50, 0]);
            const op = interpolate(s, [0, 1], [0, 1]);

            return (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "12px 18px",
                background: "white",
                borderRadius: 12,
                boxShadow: "0 4px 15px rgba(0,0,0,0.04)",
                transform: `translateX(${x}px)`,
                opacity: op,
                width: 300,
              }}>
                <span style={{ fontSize: 24 }}>{tool.icon}</span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#3D3024" }}>{tool.title}</div>
                  <div style={{ fontSize: 11, color: "#9B8E80" }}>{tool.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SelectionPopup = ({ frame, fps }: { frame: number; fps: number }) => {
  const popupS = spring({ frame: frame - 35, fps, config: { damping: 12, stiffness: 120 } });
  const popupScale = interpolate(popupS, [0, 1], [0.6, 1]);
  const popupOp = interpolate(popupS, [0, 1], [0, 1]);

  const buttons = ["Translate", "Simplify", "Define", "Listen", "Copy", "Highlight"];
  
  // Which button is "active" - cycles through them
  const activeIdx = frame > 60 ? Math.floor((frame - 60) / 25) % 4 : -1;

  return (
    <div style={{
      position: "absolute",
      top: 10,
      left: 200,
      display: "flex",
      gap: 4,
      padding: "8px 10px",
      background: "#3D3024",
      borderRadius: 12,
      transform: `scale(${popupScale})`,
      opacity: popupOp,
      boxShadow: "0 8px 30px rgba(0,0,0,0.2)",
    }}>
      {buttons.map((label, i) => (
        <div key={i} style={{
          padding: "6px 12px",
          borderRadius: 8,
          background: i === activeIdx ? "#D4762C" : "transparent",
          color: "white",
          fontSize: 12,
          fontWeight: 500,
          transition: "none",
        }}>
          {label}
        </div>
      ))}
    </div>
  );
};
