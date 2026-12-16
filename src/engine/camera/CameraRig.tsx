"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useMemo, useRef, type RefObject } from "react";
import { MathUtils, Matrix4, Quaternion, Vector3, type Group } from "three";
import { input } from "../input/input";
import { player } from "../player/player";

export type Pose = { position: Vector3; target: Vector3 };

/** Shots that override the visitor's camera. Weights are 0 to 1. */
export const rig = {
  cinematic: 1,
  focus: null as Vector3 | null,
};

const UP = new Vector3(0, 1, 0);
const RADIUS = 0.22;

/**
 * One rig for both perspectives. First person is third person with the boom
 * retracted, so switching can never move the body.
 */
export function CameraRig({
  firstPerson,
  figure,
  shot,
  reducedMotion,
}: {
  firstPerson: () => boolean;
  figure: RefObject<Group | null>;
  shot: (time: number, out: Pose) => void;
  reducedMotion: () => boolean;
}) {
  const camera = useThree((s) => s.camera);
  const { world, rapier } = useRapier();
  const boom = useRef(1);
  const length = useRef(input.zoom);
  const eyeY = useRef<number | null>(null);
  const focus = useRef(0);
  const t = useMemo(
    () => ({
      ball: new rapier.Ball(RADIUS),
      pivot: new Vector3(),
      dir: new Vector3(),
      pos: new Vector3(),
      quat: new Quaternion(),
      tmp: new Vector3(),
      look: new Vector3(),
      side: new Vector3(),
      m: new Matrix4(),
      q: new Quaternion(),
      lastFocus: new Vector3(),
      shot: { position: new Vector3(), target: new Vector3() } as Pose,
    }),
    [rapier],
  );

  const clear = (from: Vector3, dir: Vector3, max: number) => {
    const hit = world.castShape(
      from,
      { x: 0, y: 0, z: 0, w: 1 },
      dir,
      t.ball,
      0,
      max,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC,
    );
    return hit ? Math.max(0, hit.time_of_impact - 0.04) : max;
  };

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const ease = (rate: number) => (reducedMotion() ? 1 : 1 - Math.exp(-rate * dt));
    const first = firstPerson();

    boom.current += ((first ? 0 : 1) - boom.current) * ease(11);
    if (boom.current < 0.002) boom.current = 0;
    const lo = MathUtils.lerp(-1.45, -0.55, boom.current);
    const hi = MathUtils.lerp(1.45, 1.25, boom.current);
    input.pitch = MathUtils.clamp(input.pitch, lo, hi);

    // Smooth the height only, so stairs glide but steering stays immediate.
    const height = player.seat ? 1.16 : MathUtils.lerp(1.64, 1.5, boom.current);
    const goalY = player.position.y + height;
    if (eyeY.current === null || Math.abs(goalY - eyeY.current) > 2) eyeY.current = goalY;
    eyeY.current += (goalY - eyeY.current) * ease(player.grounded ? 14 : 40);
    t.pivot.set(player.position.x, eyeY.current, player.position.z);

    const cp = Math.cos(input.pitch);
    t.dir.set(Math.sin(input.yaw) * cp, Math.sin(input.pitch), Math.cos(input.yaw) * cp);
    const want = input.zoom * boom.current;
    const free = want > 0.02 ? clear(t.pivot, t.dir, want) : 0;
    // Snap in when something is in the way, drift back out afterwards.
    length.current = free < length.current ? MathUtils.lerp(length.current, free, ease(38)) : length.current + (free - length.current) * ease(6);
    length.current = Math.min(length.current, free + 0.12, want);
    t.pos.copy(t.pivot).addScaledVector(t.dir, length.current);
    t.m.lookAt(t.dir, t.tmp.set(0, 0, 0), UP);
    t.quat.setFromRotationMatrix(t.m);

    // Conversation framing: over the shoulder, towards the subject.
    if (rig.focus) t.lastFocus.copy(rig.focus);
    focus.current += ((rig.focus ? 1 : 0) - focus.current) * ease(7);
    if (focus.current > 0.002) {
      t.look.copy(t.lastFocus).sub(t.pivot);
      const yaw = Math.atan2(-t.look.x, -t.look.z);
      const reach = Math.hypot(t.look.x, t.look.z);
      if (rig.focus) {
        // Leave the visitor facing the subject when the conversation ends.
        const d = MathUtils.euclideanModulo(yaw - input.yaw + Math.PI, Math.PI * 2) - Math.PI;
        input.yaw += d * ease(7);
        input.pitch += ((first ? -Math.atan2(t.look.y, reach) : 0.14) - input.pitch) * ease(7);
      }
      if (!first) {
        t.side.set(Math.cos(yaw) * 1.15, 0.1, -Math.sin(yaw) * 1.15);
        t.tmp.set(Math.sin(yaw) * 1.1, 0, Math.cos(yaw) * 1.1).add(t.side);
        const l = t.tmp.length();
        t.tmp.divideScalar(l);
        const open = clear(t.pivot, t.tmp, l);
        t.tmp.multiplyScalar(open).add(t.pivot);
      } else t.tmp.copy(t.pivot);
      // Aim low, which lifts the subject clear of the conversation panel.
      t.look.copy(t.lastFocus).setY(t.lastFocus.y - t.tmp.distanceTo(t.lastFocus) * 0.24);
      t.m.lookAt(t.tmp, t.look, UP);
      t.q.setFromRotationMatrix(t.m);
      t.pos.lerp(t.tmp, focus.current);
      t.quat.slerp(t.q, focus.current);
    }

    if (rig.cinematic > 0.0005) {
      shot(reducedMotion() ? 0 : clock.elapsedTime, t.shot);
      t.m.lookAt(t.shot.position, t.shot.target, UP);
      t.q.setFromRotationMatrix(t.m);
      t.pos.lerp(t.shot.position, rig.cinematic);
      t.quat.slerp(t.q, rig.cinematic);
    }

    camera.position.copy(t.pos);
    camera.quaternion.copy(t.quat);
    if (figure.current) figure.current.visible = rig.cinematic > 0.5 || t.pos.distanceTo(t.pivot) > 0.75;
  }, -20);

  return null;
}
