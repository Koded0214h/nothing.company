"use client";
import dynamic from "next/dynamic";
import "./film.css";

const Film = dynamic(() => import("@/film/Film"), { ssr: false });

export default function Page() {
  return <Film />;
}
