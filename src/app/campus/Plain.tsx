import { documents, history } from "@/content/documents";

/** The company without the campus, for browsers that cannot draw it. */
export function Plain() {
  return (
    <main className="plain">
      <h1>NOTHING™</h1>
      <p>
        This site is a place you walk around in, and this browser can’t draw it. Turning on hardware acceleration or
        trying a current version of Chrome, Firefox or Safari usually helps.
      </p>
      <h2>In the meantime, our history</h2>
      <dl>
        {history.map((h) => (
          <div key={h.year}>
            <dt>{h.year}</dt>
            <dd>{h.text}</dd>
          </div>
        ))}
      </dl>
      <p>{documents.directory.footer}</p>
    </main>
  );
}
