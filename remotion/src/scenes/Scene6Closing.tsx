import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

export const Scene6Closing = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleS = spring({ frame: frame - 10, fps, config: { damping: 15, stiffness: 80 } });
  const titleScale = interpolate(titleS, [0, 1], [0.8, 1]);
  const titleOp = interpolate(titleS, [0, 1], [0, 1]);

  const lineW = interpolate(frame, [40, 80], [0, 300], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  const subtitleOp = interpolate(frame, [60, 85], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const subtitleY = interpolate(frame, [60, 85], [20, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  const glowOp = interpolate(Math.sin(frame * 0.05), [-1, 1], [0.1, 0.3]);

  const creditOp = interpolate(frame, [120, 150], [0, 0.7], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          width: 600,
          height: 600,
          borderRadius: "50%",
          background: `radial-gradient(circle, rgba(212,118,44,${glowOp}) 0%, transparent 70%)`,
        }}
      />

      <div style={{ textAlign: "center", transform: `scale(${titleScale})`, opacity: titleOp }}>
        <h1 style={{ fontSize: 80, fontWeight: 700, color: "#3D3024", margin: 0, letterSpacing: -2 }}>
          Read with clarity.
        </h1>
      </div>

      <div style={{ width: lineW, height: 4, borderRadius: 2, background: "linear-gradient(90deg, #D4762C, #4A90D9)", marginTop: 30, marginBottom: 30 }} />

      <div style={{ opacity: subtitleOp, transform: `translateY(${subtitleY}px)` }}>
        <p style={{ fontSize: 26, fontWeight: 400, color: "#6B5D4F", margin: 0 }}>
          Your accessible reading companion
        </p>
      </div>

      <div style={{ opacity: interpolate(frame, [90, 115], [0, 0.6], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }), marginTop: 40 }}>
        <span style={{ fontSize: 20, color: "#D4762C", fontWeight: 500 }}>
          clarityreader.lovable.app
        </span>
      </div>

      {/* Music credit */}
      <div style={{
        position: "absolute",
        bottom: 40,
        opacity: creditOp,
        textAlign: "center",
      }}>
        <div style={{ fontSize: 14, color: "#9B8E80", fontWeight: 400 }}>
          Music: "Better Days" by Benjamin Tissot
        </div>
        <div style={{ fontSize: 12, color: "#9B8E80", fontWeight: 300, marginTop: 4 }}>
          Bensound.com/royalty-free-music • License: TUDIRXYIKQZRRN3T
        </div>
      </div>
    </AbsoluteFill>
  );
};
