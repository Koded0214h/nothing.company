"use client";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider, useBeforePhysicsStep, type RapierRigidBody } from "@react-three/rapier";
import gsap from "gsap";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { ExtrudeGeometry, MathUtils, Path, Quaternion, Shape, Vector3, type Group } from "three";
import { history } from "@/content/documents";
import { interactables as I } from "@/content/interactables";
import { rig } from "@/engine/camera/CameraRig";
import { useInteractable } from "@/engine/interaction/interaction";
import { player, sit } from "@/engine/player/player";
import { read, talkTo, useGame } from "@/state/game";
import { Builder, Structure } from "../kit/build";
import { Figure } from "../kit/Figure";
import { mat } from "../kit/materials";
import { Sign } from "../kit/Sign";
import {
  ARCHIVE, CHAIRS, CROOKED_Z, DESK, DIRECTORY, ELEVATOR_Z, HQ, PHONE, RECEPTIONIST, REPORT, SECRET_Z,
} from "./plan";

const SIDE = Math.PI / 2;
const LONG = HQ.door - HQ.back;
const MID = (HQ.door + HQ.back) / 2;
const SECRET = { w: 1.5, h: 2.6 };
const WALL_X = HQ.lobby + 0.2;

function build() {
  const b = new Builder();
  const arches = Array.from({ length: 7 }, (_, i) => ({ x: (i - 3) * 4.4, y: 0, w: 3.2, h: 5.9, arch: true }));

  // Shell.
  b.wall("terracotta", { size: [32, 10, 0.8], position: [0, 0, HQ.front], openings: arches });
  for (const s of [-1, 1]) b.wall("terracotta", { size: [21.4, 10, 0.6], position: [s * 15.7, 0, -19], rotationY: SIDE });
  b.wall("terracotta", { size: [32, 10, 0.6], position: [0, 0, HQ.back - 0.3] });
  b.wall("blush", {
    size: [30.8, 9, 0.4],
    position: [0, 0, HQ.door],
    openings: [
      { x: 0, y: 0, w: 3, h: 3.3 },
      { x: -6, y: 4.4, w: 1.7, h: 1.7 },
      { x: 6, y: 4.4, w: 1.7, h: 1.7 },
    ],
  });

  // Roof, with a round skylight over the lobby.
  const deep = HQ.front - 0.4 - HQ.back;
  const roof = new Shape();
  roof.moveTo(-15.4, 0).lineTo(15.4, 0).lineTo(15.4, deep).lineTo(-15.4, deep).closePath();
  const eye = new Path();
  eye.absarc(0, 9.4, 2.6, 0, Math.PI * 2, true);
  roof.holes.push(eye);
  b.geometry("plaster", new ExtrudeGeometry(roof, { depth: 0.5, bevelEnabled: false, curveSegments: 48 }), [0, HQ.ceiling, HQ.front - 0.4], [-SIDE, 0, 0]);
  b.block([30.8, 0.5, 6.8], [0, HQ.ceiling, -11.8]);
  b.block([30.8, 0.5, 9], [0, HQ.ceiling, -24.9]);
  for (const s of [-1, 1]) b.block([12.8, 0.5, 5.2], [s * 9, HQ.ceiling, -17.8]);

  // Lobby.
  b.box("blush", [HQ.lobby * 2, 0.02, LONG - 0.2], [0, 0, MID - 0.1], { solid: false });
  b.box("plaster", [HQ.lobby * 2, HQ.ceiling, 0.1], [0, 0, HQ.back + 0.05]);
  const local = (z: number, s: number) => s * (MID - z);
  b.wall("plaster", {
    size: [LONG, HQ.ceiling, 0.4],
    position: [-WALL_X, 0, MID],
    rotationY: SIDE,
    openings: [{ x: local(ELEVATOR_Z, 1), y: 0, w: 1.9, h: 2.6 }],
  });
  b.wall("plaster", {
    size: [LONG, HQ.ceiling, 0.4],
    position: [WALL_X, 0, MID],
    rotationY: SIDE,
    openings: [{ x: local(SECRET_Z, 1), y: 0, w: SECRET.w, h: SECRET.h }],
  });

  // Elevator.
  for (const s of [-1, 1]) b.box("brass", [0.06, 2.6, 0.94], [-WALL_X - 0.05, 0, ELEVATOR_Z + s * 0.475]);
  b.box("ink", [0.04, 0.3, 0.14], [-HQ.lobby + 0.02, 1.1, ELEVATOR_Z + 1.35], { solid: false });

  // Desk.
  const [dx, , dz] = DESK;
  b.box("ochre", [5.4, 1.04, 0.5], [dx, 0, dz]);
  b.box("walnut", [5.7, 0.06, 0.72], [dx, 1.04, dz]);
  for (const s of [-1, 1]) {
    b.box("ochre", [0.5, 1.04, 1.5], [dx + s * 2.45, 0, dz - 0.95]);
    b.box("walnut", [0.6, 0.06, 1.55], [dx + s * 2.45, 1.04, dz - 1.0]);
  }
  // Visitor's book, open at the first page, and a bell that has kept its shine.
  b.box("bone", [0.56, 0.03, 0.38], [dx + 1.15, 1.1, dz + 0.04], { solid: false });
  b.cylinder("brass", 0.07, 0.05, [dx - 0.9, 1.1, dz + 0.08], { top: 0.03, segments: 24, solid: false });

  // Directory.
  const [sx, , sz] = DIRECTORY;
  b.box("ink", [1.5, 2.3, 0.16], [sx, 0, sz]);

  // Chairs.
  for (const [x, , z] of CHAIRS) {
    b.box("rose", [0.62, 0.12, 0.66], [x, 0.34, z], { solid: false });
    b.box("rose", [0.12, 0.6, 0.66], [x - 0.31, 0.34, z], { solid: false });
    for (const s of [-1, 1]) b.box("walnut", [0.6, 0.36, 0.05], [x - 0.02, 0, z + s * 0.26], { solid: false });
    b.block([0.7, 0.5, 0.66], [x - 0.04, 0, z]);
  }

  // Telephone table.
  const [tx, , tz] = PHONE;
  b.cylinder("walnut", 0.4, 0.04, [tx, 0.72, tz]);
  b.cylinder("walnut", 0.05, 0.72, [tx, 0, tz], { segments: 16 });
  b.cylinder("walnut", 0.24, 0.03, [tx, 0, tz]);
  b.cylinder("rose", 0.14, 0.09, [tx, 0.76, tz], { top: 0.1, segments: 28, solid: false });
  b.box("rose", [0.07, 0.06, 0.34], [tx, 0.87, tz], { solid: false });
  for (const s of [-1, 1]) b.box("rose", [0.09, 0.06, 0.09], [tx, 0.83, tz + s * 0.14], { solid: false });

  // A pot. The plant is expected.
  b.cylinder("terracotta", 0.34, 0.7, [8.5, 0, -13.8], { top: 0.46 });
  b.cylinder("trunk", 0.43, 0.01, [8.5, 0.69, -13.8], { solid: false });

  // History, framed.
  history.forEach((_, i) => {
    const z = historyZ(i);
    b.box("walnut", [0.06, 1.3, 1.02], [HQ.lobby - 0.03, 1.25, z], { solid: false });
    b.box("bone", [0.02, 1.16, 0.88], [HQ.lobby - 0.065, 1.32, z], { solid: false });
  });

  // The archive.
  const { x0, x1, z0, z1, h } = ARCHIVE;
  const ax = (x0 + x1) / 2;
  const az = (z0 + z1) / 2;
  b.box("walnut", [x1 - x0, 0.02, z1 - z0], [ax, 0, az], { solid: false });
  b.box("slate", [x1 - x0, 0.2, z1 - z0], [ax, h, az]);
  b.box("slate", [x1 - x0, h, 0.3], [ax, 0, z1 + 0.15]);
  for (let i = 0; i < 7; i++) {
    const z = z1 - 0.5 - i * 0.82;
    b.box("ink", [0.62, 1.5, 0.76], [x1 - 0.33, 0, z]);
    for (let d = 0; d < 4; d++) {
      b.box("slate", [0.02, 0.32, 0.68], [x1 - 0.65, 0.07 + d * 0.36, z], { solid: false });
      b.box("brass", [0.03, 0.025, 0.14], [x1 - 0.67, 0.24 + d * 0.36, z], { solid: false });
    }
  }
  const [rx, , rz] = REPORT;
  b.box("walnut", [1.5, 0.05, 0.8], [rx, 0.75, rz]);
  for (const s of [-1, 1]) b.box("walnut", [0.06, 0.75, 0.7], [rx + s * 0.66, 0, rz]);
  b.box("bone", [0.3, 0.012, 0.42], [rx, 0.8, rz + 0.1], { solid: false });
  b.cylinder("brass", 0.09, 0.02, [rx - 0.5, 0.8, rz - 0.15], { segments: 24, solid: false });
  b.cylinder("brass", 0.012, 0.42, [rx - 0.5, 0.8, rz - 0.15], { segments: 10, solid: false });

  return b.finish();
}

function historyZ(i: number) {
  return -13.9 - i * 1.85;
}

/** Two leaves that always swing away from whoever opens them. */
function Doors() {
  const open = useGame((s) => s.doorsOpen);
  const leaves = useRef<(RapierRigidBody | null)[]>([]);
  const swing = useRef({ angle: 0, side: 1 });
  const q = useMemo(() => ({ q: new Quaternion(), up: new Vector3(0, 1, 0) }), []);

  useEffect(() => {
    if (open) swing.current.side = player.position.z > HQ.door ? 1 : -1;
    const tween = gsap.to(swing.current, {
      angle: open ? 1.75 * swing.current.side : 0,
      duration: open ? 1.1 : 1.3,
      ease: "power2.inOut",
    });
    return () => void tween.kill();
  }, [open]);

  useBeforePhysicsStep(() => {
    leaves.current.forEach((leaf, i) => {
      q.q.setFromAxisAngle(q.up, (i === 0 ? 1 : -1) * swing.current.angle);
      leaf?.setNextKinematicRotation(q.q);
    });
  });

  useInteractable({
    id: "doors",
    name: I.doors.name,
    interactionLabel: open ? I.doors.close : I.doors.open,
    interactionDistance: I.doors.distance,
    position: [0, 1.3, HQ.door],
    // Never close the doors on somebody standing in their path.
    canInteract: () => {
      if (!open) return true;
      const depth = (HQ.door - player.position.z) * swing.current.side;
      return !(Math.abs(player.position.x) < 2.1 && depth > -0.6 && depth < 2);
    },
    interact: () => useGame.setState((s) => ({ doorsOpen: !s.doorsOpen })),
  });

  return (
    <>
      {[-1, 1].map((s, i) => (
        <RigidBody
          key={s}
          ref={(b) => void (leaves.current[i] = b)}
          type="kinematicPosition"
          colliders={false}
          position={[s * 1.49, 0, HQ.door]}
        >
          <CuboidCollider args={[0.74, 1.63, 0.05]} position={[-s * 0.745, 1.64, 0]} />
          <mesh material={mat("ultramarine")} position={[-s * 0.745, 1.64, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.47, 3.26, 0.09]} />
          </mesh>
          {[-1, 1].map((f) => (
            <mesh key={f} material={mat("brass")} position={[-s * 1.28, 1.2, f * 0.07]} rotation-x={SIDE} castShadow>
              <cylinderGeometry args={[0.13, 0.13, 0.06, 32]} />
            </mesh>
          ))}
        </RigidBody>
      ))}
    </>
  );
}

/** The founder, the mechanism behind them, and the wall that isn't one. */
function Secret() {
  const straight = useGame((s) => s.frameStraight);
  const frame = useRef<Group>(null);
  const panel = useRef<RapierRigidBody>(null);
  const drop = useRef({ y: 0 });

  useEffect(() => {
    if (!straight || !frame.current) return;
    const t = gsap.timeline();
    t.to(frame.current.rotation, { x: 0, duration: 0.7, ease: "power2.inOut" });
    t.to(drop.current, { y: -SECRET.h - 1, duration: 3, ease: "power1.inOut" }, "+=0.45");
    return () => void t.kill();
  }, [straight]);

  useBeforePhysicsStep(() => {
    panel.current?.setNextKinematicTranslation({ x: WALL_X, y: drop.current.y, z: SECRET_Z });
  });

  useInteractable({
    id: "frame",
    name: I.frame.name,
    interactionLabel: I.frame.label,
    interactionDistance: I.frame.distance,
    position: [HQ.lobby, 1.9, CROOKED_Z],
    front: [-1, 0],
    canInteract: () => !straight,
    interact: () => useGame.setState({ frameStraight: true }),
  });

  return (
    <>
      <group ref={frame} position={[HQ.lobby - 0.04, 1.9, CROOKED_Z]} rotation-x={0.13}>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh material={mat("brass")} position={[0, s * 0.68, 0]} castShadow>
              <boxGeometry args={[0.08, 0.1, 1.16]} />
            </mesh>
            <mesh material={mat("brass")} position={[0, 0, s * 0.53]} castShadow>
              <boxGeometry args={[0.08, 1.4, 0.1]} />
            </mesh>
          </group>
        ))}
      </group>
      <RigidBody ref={panel} type="kinematicPosition" colliders={false} position={[WALL_X, 0, SECRET_Z]}>
        <CuboidCollider args={[0.18, SECRET.h / 2, SECRET.w / 2 - 0.005]} position={[0, SECRET.h / 2, 0]} />
        <mesh material={mat("plaster")} position={[0, SECRET.h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.38, SECRET.h - 0.015, SECRET.w - 0.02]} />
        </mesh>
      </RigidBody>
    </>
  );
}

const STAFF = { coat: "#c9635d", legs: "#3a3350", skin: "#e2c3a4", hair: "#3b2a2f", shoe: "#272b52", bun: true };

function Receptionist() {
  const [x, , z] = RECEPTIONIST;
  useInteractable({
    id: "receptionist",
    name: I.receptionist.name,
    interactionLabel: I.receptionist.label,
    interactionDistance: I.receptionist.distance,
    position: [x, 1.2, z],
    front: [0, 1],
    canInteract: () => true,
    interact: () => {
      rig.focus = new Vector3(x, 1.5, z);
      talkTo("receptionist");
    },
  });
  return (
    <>
      <group position={RECEPTIONIST}>
        <Figure
          look={STAFF}
          attention={() => {
            const dx = player.position.x - x;
            const dz = player.position.z - z;
            return Math.hypot(dx, dz) < 16 ? Math.atan2(dx, Math.max(dz, 0.2)) : 0;
          }}
        />
      </group>
      <CuboidCollider args={[0.25, 0.85, 0.2]} position={[x, 0.85, z]} />
    </>
  );
}

function Chair({ at, index }: { at: [number, number, number]; index: number }) {
  useInteractable({
    id: "chair-" + index,
    name: I.chair.name,
    interactionLabel: I.chair.label,
    interactionDistance: I.chair.distance,
    position: [at[0], 0.5, at[2]],
    canInteract: () => true,
    interact: () => sit({ position: [at[0] + 0.06, -0.39, at[2]], yaw: MathUtils.degToRad(90) }),
  });
  return null;
}

/** Small interior things, drawn only once the visitor is close enough to see them. */
function Indoors({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = player.position.z < HQ.door + 18;
  });
  return <group ref={group}>{children}</group>;
}

export function Headquarters() {
  const structure = useMemo(build, []);
  const [dx, , dz] = DIRECTORY;
  const [tx, , tz] = PHONE;
  const [rx, , rz] = REPORT;

  useInteractable({
    id: "directory",
    name: I.directory.name,
    interactionLabel: I.directory.label,
    interactionDistance: I.directory.distance,
    position: [dx, 1.4, dz],
    front: [0, 1],
    canInteract: () => true,
    interact: () => read("directory"),
  });
  useInteractable({
    id: "telephone",
    name: I.telephone.name,
    interactionLabel: I.telephone.label,
    interactionDistance: I.telephone.distance,
    position: [tx, 0.9, tz],
    canInteract: () => true,
    interact: () => {
      rig.focus = new Vector3(tx, 0.95, tz);
      talkTo("telephone");
    },
  });
  useInteractable({
    id: "elevator",
    name: I.elevator.name,
    interactionLabel: I.elevator.label,
    interactionDistance: I.elevator.distance,
    position: [-HQ.lobby, 1.2, ELEVATOR_Z],
    front: [1, 0],
    canInteract: () => true,
    interact: () => {
      rig.focus = new Vector3(-WALL_X, 1.5, ELEVATOR_Z);
      talkTo("elevator");
    },
  });
  useInteractable({
    id: "report",
    name: I.report.name,
    interactionLabel: I.report.label,
    interactionDistance: I.report.distance,
    position: [rx, 0.9, rz],
    canInteract: () => player.position.x > ARCHIVE.x0,
    interact: () => read("report"),
  });

  return (
    <>
      <Structure of={structure} />
      <Doors />
      <Secret />
      <Indoors>
        <Receptionist />
      </Indoors>
      {CHAIRS.map((at, i) => (
        <Chair key={i} at={at} index={i} />
      ))}

      <Sign position={[0, 8.45, HQ.front + 0.42]} size={1.25} spacing={0.42} align="center" anchorY="middle" color="#f3e3cb" medium>
        NOTHING
      </Sign>
      <Indoors>
      <Sign position={[0, 5.7, HQ.back + 0.12]} size={1.9} spacing={0.06} align="center" anchorY="middle" medium>
        NOTHING™
      </Sign>
      <Sign position={[0, 4.35, HQ.back + 0.12]} size={0.3} align="center" anchorY="middle">
        Established 1974. Unchanged since.
      </Sign>

      <Sign position={[dx - 0.58, 2.08, dz + 0.09]} size={0.15} color="#f3e3cb" medium>
        Directory
      </Sign>
      {["Headquarters", "Doing Nothing", "Research", "Products", "Recreation"].map((t, i) => (
        <group key={t}>
          <Sign position={[dx - 0.58, 1.72 - i * 0.2, dz + 0.09]} size={0.088} color="#f3e3cb">
            {t}
          </Sign>
          <Sign position={[dx + 0.58, 1.72 - i * 0.2, dz + 0.09]} size={0.088} color="#d99a35" align="right">
            {i ? "Closed" : "Here"}
          </Sign>
        </group>
      ))}

      {history.map((h, i) => (
        <group key={h.year} position={[HQ.lobby - 0.08, 0, historyZ(i)]} rotation-y={-SIDE}>
          <Sign position={[0, 2.12, 0]} size={0.24} align="center" medium>
            {h.year}
          </Sign>
          <Sign position={[0, 1.74, 0]} size={0.075} width={0.7} align="center">
            {h.text}
          </Sign>
        </group>
      ))}
      <Sign position={[HQ.lobby - 0.01, 1.06, CROOKED_Z]} rotationY={-SIDE} size={0.07} align="center">
        The founder, at work
      </Sign>
      </Indoors>

      <mesh position={[rx - 0.5, 1.27, rz - 0.15]}>
        <coneGeometry args={[0.16, 0.16, 28, 1, true]} />
        <meshStandardMaterial color="#d99a35" emissive="#ffb45a" emissiveIntensity={1.6} side={2} />
      </mesh>
      <pointLight position={[rx - 0.45, 1.12, rz - 0.1]} color="#ffbe78" intensity={5} distance={7} decay={1.8} />
      <pointLight position={[0, 5.5, -18]} color="#ffdcb0" intensity={26} distance={17} decay={1.7} />
    </>
  );
}
