import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

export const Scene5Tools = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  // Which tool demo is active: translate (0-80), simplify (80-155), define (155-230)
  const demoPhase = frame < 80 ? 0 : frame < 155 ? 1 : 2;

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30, zIndex: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Select Any Word — Instant Actions
        </span>
      </div>

      <div style={{ display: "flex", gap: 50, alignItems: "flex-start" }}>
        {/* Left: Text with selection popup and result */}
        <div style={{
          width: 780,
          background: "white",
          borderRadius: 20,
          padding: 50,
          boxShadow: "0 20px 80px rgba(61,48,36,0.08)",
          position: "relative",
          minHeight: 320,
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
          <SelectionPopup frame={frame} fps={fps} activeIdx={demoPhase} />

          {/* Result card below text */}
          <ResultCard frame={frame} fps={fps} phase={demoPhase} />
        </div>

        {/* Right: Feature explanation cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {[
            { icon: "🌐", title: "Translate", desc: "Instant translation to 15+ languages", phaseIdx: 0 },
            { icon: "✨", title: "Simplify", desc: "AI-powered text simplification", phaseIdx: 1 },
            { icon: "📖", title: "Define", desc: "Dictionary lookup for any word", phaseIdx: 2 },
            { icon: "🔊", title: "Listen", desc: "Read selected text aloud", phaseIdx: -1 },
            { icon: "📋", title: "Copy", desc: "Copy text to clipboard", phaseIdx: -1 },
            { icon: "🃏", title: "Flashcards", desc: "Save words to study later", phaseIdx: -1 },
          ].map((tool, i) => {
            const delay = 50 + i * 12;
            const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
            const x = interpolate(s, [0, 1], [50, 0]);
            const op = interpolate(s, [0, 1], [0, 1]);
            const isActive = tool.phaseIdx === demoPhase;

            return (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "12px 18px",
                background: isActive ? "rgba(212,118,44,0.08)" : "white",
                border: isActive ? "2px solid #D4762C" : "2px solid transparent",
                borderRadius: 12,
                boxShadow: isActive ? "0 4px 20px rgba(212,118,44,0.15)" : "0 4px 15px rgba(0,0,0,0.04)",
                transform: `translateX(${x}px) scale(${isActive ? 1.03 : 1})`,
                opacity: op,
                width: 300,
              }}>
                <span style={{ fontSize: 24 }}>{tool.icon}</span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: isActive ? "#D4762C" : "#3D3024" }}>{tool.title}</div>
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

const SelectionPopup = ({ frame, fps, activeIdx }: { frame: number; fps: number; activeIdx: number }) => {
  const popupS = spring({ frame: frame - 35, fps, config: { damping: 12, stiffness: 120 } });
  const popupScale = interpolate(popupS, [0, 1], [0.6, 1]);
  const popupOp = interpolate(popupS, [0, 1], [0, 1]);

  const buttons = ["Translate", "Simplify", "Define", "Listen", "Copy", "Highlight"];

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
        }}>
          {label}
        </div>
      ))}
    </div>
  );
};

const ResultCard = ({ frame, fps, phase }: { frame: number; fps: number; phase: number }) => {
  // Each phase result appears shortly after the phase starts
  const phaseStart = phase === 0 ? 30 : phase === 1 ? 85 : 160;
  const s = spring({ frame: frame - phaseStart, fps, config: { damping: 14 } });
  const cardOp = interpolate(s, [0, 1], [0, 1]);
  const cardY = interpolate(s, [0, 1], [20, 0]);

  const results = [
    {
      label: "Translation — Spanish",
      icon: "🌐",
      content: (
        <div>
          <div style={{ fontSize: 14, color: "#9B8E80", marginBottom: 8 }}>neuroplasticity →</div>
          <div style={{ fontSize: 28, fontWeight: 600, color: "#3D3024" }}>neuroplasticidad</div>
          <div style={{ fontSize: 13, color: "#6B5D4F", marginTop: 6 }}>The brain's ability to reorganize itself</div>
        </div>
      ),
    },
    {
      label: "Simplified",
      icon: "✨",
      content: (
        <div>
          <div style={{ fontSize: 14, color: "#9B8E80", marginBottom: 8 }}>Simplified version:</div>
          <div style={{ fontSize: 18, fontWeight: 500, color: "#3D3024", lineHeight: 1.6 }}>
            "The brain's ability to change and rewire itself — meaning we can always keep learning."
          </div>
        </div>
      ),
    },
    {
      label: "Definition",
      icon: "📖",
      content: (
        <div>
          <div style={{ fontSize: 20, fontWeight: 600, color: "#3D3024", marginBottom: 4 }}>neuroplasticity</div>
          <div style={{ fontSize: 13, color: "#D4762C", marginBottom: 8 }}>noun · /ˌnjʊəroʊplæˈstɪsɪti/</div>
          <div style={{ fontSize: 15, color: "#6B5D4F", lineHeight: 1.5 }}>
            The brain's ability to reorganize itself by forming new neural connections throughout life.
          </div>
        </div>
      ),
    },
  ];

  const r = results[phase];

  return (
    <div style={{
      marginTop: 24,
      padding: "20px 24px",
      background: "rgba(245,240,232,0.7)",
      borderRadius: 14,
      borderLeft: "4px solid #D4762C",
      opacity: cardOp,
      transform: `translateY(${cardY}px)`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 18 }}>{r.icon}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 2 }}>{r.label}</span>
      </div>
      {r.content}
    </div>
  );
};
