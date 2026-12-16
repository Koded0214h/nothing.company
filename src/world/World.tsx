"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { CameraRig, rig, type Pose } from "@/engine/camera/CameraRig";
import { input } from "@/engine/input/input";
import { updateTarget } from "@/engine/interaction/interaction";
import { Player } from "@/engine/player/PlayerBody";
import { player } from "@/engine/player/player";
import { AutoQuality, TIERS } from "@/engine/quality/quality";
import { arrive, currentTier, useGame } from "@/state/game";
import { Forecourt } from "./campus/Forecourt";
import { Headquarters } from "./campus/Headquarters";
import { ROOMS, SPAWN, locationAt } from "./campus/plan";
import { Figure } from "./kit/Figure";
import { defineRooms } from "./kit/materials";
import { Sky } from "./sky/Sky";

const VISITOR = { coat: "#2f3f8f", legs: "#2a2d48", skin: "#ead0b2", hair: "#2a2d48", shoe: "#5c3326", hat: "#e0a23c" };

const exploring = () => useGame.getState().mode === "explore";
const firstPerson = () => useGame.getState().settings.camera === "first";
const reducedMotion = () => useGame.getState().settings.reducedMotion;

/** The view behind the entry screen: low, wide and barely moving. */
function overview(t: number, out: Pose) {
  const drift = Math.sin(t * 0.06) * 3;
  out.position.set(12 + drift, 3.6 + Math.sin(t * 0.045) * 0.5, 38);
  out.target.set(-1 + drift * 0.3, 7.2, -8);
}

function Director() {
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  useFrame(() => {
    const s = useGame.getState();
    updateTarget(s.mode === "explore" && rig.cinematic < 0.5 && !player.seat);
    if (s.mode !== "talk") rig.focus = null;
    if (s.mode !== "entry") arrive(locationAt(player.position.x, player.position.z));
    // A few real frames first, so the curtain never lifts on a half-compiled scene.
    if (!s.ready && ++frames.current > 6) useGame.setState({ ready: true });
  });
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    Object.assign(window, { __nothing: { player, input, rig, game: useGame, gl } });
  }, [gl]);
  return null;
}

export default function World() {
  useMemo(() => defineRooms(ROOMS), []);
  const figure = useRef<Group>(null);
  const tier = useGame(currentTier);
  const auto = useGame((s) => s.settings.quality === "auto" && s.ready);
  const setDpr = useThree((s) => s.setDpr);
  const { dpr, shadow, reflection } = TIERS[tier];

  useEffect(() => setDpr(Math.min(window.devicePixelRatio, dpr)), [dpr, setDpr]);

  return (
    <>
      <Sky shadow={shadow} />
      {auto && <AutoQuality tier={tier} onChange={(autoTier) => useGame.setState({ autoTier })} />}
      <Physics gravity={[0, -18, 0]} timeStep={1 / 60} updatePriority={-50}>
        <Player spawn={SPAWN} enabled={exploring} faceCamera={firstPerson}>
          <group ref={figure}>
            <Figure
              look={VISITOR}
              motion={() => ({
                speed: Math.hypot(player.velocity.x, player.velocity.z),
                grounded: player.grounded,
                seated: player.seat !== null,
              })}
            />
          </group>
        </Player>
        <CameraRig firstPerson={firstPerson} figure={figure} shot={overview} reducedMotion={reducedMotion} />
        <Forecourt reflection={reflection} />
        <Headquarters />
      </Physics>
      <Director />
    </>
  );
}
