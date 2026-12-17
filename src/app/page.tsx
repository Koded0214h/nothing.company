"use client";
import dynamic from "next/dynamic";
import { Loading } from "@/film/Loading";
import "./film.css";

const Film = dynamic(() => import("@/film/Film"), {
  ssr: false,
  loading: () => (
    <div className="titles">
      <header>
        <span className="name">NOTHING™</span>
      </header>
      <Loading />
    </div>
  ),
});

export default function Page() {
  return <Film />;
}
