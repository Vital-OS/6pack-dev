// Galerie-Ansicht: Übungen als Kacheln; Clips zeigen ihren Startframe und
// spielen bei Tipp/Klick den Dauer-Loop ab. Titel-Klick öffnet die Liste an
// der Übung — dort sitzen Inspector und Editor.
import { useEffect, useRef, useState } from 'react';
import { videoUrl } from './cloud.js';
import { problem } from './store.js';

function GalleryCard({ id, record, name, badge, selected, onOpen }) {
  const [state, setState] = useState({ url: '', error: '' });
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef(null);
  useEffect(() => {
    if (!record) return undefined;
    let active = true;
    videoUrl(record).then(url => {
      if (!active) return;
      setState({ url, error: '' });
    }, error => {
      if (active) setState({ url: '', error: problem(error) });
    });
    return () => { active = false; };
  }, [record?.id, record?.storagePath, record?.sizeBytes, record?.updatedAt, record?.createdAt]);
  if (!record) {
    return <figure className="tile" data-empty="true" data-selected={selected}>
      <div className="tile-media" aria-hidden="true" />
      <figcaption>
        <button type="button" className="tile-title" onClick={() => onOpen(id)}>{name}</button>
        <small>Noch kein Clip</small>
      </figcaption>
    </figure>;
  }
  const clip = Number.isFinite(record.clipStart) && Number.isFinite(record.clipEnd) && record.clipEnd > record.clipStart
    ? { start: record.clipStart, end: record.clipEnd }
    : null;
  // Media-Fragment: Browser zeigen mit preload="metadata" den Frame an dieser Position.
  const poster = `${state.url}#t=${clip ? clip.start : 0.1}`;
  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (playing) video.pause();
    else { video.muted = true; video.play().catch(() => {}); }
  }
  return <figure className="tile" data-selected={selected}>
    <button type="button" className="tile-media" onClick={toggle}
      aria-label={playing ? `${name}: Loop pausieren` : `${name}: Loop abspielen`}>
      {state.url
        ? <video ref={videoRef} src={poster} muted playsInline preload="metadata"
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onTimeUpdate={event => {
              if (clip && event.currentTarget.currentTime >= clip.end) event.currentTarget.currentTime = clip.start;
            }}
            onError={() => setState({ url: '', error: 'Vorschau nicht ladbar' })} />
        : <span className="tile-pending">{state.error || 'Vorschau lädt …'}</span>}
    </button>
    <figcaption>
      <button type="button" className="tile-title" onClick={() => onOpen(id)}>{name}</button>
      {badge}
      <small>{Number(record.duration || 0).toFixed(1)} s · {(Number(record.sizeBytes || 0) / 1048576).toFixed(1)} MiB</small>
    </figcaption>
  </figure>;
}

export default function GalleryView({ rows, nameOf, statusBadge, selectedId, onOpen }) {
  const uniqueRows = new Map(rows.map(row => [row.id, row]));
  const tiles = [...uniqueRows.values()].sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id)));
  return <section aria-label="Galerie" className="gallery">
    {tiles.map(({ id, record }) => <GalleryCard key={id} id={id} record={record} name={nameOf(id)}
      badge={statusBadge(record)} selected={id === selectedId} onOpen={onOpen} />)}
  </section>;
}
