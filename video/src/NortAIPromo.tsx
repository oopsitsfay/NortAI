import React from "react";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { Scene1Clocks } from "./scenes/Scene1Clocks";
import { Scene2Normalisation } from "./scenes/Scene2Normalisation";
import { Scene3Signals } from "./scenes/Scene3Signals";
import { Scene4ProofTamper } from "./scenes/Scene4ProofTamper";
import { Scene5Outro } from "./scenes/Scene5Outro";

export const TRANSITION_FRAMES = 12;
export const SCENE_DURATIONS = [125, 135, 125, 145, 118] as const;
// Total: 125 + 135 + 125 + 145 + 118 - (4 * 12) = 600 frames (20.0s @ 30fps)
export const TOTAL_DURATION_FRAMES =
  SCENE_DURATIONS.reduce((a, b) => a + b, 0) - TRANSITION_FRAMES * (SCENE_DURATIONS.length - 1);

export const NortAIPromo: React.FC = () => {
  const timing = linearTiming({ durationInFrames: TRANSITION_FRAMES });

  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Session Clocks" durationInFrames={SCENE_DURATIONS[0]}>
        <Scene1Clocks />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={slide({ direction: "from-right" })} timing={timing} />

      <TransitionSeries.Sequence name="Basis Normalisation" durationInFrames={SCENE_DURATIONS[1]}>
        <Scene2Normalisation />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={timing} />

      <TransitionSeries.Sequence name="Deterministic Signals" durationInFrames={SCENE_DURATIONS[2]}>
        <Scene3Signals />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={slide({ direction: "from-right" })} timing={timing} />

      <TransitionSeries.Sequence name="Proof & Tamper Rejection" durationInFrames={SCENE_DURATIONS[3]}>
        <Scene4ProofTamper />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={timing} />

      <TransitionSeries.Sequence name="Closing CTA" durationInFrames={SCENE_DURATIONS[4]}>
        <Scene5Outro />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};
