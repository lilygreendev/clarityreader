import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

export const Scene1Hero = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const iconScale = spring({ frame, fps, config: { damping: 12, stiffness: 100 } });
  const titleY = interpolate(spring({ frame: frame - 15, fps, config: { damping: 20 } }), [0, 1], [60, 0]);
  const titleOp = interpolate(frame, [15, 40], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const tagOp = interpolate(frame, [45, 70], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const tagY = interpolate(frame, [45, 70], [20, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const lineW = interpolate(frame, [60, 100], [0, 300], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  const featuresOp = interpolate(frame, [100, 130], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const featuresY = interpolate(frame, [100, 130], [15, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {/* Icon - much larger */}
      <div
        style={{
          width: 180,
          height: 180,
          borderRadius: 40,
          background: "linear-gradient(135deg, #D4762C, #E8943A)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: `scale(${iconScale})`,
          boxShadow: "0 30px 80px rgba(212,118,44,0.35)",
          marginBottom: 50,
        }}
      >
        <svg width="90" height="90" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
        </svg>
      </div>

      <div style={{ opacity: titleOp, transform: `translateY(${titleY}px)` }}>
        <h1 style={{ fontSize: 120, fontWeight: 700, color: "#3D3024", letterSpacing: -3, margin: 0 }}>
          Clarity Reader
        </h1>
      </div>

      <div style={{ width: lineW, height: 5, borderRadius: 3, background: "linear-gradient(90deg, #D4762C, #4A90D9)", marginTop: 24, marginBottom: 24 }} />

      <div style={{ opacity: tagOp, transform: `translateY(${tagY}px)` }}>
        <p style={{ fontSize: 42, fontWeight: 300, color: "#6B5D4F", margin: 0 }}>
          Accessible Reading for Everyone
        </p>
      </div>

      {/* Feature bullets - larger */}
      <div style={{ opacity: featuresOp, transform: `translateY(${featuresY}px)`, display: "flex", gap: 50, marginTop: 50 }}>
        {["Reading Modes", "Text-to-Speech", "Smart Tools", "Dictionary"].map((f, i) => (
          <div key={i} style={{
            fontSize: 20, color: "#9B8E80", fontWeight: 500,
            opacity: interpolate(frame, [110 + i * 8, 125 + i * 8], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }),
          }}>
            {f}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
