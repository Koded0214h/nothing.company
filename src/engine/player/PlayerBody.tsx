"use client";
import { useFrame } from "@react-three/fiber";
import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useEffect, useRef, type ReactNode } from "react";
import type { Group } from "three";
import { MathUtils } from "three";
import { input, isMoving } from "../input/input";
import { player } from "./player";

const RADIUS = 0.3;
const HALF = 0.56;
const SKIN = 0.02;
const WALK = 3.3;
const RUN = 6.6;
const GRAVITY = 18;
const JUMP = 5.7;
const COYOTE = 0.1;

type Controller = ReturnType<ReturnType<typeof useRapier>["world"]["createCharacterController"]>;

export function Player({
  spawn,
  enabled,
  faceCamera,
  children,
}: {
  spawn: [number, number, number];
  enabled: () => boolean;
  /** First person: the body always faces where the visitor looks. */
  faceCamera: () => boolean;
  children?: ReactNode;
}) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const root = useRef<Group>(null);
  const figure = useRef<Group>(null);
  const controller = useRef<Controller | null>(null);
  const air = useRef(0);
  const { world, rapier } = useRapier();

  useEffect(() => {
    const c = world.createCharacterController(SKIN);
    c.enableAutostep(0.36, 0.16, false);
    c.enableSnapToGround(0.3);
    c.setMaxSlopeClimbAngle(MathUtils.degToRad(50));
    c.setMinSlopeSlideAngle(MathUtils.degToRad(60));
    c.setSlideEnabled(true);
    controller.current = c;
    return () => {
      controller.current = null;
      world.removeCharacterController(c);
    };
  }, [world]);

  useBeforePhysicsStep((w) => {
    const b = body.current;
    const col = collider.current;
    const c = controller.current;
    if (!b || !col || !c) return;
    const dt = w.timestep;
    const v = player.velocity;
    const at = b.translation();

    if (player.teleport || at.y < -12) {
      const to = player.teleport ?? { x: spawn[0], y: spawn[1], z: spawn[2] };
      b.setTranslation({ x: to.x, y: to.y + SKIN, z: to.z }, true);
      b.setNextKinematicTranslation({ x: to.x, y: to.y + SKIN, z: to.z });
      v.set(0, 0, 0);
      player.teleport = null;
      player.seat = null;
      return;
    }

    const live = enabled();

    if (player.seat) {
      const leaving = live && (isMoving() || input.jumpBuffer > 0);
      const goal = leaving ? player.standAt : { x: player.seat.position[0], y: player.seat.position[1], z: player.seat.position[2] };
      if (leaving) {
        input.jumpBuffer = 0;
        player.seat = null;
        b.setNextKinematicTranslation({ x: goal.x, y: goal.y + SKIN, z: goal.z });
      } else {
        const k = 1 - Math.exp(-9 * dt);
        b.setNextKinematicTranslation({
          x: at.x + (goal.x - at.x) * k,
          y: at.y + (goal.y - at.y) * k,
          z: at.z + (goal.z - at.z) * k,
        });
      }
      v.set(0, 0, 0);
      return;
    }

    // Camera-relative movement.
    let x = 0;
    let z = 0;
    if (live && isMoving()) {
      const s = Math.sin(input.yaw);
      const k = Math.cos(input.yaw);
      x = -s * input.forward + k * input.right;
      z = -k * input.forward - s * input.right;
      const l = Math.hypot(x, z);
      x /= l;
      z /= l;
    }
    const top = input.sprint ? RUN : WALK;
    const moving = x !== 0 || z !== 0;
    const rate = (player.grounded ? (moving ? 26 : 30) : 9) * dt;
    const dx = x * top - v.x;
    const dz = z * top - v.z;
    const gap = Math.hypot(dx, dz);
    const step = gap > rate ? rate / gap : 1;
    v.x += dx * step;
    v.z += dz * step;

    air.current = player.grounded ? 0 : air.current + dt;
    input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
    if (live && input.jumpBuffer > 0 && air.current < COYOTE) {
      v.y = JUMP;
      air.current = COYOTE;
      input.jumpBuffer = 0;
    } else {
      v.y = player.grounded && v.y <= 0 ? -1.5 : Math.max(-30, v.y - GRAVITY * dt);
    }

    const want = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
    c.computeColliderMovement(col, want, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    const got = c.computedMovement();
    player.grounded = c.computedGrounded() && v.y <= 0;
    if (v.y > 0 && got.y < want.y * 0.4) v.y = 0;

    // Running into a wall should cost speed instead of storing it up.
    const asked = Math.hypot(want.x, want.z);
    if (asked > 1e-5) {
      const kept = Math.min(1, Math.hypot(got.x, got.z) / asked);
      if (kept < 0.6) {
        v.x *= 0.75 + kept * 0.4;
        v.z *= 0.75 + kept * 0.4;
      }
    }
    b.setNextKinematicTranslation({ x: at.x + got.x, y: at.y + got.y, z: at.z + got.z });
  });

  useFrame((_, dt) => {
    if (!root.current || !figure.current) return;
    root.current.getWorldPosition(player.position);
    player.position.y -= SKIN;

    const v = player.velocity;
    let goal = player.facing;
    if (player.seat) goal = player.seat.yaw;
    else if (faceCamera()) goal = input.yaw + Math.PI;
    else if (Math.hypot(v.x, v.z) > 0.4) goal = Math.atan2(v.x, v.z);
    const diff = MathUtils.euclideanModulo(goal - player.facing + Math.PI, Math.PI * 2) - Math.PI;
    player.facing += diff * (1 - Math.exp(-12 * dt));
    figure.current.rotation.y = player.facing;
  }, -30);

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={spawn} enabledRotations={[false, false, false]}>
      <CapsuleCollider ref={collider} args={[HALF, RADIUS]} position={[0, HALF + RADIUS, 0]} />
      <group ref={root}>
        <group ref={figure} position-y={-SKIN}>
          {children}
        </group>
      </group>
    </RigidBody>
  );
}
