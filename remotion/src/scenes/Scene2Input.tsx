import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig, Img, staticFile } from "remotion";

export const Scene2Input = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  // Screenshot container animation
  const containerS = spring({ frame: frame - 15, fps, config: { damping: 18 } });
  const containerScale = interpolate(containerS, [0, 1], [0.9, 1]);
  const containerOp = interpolate(containerS, [0, 1], [0, 1]);

  // Zoom into the input panel area
  const zoomScale = interpolate(frame, [60, 120], [1, 1.8], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const zoomX = interpolate(frame, [60, 120], [0, 700], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const zoomY = interpolate(frame, [60, 120], [0, 200], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  // Highlight callouts
  const callout1Op = interpolate(frame, [90, 110], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const callout2Op = interpolate(frame, [120, 140], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const callout3Op = interpolate(frame, [140, 160], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 60 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 30, zIndex: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Step 1 — Add Your Content
        </span>
      </div>

      <div style={{
        position: "relative",
        width: 1400,
        height: 750,
        borderRadius: 20,
        overflow: "hidden",
        boxShadow: "0 30px 100px rgba(61,48,36,0.15)",
        border: "2px solid #E0D8CE",
        opacity: containerOp,
        transform: `scale(${containerScale})`,
      }}>
        <div style={{
          transform: `scale(${zoomScale}) translate(${zoomX}px, ${zoomY}px)`,
          transformOrigin: "top left",
          width: "100%",
          height: "100%",
        }}>
          <Img src={staticFile("images/screenshot-reading.png")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>

        {/* Animated callout: Upload */}
        <Callout x={120} y={100} label="📄 Upload PDF/DOCX" opacity={callout1Op} frame={frame} delay={90} fps={fps} />
        
        {/* Animated callout: URL Import */}
        <Callout x={120} y={200} label="🔗 Import from URL" opacity={callout2Op} frame={frame} delay={120} fps={fps} />
        
        {/* Animated callout: Paste Text */}
        <Callout x={120} y={310} label="📋 Paste or Type Text" opacity={callout3Op} frame={frame} delay={140} fps={fps} />
      </div>
    </AbsoluteFill>
  );
};

const Callout = ({ x, y, label, opacity, frame, delay, fps }: {
  x: number; y: number; label: string; opacity: number; frame: number; delay: number; fps: number;
}) => {
  const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
  const scale = interpolate(s, [0, 1], [0.5, 1]);

  return (
    <div style={{
      position: "absolute",
      left: x,
      top: y,
      display: "flex",
      alignItems: "center",
      gap: 10,
      opacity,
      transform: `scale(${scale})`,
      transformOrigin: "left center",
    }}>
      <div style={{
        background: "#D4762C",
        color: "white",
        padding: "8px 18px",
        borderRadius: 10,
        fontSize: 16,
        fontWeight: 600,
        boxShadow: "0 4px 20px rgba(212,118,44,0.3)",
        whiteSpace: "nowrap",
      }}>
        {label}
      </div>
    </div>
  );
};
