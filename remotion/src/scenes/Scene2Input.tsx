import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig, Img, staticFile } from "remotion";

export const Scene2Input = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  const containerS = spring({ frame: frame - 15, fps, config: { damping: 18 } });
  const containerScale = interpolate(containerS, [0, 1], [0.9, 1]);
  const containerOp = interpolate(containerS, [0, 1], [0, 1]);

  // Callout animations
  const callout1Op = interpolate(frame, [50, 70], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const callout2Op = interpolate(frame, [75, 95], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const callout3Op = interpolate(frame, [100, 120], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30, zIndex: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Step 1 — Add Your Content
        </span>
      </div>

      <div style={{ display: "flex", gap: 50, alignItems: "center" }}>
        {/* Screenshot - no zoom, just clean display */}
        <div style={{
          width: 900,
          height: 560,
          borderRadius: 20,
          overflow: "hidden",
          boxShadow: "0 30px 100px rgba(61,48,36,0.15)",
          border: "2px solid #E0D8CE",
          opacity: containerOp,
          transform: `scale(${containerScale})`,
        }}>
          <Img src={staticFile("images/screenshot-reading.png")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>

        {/* Callout cards alongside the screenshot */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Callout label="📄 Upload PDF / DOCX" opacity={callout1Op} frame={frame} delay={50} fps={fps} />
          <Callout label="🔗 Import from URL" opacity={callout2Op} frame={frame} delay={75} fps={fps} />
          <Callout label="📋 Paste or Type Text" opacity={callout3Op} frame={frame} delay={100} fps={fps} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Callout = ({ label, opacity, frame, delay, fps }: {
  label: string; opacity: number; frame: number; delay: number; fps: number;
}) => {
  const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
  const scale = interpolate(s, [0, 1], [0.5, 1]);
  const x = interpolate(s, [0, 1], [40, 0]);

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: 10,
      opacity,
      transform: `scale(${scale}) translateX(${x}px)`,
      transformOrigin: "left center",
    }}>
      <div style={{
        background: "#D4762C",
        color: "white",
        padding: "14px 24px",
        borderRadius: 14,
        fontSize: 20,
        fontWeight: 600,
        boxShadow: "0 4px 20px rgba(212,118,44,0.3)",
        whiteSpace: "nowrap",
      }}>
        {label}
      </div>
    </div>
  );
};
