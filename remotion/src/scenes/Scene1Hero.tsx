import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

export const Scene1Hero = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const iconScale = spring({ frame, fps, config: { damping: 12, stiffness: 100 } });
  const titleY = interpolate(spring({ frame: frame - 15, fps, config: { damping: 20 } }), [0, 1], [60, 0]);
  const titleOp = interpolate(frame, [15, 40], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const tagOp = interpolate(frame, [45, 70], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const tagY = interpolate(frame, [45, 70], [20, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const lineW = interpolate(frame, [60, 100], [0, 200], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {/* Icon */}
      <div
        style={{
          width: 120,
          height: 120,
          borderRadius: 28,
          background: "linear-gradient(135deg, #D4762C, #E8943A)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: `scale(${iconScale})`,
          boxShadow: "0 20px 60px rgba(212,118,44,0.3)",
          marginBottom: 40,
        }}
      >
        <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
        </svg>
      </div>

      {/* Title */}
      <div style={{ opacity: titleOp, transform: `translateY(${titleY}px)` }}>
        <h1 style={{ fontSize: 90, fontWeight: 700, color: "#3D3024", letterSpacing: -2, margin: 0 }}>
          Clarity Reader
        </h1>
      </div>

      {/* Accent line */}
      <div style={{ width: lineW, height: 4, borderRadius: 2, background: "linear-gradient(90deg, #D4762C, #4A90D9)", marginTop: 20, marginBottom: 20 }} />

      {/* Tagline */}
      <div style={{ opacity: tagOp, transform: `translateY(${tagY}px)` }}>
        <p style={{ fontSize: 32, fontWeight: 300, color: "#6B5D4F", margin: 0 }}>
          Accessible Reading for Everyone
        </p>
      </div>
    </AbsoluteFill>
  );
};
