import React from "react";
import { Composition } from "remotion";
import { BrandFilm, BRAND_TOTAL } from "./films/BrandFilm";
import { DemoFilm, DEMO_TOTAL } from "./films/DemoFilm";
import { MotionFilm, MOTION_TOTAL } from "./films/MotionFilm";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="NortAIBrandFilm" component={BrandFilm} durationInFrames={BRAND_TOTAL} fps={30} width={1920} height={1080} />
    <Composition id="NortAIDemoFilm" component={DemoFilm} durationInFrames={DEMO_TOTAL} fps={30} width={1920} height={1080} />
    <Composition id="NortMotionFilm" component={MotionFilm} durationInFrames={MOTION_TOTAL} fps={30} width={1920} height={1080} />
  </>
);
