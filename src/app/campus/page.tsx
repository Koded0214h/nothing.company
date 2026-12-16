"use client";
import "./campus.css";
import dynamic from "next/dynamic";

const Experience = dynamic(() => import("./Experience"), {
  ssr: false,
  loading: () => (
    <div className="interface">
      <section className="entry">
        <h1>
          NOTHING<sup>™</sup>
        </h1>
        <div className="entry-foot">
          <p>The campus is open today. Nothing is scheduled.</p>
          <button className="primary" disabled>
            Preparing nothing
          </button>
        </div>
      </section>
    </div>
  ),
});

export default function Page() {
  return <Experience />;
}
