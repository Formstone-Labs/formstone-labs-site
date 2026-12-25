import { projects, studio } from "@/lib/content";

/** Projects, about and contact. Pass `onWalk` and `onEnter` to offer a trip to each house. */
export function Directory({ onWalk, onEnter }: { onWalk?: (id: string) => void; onEnter?: (id: string) => void }) {
  return (
    <>
      <ul className="listing">
        {projects.map((p) => (
          <li key={p.id}>
            <h2>{p.name}</h2>
            <p className="status">{p.status}</p>
            <p>{p.description}</p>
            {p.link && (
              <p>
                <a href={p.link.href}>{p.link.label}</a>
              </p>
            )}
            {onWalk && onEnter && (
              <div className="actions">
                <button type="button" className="button" onClick={() => onEnter(p.id)}>
                  Go inside
                </button>
                <button type="button" className="button quiet" onClick={() => onWalk(p.id)}>
                  Walk me there
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <h2>About</h2>
      <p>{studio.about}</p>
      <p>
        <a href={studio.founderUrl}>More about Nathaniel</a>
      </p>
      <h2>Contact</h2>
      <p>
        <a href={`mailto:${studio.email}`}>{studio.email}</a>
      </p>
    </>
  );
}
