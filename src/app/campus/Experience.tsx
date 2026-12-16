"use client";
import { Canvas } from "@react-three/fiber";
import { Component, Suspense, useState, type ReactNode } from "react";
import { NeutralToneMapping, PCFShadowMap } from "three";
import { restore, useGame } from "@/state/game";
import Interface from "@/ui/Interface";
import World from "@/world/World";
import { Plain } from "./Plain";

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <Plain /> : this.props.children;
  }
}

function canRender() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

export default function Experience() {
  const [supported] = useState(() => {
    restore();
    return canRender();
  });
  // Nothing moves while paused, so draw only when a setting changes.
  const paused = useGame((s) => s.mode === "paused");
  if (!supported) return <Plain />;
  return (
    <Guard>
      <Canvas
        className="stage"
        frameloop={paused ? "demand" : "always"}
        shadows={{ type: PCFShadowMap }}
        camera={{ fov: 58, near: 0.08, far: 900 }}
        gl={{ antialias: true, powerPreference: "high-performance", toneMapping: NeutralToneMapping, toneMappingExposure: 1 }}
      >
        <Suspense fallback={null}>
          <World />
        </Suspense>
      </Canvas>
      <Interface />
    </Guard>
  );
}
