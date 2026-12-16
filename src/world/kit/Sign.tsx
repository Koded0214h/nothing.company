"use client";
import { Text } from "@react-three/drei";
import type { ReactNode } from "react";

/** Lettering. The font is local: troika would otherwise fetch one from a CDN. */
export function Sign({
  children,
  position,
  rotationY = 0,
  size = 0.1,
  color = "#272b52",
  medium = false,
  spacing = 0,
  width,
  align = "left",
  anchorX = align,
  anchorY = "top",
  line = 1.35,
}: {
  children: ReactNode;
  position: [number, number, number];
  rotationY?: number;
  size?: number;
  color?: string;
  medium?: boolean;
  spacing?: number;
  width?: number;
  align?: "left" | "center" | "right";
  anchorX?: "left" | "center" | "right";
  anchorY?: "top" | "middle" | "bottom";
  line?: number;
}) {
  return (
    <Text
      font={medium ? "/fonts/jost-latin-500-normal.woff" : "/fonts/jost-latin-400-normal.woff"}
      position={position}
      rotation-y={rotationY}
      fontSize={size}
      color={color}
      letterSpacing={spacing}
      maxWidth={width}
      textAlign={align}
      anchorX={anchorX}
      anchorY={anchorY}
      lineHeight={line}
    >
      {children}
    </Text>
  );
}
