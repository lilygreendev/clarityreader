import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from "remotion";

export const Scene4TTS = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const labelOp = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  const labelY = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  const cardS = spring({ frame: frame - 25, fps, config: { damping: 18 } });
  const cardY = interpolate(cardS, [0, 1], [60, 0]);
  const cardOp = interpolate(cardS, [0, 1], [0, 1]);

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 100 }}>
      <div style={{ opacity: labelOp, transform: `translateY(${labelY}px)`, marginBottom: 50 }}>
        <span style={{ fontSize: 18, fontWeight: 600, color: "#D4762C", textTransform: "uppercase", letterSpacing: 4 }}>
          Text-to-Speech
        </span>
      </div>

      <div
        style={{
          width: 900,
          background: "white",
          borderRadius: 24,
          padding: 50,
          boxShadow: "0 20px 80px rgba(61,48,36,0.08)",
          transform: `translateY(${cardY}px)`,
          opacity: cardOp,
        }}
      >
        {/* Engine toggle */}
        <div style={{ display: "flex", gap: 16, marginBottom: 40 }}>
          <EngineTab label="MiniMax AI" active frame={frame} delay={40} fps={fps} />
          <EngineTab label="Browser TTS" active={false} frame={frame} delay={48} fps={fps} />
        </div>

        {/* Waveform */}
        <Waveform frame={frame} />

        {/* Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 30 }}>
          <PlayButton frame={frame} fps={fps} />
          <ProgressBar frame={frame} />
          <SpeedBadge frame={frame} fps={fps} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const EngineTab = ({ label, active, frame, delay, fps }: { label: string; active: boolean; frame: number; delay: number; fps: number }) => {
  const s = spring({ frame: frame - delay, fps, config: { damping: 20 } });
  const op = interpolate(s, [0, 1], [0, 1]);
  return (
    <div
      style={{
        padding: "10px 24px",
        borderRadius: 10,
        background: active ? "#D4762C" : "#F5F0E8",
        color: active ? "white" : "#6B5D4F",
        fontSize: 16,
        fontWeight: 600,
        opacity: op,
      }}
    >
      {label}
    </div>
  );
};

const Waveform = ({ frame }: { frame: number }) => {
  const bars = 40;
  const isPlaying = frame > 80;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, height: 80, justifyContent: "center" }}>
      {Array.from({ length: bars }).map((_, i) => {
        const baseHeight = 10 + Math.sin(i * 0.5) * 8;
        const animHeight = isPlaying
          ? baseHeight + Math.sin(frame * 0.15 + i * 0.4) * 25 + Math.cos(frame * 0.08 + i * 0.7) * 15
          : baseHeight;
        const progress = isPlaying ? interpolate(frame, [80, 180], [0, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }) : 0;
        const barProgress = i / bars;
        const isPast = barProgress < progress;

        return (
          <div
            key={i}
            style={{
              width: 6,
              height: Math.max(4, animHeight),
              borderRadius: 3,
              background: isPast
                ? "linear-gradient(180deg, #D4762C, #E8943A)"
                : "#E0D8CE",
            }}
          />
        );
      })}
    </div>
  );
};

const PlayButton = ({ frame, fps }: { frame: number; fps: number }) => {
  const isPlaying = frame > 80;
  const s = spring({ frame: frame - 60, fps, config: { damping: 12 } });
  const scale = interpolate(s, [0, 1], [0, 1]);

  return (
    <div
      style={{
        width: 52,
        height: 52,
        borderRadius: 14,
        background: isPlaying ? "#D4762C" : "#F5F0E8",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transform: `scale(${scale})`,
        flexShrink: 0,
      }}
    >
      {isPlaying ? (
        <div style={{ display: "flex", gap: 4 }}>
          <div style={{ width: 4, height: 18, background: "white", borderRadius: 2 }} />
          <div style={{ width: 4, height: 18, background: "white", borderRadius: 2 }} />
        </div>
      ) : (
        <div style={{ width: 0, height: 0, borderLeft: "14px solid #D4762C", borderTop: "9px solid transparent", borderBottom: "9px solid transparent", marginLeft: 3 }} />
      )}
    </div>
  );
};

const ProgressBar = ({ frame }: { frame: number }) => {
  const progress = interpolate(frame, [80, 200], [0, 100], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });
  return (
    <div style={{ flex: 1, height: 6, background: "#E8E0D6", borderRadius: 3, overflow: "hidden" }}>
      <div style={{ width: `${progress}%`, height: "100%", background: "linear-gradient(90deg, #D4762C, #E8943A)", borderRadius: 3 }} />
    </div>
  );
};

const SpeedBadge = ({ frame, fps }: { frame: number; fps: number }) => {
  const s = spring({ frame: frame - 70, fps, config: { damping: 20 } });
  const op = interpolate(s, [0, 1], [0, 1]);
  return (
    <div style={{ padding: "6px 14px", borderRadius: 8, background: "#F5F0E8", fontSize: 14, fontWeight: 600, color: "#6B5D4F", opacity: op }}>
      1.0×
    </div>
  );
};
