import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig, Sequence } from "remotion";

const SAMPLE_TEXT = "The quick brown fox jumps over the lazy dog. Reading should be comfortable, accessible, and enjoyable for everyone.";

export const Scene2Input = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 120 }}>
      {/* Section label */}
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 50 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Get Started
        </span>
      </div>

      {/* Mock text area */}
      <div
        style={{
          width: 1000,
          background: "white",
          borderRadius: 20,
          border: "2px solid #E0D8CE",
          padding: 40,
          boxShadow: "0 20px 80px rgba(61,48,36,0.08)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Typing animation */}
        <TypewriterText frame={frame} text={SAMPLE_TEXT} startFrame={30} />

        {/* Input methods row */}
        <Sequence from={90}>
          <InputMethods frame={frame - 90} fps={fps} />
        </Sequence>
      </div>
    </AbsoluteFill>
  );
};

const TypewriterText = ({ frame, text, startFrame }: { frame: number; text: string; startFrame: number }) => {
  const adjustedFrame = Math.max(0, frame - startFrame);
  const charsToShow = Math.min(text.length, Math.floor(adjustedFrame * 2.5));
  const visibleText = text.slice(0, charsToShow);
  const showCursor = frame >= startFrame && frame % 16 < 10;

  return (
    <div style={{ fontSize: 28, lineHeight: 1.8, color: "#3D3024", fontWeight: 400, minHeight: 120 }}>
      {visibleText}
      {showCursor && <span style={{ color: "#D4762C", fontWeight: 300 }}>|</span>}
    </div>
  );
};

const InputMethods = ({ frame, fps }: { frame: number; fps: number }) => {
  const methods = [
    { icon: "📋", label: "Paste Text" },
    { icon: "📄", label: "Upload File" },
    { icon: "🔗", label: "Import URL" },
  ];

  return (
    <div style={{ display: "flex", gap: 20, marginTop: 30, paddingTop: 30, borderTop: "1px solid #E8E0D6" }}>
      {methods.map((m, i) => {
        const s = spring({ frame: frame - i * 8, fps, config: { damping: 15 } });
        const scale = interpolate(s, [0, 1], [0.5, 1]);
        const op = interpolate(s, [0, 1], [0, 1]);
        return (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "12px 24px",
              borderRadius: 12,
              background: "#F5F0E8",
              border: "1px solid #E0D8CE",
              transform: `scale(${scale})`,
              opacity: op,
            }}
          >
            <span style={{ fontSize: 22 }}>{m.icon}</span>
            <span style={{ fontSize: 16, fontWeight: 500, color: "#3D3024" }}>{m.label}</span>
          </div>
        );
      })}
    </div>
  );
};
