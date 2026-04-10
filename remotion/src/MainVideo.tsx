import { AbsoluteFill, useCurrentFrame, interpolate, Audio, staticFile } from "remotion";
import { TransitionSeries, springTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { wipe } from "@remotion/transitions/wipe";
import { Scene1Hero } from "./scenes/Scene1Hero";
import { Scene2Input } from "./scenes/Scene2Input";
import { Scene3Modes } from "./scenes/Scene3Modes";
import { Scene4TTS } from "./scenes/Scene4TTS";
import { Scene5Tools } from "./scenes/Scene5Tools";
import { Scene6Closing } from "./scenes/Scene6Closing";
import { loadFont } from "@remotion/google-fonts/Lexend";

const { fontFamily } = loadFont("normal", { weights: ["300", "400", "500", "600", "700"], subsets: ["latin"] });

const TRANSITION = 20;
const LAST_TRANSITION = 40; // longer fade for smooth Scene5→Scene6

export const MainVideo = () => {
  const frame = useCurrentFrame();

  const gradAngle = interpolate(frame, [0, 1350], [135, 160]);
  const bg = `linear-gradient(${gradAngle}deg, #F5F0E8 0%, #EDE4D4 40%, #F0EBE1 100%)`;

  // Fade out music at end
  const musicVolume = interpolate(frame, [0, 30, 1100, 1190], [0, 0.35, 0.35, 0], { extrapolateRight: "clamp", extrapolateLeft: "clamp" });

  return (
    <AbsoluteFill style={{ background: bg, fontFamily }}>
      <Audio src={staticFile("audio/bensound-betterdays.mp3")} volume={musicVolume} />
      <FloatingAccents frame={frame} />

      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={170}>
          <Scene1Hero />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION })}
        />
        <TransitionSeries.Sequence durationInFrames={200}>
          <Scene2Input />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-left" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION })}
        />
        <TransitionSeries.Sequence durationInFrames={280}>
          <Scene3Modes />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION })}
        />
        <TransitionSeries.Sequence durationInFrames={210}>
          <Scene4TTS />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-right" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: TRANSITION })}
        />
        <TransitionSeries.Sequence durationInFrames={230}>
          <Scene5Tools />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: LAST_TRANSITION })}
        />
        <TransitionSeries.Sequence durationInFrames={200}>
          <Scene6Closing />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};

const FloatingAccents = ({ frame }: { frame: number }) => {
  const circles = [
    { x: 1600, y: 200, r: 120, color: "rgba(212,118,44,0.08)", speed: 0.3 },
    { x: 300, y: 800, r: 180, color: "rgba(74,144,217,0.06)", speed: 0.5 },
    { x: 1200, y: 700, r: 90, color: "rgba(212,118,44,0.05)", speed: 0.7 },
  ];
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {circles.map((c, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: c.x + Math.sin(frame * 0.01 * c.speed) * 30,
            top: c.y + Math.cos(frame * 0.012 * c.speed) * 20,
            width: c.r * 2,
            height: c.r * 2,
            borderRadius: "50%",
            background: c.color,
          }}
        />
      ))}
    </AbsoluteFill>
  );
};
