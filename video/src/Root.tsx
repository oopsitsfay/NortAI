import React from "react";
import { Composition } from "remotion";
import { NortAIPromo, TOTAL_DURATION_FRAMES } from "./NortAIPromo";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="NortAIPromo"
      component={NortAIPromo}
      durationInFrames={TOTAL_DURATION_FRAMES}
      fps={30}
      width={1920}
      height={1080}
    />
  );
};
