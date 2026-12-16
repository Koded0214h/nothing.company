"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Group, LatheGeometry, MathUtils, MeshBasicMaterial, Vector2, type Material } from "three";
import { paint } from "./materials";

export type Motion = { speed: number; grounded: boolean; seated: boolean };
export type Look = { coat: string; legs: string; skin: string; hair: string; shoe: string; hat?: string; bun?: boolean };

const lathe = (points: [number, number][]) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 28);
const TORSO = lathe([[0.001, -0.02], [0.15, 0], [0.152, 0.12], [0.175, 0.3], [0.178, 0.4], [0.15, 0.48], [0.07, 0.54], [0.05, 0.56], [0.001, 0.56]]);
const SKIRT = lathe([[0.15, 0.03], [0.168, -0.08], [0.2, -0.26], [0.215, -0.4], [0.205, -0.4], [0.16, -0.2], [0.14, 0]]);

/**
 * A mannequin after de Chirico: no face, good posture. Animated in code from
 * speed alone, so any character can share it. Faces +Z.
 */
export function Figure({
  look,
  motion,
  attention,
  ghost = false,
}: {
  look: Look;
  motion?: () => Motion;
  /** Extra head turn in radians, for characters that watch the visitor. */
  attention?: () => number;
  /** Casts a shadow without being there. */
  ghost?: boolean;
}) {
  const r = useRef<Record<string, Group | null>>({});
  const ref = (name: string) => (g: Group | null) => void (r.current[name] = g);
  const s = useRef({ phase: 0, stride: 0, run: 0, air: 0, sit: 0, head: 0 });

  const m = useMemo(() => {
    if (ghost) {
      const none = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      return { coat: none, legs: none, skin: none, hair: none, shoe: none, hat: none } as Record<string, Material>;
    }
    const p = (c: string, rough = 0.8) => paint(c, { grain: 0, rough });
    return {
      coat: p(look.coat),
      legs: p(look.legs),
      skin: p(look.skin, 0.65),
      hair: p(look.hair, 0.55),
      shoe: p(look.shoe, 0.4),
      hat: p(look.hat ?? look.hair),
    } as Record<string, Material>;
  }, [ghost, look]);

  useFrame(({ clock }, rawDt) => {
    if (ghost) return;
    const dt = Math.min(rawDt, 0.1);
    const g = r.current;
    const q = s.current;
    const now = motion?.() ?? { speed: 0, grounded: true, seated: false };
    const to = (rate: number) => 1 - Math.exp(-rate * dt);
    q.stride += (MathUtils.clamp(now.speed / 3.3, 0, 1) - q.stride) * to(10);
    q.run += (MathUtils.clamp((now.speed - 3.6) / 3, 0, 1) - q.run) * to(8);
    q.air += ((now.grounded || now.seated ? 0 : 1) - q.air) * to(now.grounded ? 16 : 9);
    q.sit += ((now.seated ? 1 : 0) - q.sit) * to(8);
    q.phase += dt * now.speed * MathUtils.lerp(2.35, 1.62, q.run);

    const { phase, stride, run, air, sit } = q;
    const walk = stride * (1 - air) * (1 - sit);
    const breathe = Math.sin(clock.elapsedTime * 1.5);
    const swing = MathUtils.lerp(0.52, 0.95, run) * walk;

    for (const side of [-1, 1]) {
      const k = side < 0 ? "L" : "R";
      const p = phase + (side < 0 ? 0 : Math.PI);
      const leg = -Math.sin(p) * swing - run * walk * 0.12;
      const knee = (Math.max(0, Math.cos(p + 0.35)) * MathUtils.lerp(0.75, 1.5, run) + 0.06) * walk;
      g["leg" + k]!.rotation.x = MathUtils.lerp(leg - air * (side < 0 ? 0.75 : 0.1), -1.5, sit);
      g["knee" + k]!.rotation.x = MathUtils.lerp(knee + air * (side < 0 ? 1.05 : 0.5), 1.5, sit);
      const arm = g["arm" + k]!;
      arm.rotation.x = Math.sin(p) * swing * 0.85 - air * 0.4 - sit * 0.55;
      arm.rotation.z = side * (0.09 + run * walk * 0.08 + air * 0.45 + breathe * 0.008);
      g["elbow" + k]!.rotation.x = -(0.14 + walk * 0.16 + run * walk * 1.15 + air * 0.4 + sit * 0.75);
    }
    g.hips!.position.y = 0.92 + Math.abs(Math.sin(phase)) * MathUtils.lerp(0.028, 0.06, run) * walk - 0.02 * walk;
    g.hips!.rotation.y = Math.sin(phase) * 0.09 * walk;
    g.torso!.rotation.x = run * walk * 0.2 + walk * 0.03 - sit * 0.04 + air * 0.08;
    g.torso!.rotation.y = -Math.sin(phase) * 0.17 * walk;
    g.torso!.scale.y = 1 + breathe * 0.005;
    // The coat opens with the stride so the legs never cut through it.
    g.skirt!.scale.set(1.05, 1 - sit * 0.75, 0.8 + swing * 0.75 + air * 0.35);
    q.head += (MathUtils.clamp(attention?.() ?? 0, -1.1, 1.1) - q.head) * to(4);
    g.head!.rotation.y = q.head + Math.sin(phase) * 0.06 * walk + Math.sin(clock.elapsedTime * 0.4) * 0.05 * (1 - walk);
    g.head!.rotation.x = -run * walk * 0.12 + Math.sin(clock.elapsedTime * 0.31) * 0.02;
  });

  const shade = { castShadow: true, receiveShadow: !ghost };
  return (
    <group ref={ref("hips")} position-y={0.92}>
      {[-1, 1].map((side) => {
        const k = side < 0 ? "L" : "R";
        return (
          <group key={k} ref={ref("leg" + k)} position={[side * 0.085, 0, 0]}>
            <mesh {...shade} material={m.legs} position-y={-0.21}>
              <capsuleGeometry args={[0.072, 0.32, 6, 14]} />
            </mesh>
            <group ref={ref("knee" + k)} position-y={-0.44}>
              <mesh {...shade} material={m.legs} position-y={-0.2}>
                <capsuleGeometry args={[0.056, 0.32, 6, 14]} />
              </mesh>
              <mesh {...shade} material={m.shoe} position={[0, -0.435, 0.055]} rotation-x={Math.PI / 2} scale={[1, 1, 0.82]}>
                <capsuleGeometry args={[0.052, 0.13, 6, 14]} />
              </mesh>
            </group>
          </group>
        );
      })}
      <group ref={ref("skirt")} scale={[1.05, 1, 0.8]}>
        <mesh {...shade} material={m.coat} geometry={SKIRT} />
      </group>
      <group ref={ref("torso")}>
        <mesh {...shade} material={m.coat} geometry={TORSO} scale={[1.05, 1, 0.74]} />
        {[-1, 1].map((side) => {
          const k = side < 0 ? "L" : "R";
          return (
            <group key={k} ref={ref("arm" + k)} position={[side * 0.186, 0.425, 0]} rotation={ghost && side > 0 ? [-2.5, 0, 0.2] : [0, 0, side * 0.09]}>
              <mesh {...shade} material={m.coat} position-y={-0.12}>
                <capsuleGeometry args={[0.051, 0.22, 6, 14]} />
              </mesh>
              <group ref={ref("elbow" + k)} position-y={-0.27}>
                <mesh {...shade} material={m.coat} position-y={-0.11}>
                  <capsuleGeometry args={[0.043, 0.18, 6, 14]} />
                </mesh>
                <mesh {...shade} material={m.skin} position-y={-0.265} scale={[0.75, 1.25, 1]}>
                  <sphereGeometry args={[0.042, 14, 12]} />
                </mesh>
              </group>
            </group>
          );
        })}
        <mesh {...shade} material={m.skin} position-y={0.57}>
          <cylinderGeometry args={[0.046, 0.052, 0.12, 16]} />
        </mesh>
        <group ref={ref("head")} position-y={0.7}>
          <mesh {...shade} material={m.skin} scale={[0.1, 0.138, 0.116]}>
            <sphereGeometry args={[1, 28, 22]} />
          </mesh>
          <mesh {...shade} material={m.skin} position={[0, -0.01, 0.112]} rotation-x={-0.25} scale={[0.6, 1.5, 1]}>
            <sphereGeometry args={[0.017, 10, 8]} />
          </mesh>
          {look.hat ? (
            <>
              <mesh {...shade} material={m.hat} position-y={0.072}>
                <cylinderGeometry args={[0.215, 0.22, 0.014, 32]} />
              </mesh>
              <mesh {...shade} material={m.hat} position-y={0.118}>
                <cylinderGeometry args={[0.098, 0.114, 0.1, 28]} />
              </mesh>
            </>
          ) : (
            <mesh {...shade} material={m.hair} position={[0, 0.022, -0.016]} rotation-x={-0.5} scale={[0.112, 0.138, 0.126]}>
              <sphereGeometry args={[1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
            </mesh>
          )}
          {look.bun && (
            <mesh {...shade} material={m.hair} position={[0, 0.13, -0.085]}>
              <sphereGeometry args={[0.055, 18, 14]} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}
