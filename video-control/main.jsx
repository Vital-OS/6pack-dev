import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RefreshCw, Video, ExternalLink, Check, Trash2, ChevronDown, ArrowRightLeft, X } from 'lucide-react';
import { loginEmail, loginGoogle, logoutPhotos } from '../photoAuth.js';
import { deleteExerciseVideo, moveExerciseVideo, uploadExerciseVideo } from '../exerciseVideoCloud.js';
import ExerciseVideoUpload from '../ExerciseVideoUpload.jsx';
import ProClipEditor from './ProClipEditor.jsx';
import ExerciseClipEditor from '../ExerciseClipEditor.jsx';
import { takeSharedVideo, registerWorker, useTouchLayout } from './pwa.js';
import { serverStatus } from './serverApi.js';
import { SIXPACK_VERIFIED_WORKOUTS } from '../sixpackData.generated.js';
import { setVideoStatus, setVideoClip, videoUrl } from './cloud.js';
import { useVideoLibrary, problem } from './store.js';
import { DOMAINS, activeDomain, nameIn } from './domains.js';
import { useHashRoute } from './router.js';
import GalleryView from './GalleryView.jsx';
import '../styles.css';
import './style.css';

const DAYS_PER_WEEK = 7;
const formatDate = value => value ? new Date(value).toLocaleString('de-AT') : 'Zeitstempel fehlt';

/** Programm-Tage in Reihenfolge, Übungen einmal pro Tag (Workout-Reihenfolge). */
const PROGRAM_DAYS = Object.keys(SIXPACK_VERIFIED_WORKOUTS)
  .map(Number)
  .sort((a, b) => a - b)
  .map(day => {
    const exerciseIds = [];
    const seen = new Set();
    for (const item of SIXPACK_VERIFIED_WORKOUTS[String(day)].items) {
      if (item.type !== 'exercise' || !item.exerciseId || seen.has(item.exerciseId)) continue;
      seen.add(item.exerciseId);
      exerciseIds.push(item.exerciseId);
    }
    return { day, week: Math.floor((day - 1) / DAYS_PER_WEEK) + 1, exerciseIds };
  });

function dayLabel(day, week) {
  return `Tag ${day} · Woche ${week}`;
}

function statusBadge(record) {
  if (!record) return <span className="badge missing">Kein Video</span>;
  if (!record.valid) return <span className="badge invalid">Ungültig</span>;
  if (record.status === 'approved') return <span className="badge approved">Freigegeben</span>;
  return <span className="badge">Ausstehend</span>;
}

/** Offen bei ausstehenden/ungültigen Clips. Zu ohne Videos oder nur Freigegebene. */
function dayDefaultOpen(rows) {
  return rows.some(row => row.record && (row.record.status === 'pending' || !row.record.valid));
}

// Kein <dialog>: ExerciseClipEditor portaled per createPortal nach document.body
// und wuerde hinter dem Top-Layer eines <dialog> verschwinden. Als fixed div mit
// z-index unter dem Editor (250) bleibt der Clip-Editor sichtbar.
function UploadDialog({ onClose, children }) {
  return <div className="upload-dialog" role="dialog" aria-modal="true" aria-label="Video hochladen oder ersetzen"
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="upload-dialog-card">
      <div className="upload-dialog-head">
        <h2>Video hochladen oder ersetzen</h2>
        <button type="button" aria-label="Schließen" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="upload-dialog-body">{children}</div>
    </div>
  </div>;
}

function InspectorSheet({ title, onClose, children }) {
  return <div className="inspector-sheet" role="dialog" aria-modal="true" aria-label={`Übung: ${title}`}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="inspector-sheet-card">
      <div className="inspector-sheet-head">
        <h2>{title}</h2>
        <button type="button" aria-label="Schließen" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="inspector-sheet-body">{children}</div>
    </div>
  </div>;
}

function movePhaseLabel(phase, ratio) {
  if (phase === 'reading') return 'Quelldatei wird gelesen …';
  if (phase === 'uploading') {
    const percent = Number.isFinite(ratio) ? Math.round(ratio * 100) : null;
    return percent == null ? 'Datei wird zur Zielübung kopiert …' : `Datei wird kopiert … ${percent} %`;
  }
  if (phase === 'saving') return 'Neue Zuordnung wird gespeichert …';
  if (phase === 'cleaning') return 'Alte Zuordnung wird entfernt …';
  return 'Verschieben läuft …';
}

function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function signIn(action) {
    setBusy(true); setError('');
    try { await action(); } catch (err) { setError(problem(err)); } finally { setBusy(false); }
  }
  return <section className="login">
    <h2>Mit deinem 6Pack-Konto anmelden</h2>
    <p>Du siehst dieselben Übungsvideos wie in der App. Änderungen werden direkt in Firebase gespeichert.</p>
    <button disabled={busy} className="primary" onClick={() => signIn(loginGoogle)}>Mit Google anmelden</button>
    <form onSubmit={event => {
      event.preventDefault(); const fields = new FormData(event.currentTarget);
      signIn(() => loginEmail(fields.get('email'), fields.get('password')));
    }}>
      <label>E-Mail<input name="email" type="email" autoComplete="username" required /></label>
      <label>Passwort<input name="password" type="password" autoComplete="current-password" required /></label>
      <button disabled={busy} type="submit">{busy ? 'Anmeldung läuft …' : 'Mit E-Mail anmelden'}</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
  </section>;
}

function Inspector({ record, user, teamManager, Editor, freeTargets, hasVideo, onMoved, onFlash, nameOf }) {
  const [attempt, setAttempt] = useState(0);
  const [media, setMedia] = useState({ phase: 'loading', url: '', error: '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState('');
  const [moveProgress, setMoveProgress] = useState(null);
  const [moveError, setMoveError] = useState('');
  const [trim, setTrim] = useState(null);
  const [trimError, setTrimError] = useState('');
  const [trimStatus, setTrimStatus] = useState('');
  const mine = user.uid === record.uploaderUid;
  useEffect(() => {
    let active = true;
    setMedia({ phase: 'loading', url: '', error: '' });
    const timer = setTimeout(() => {
      if (active) setMedia({ phase: 'error', url: '', error: 'Storage antwortet noch nicht. Verbindung prüfen und erneut laden.' });
    }, 20000);
    videoUrl(record).then(url => {
      if (active) setMedia({ phase: 'ready', url, error: '' });
    }, error => {
      if (active) setMedia({ phase: 'error', url: '', error: problem(error) });
    }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); };
  }, [record.id, record.storagePath, record.valid, record.sizeBytes, record.duration, attempt]);
  async function change(action, success) {
    setBusy(true); setNotice('');
    try { await action(); setNotice(success); } catch (error) { setNotice(problem(error)); } finally { setBusy(false); }
  }
  return <aside className="inspector" aria-label="Videodetails">
    <h2>{nameOf(record.id)}</h2>
    <p className="muted">{record.id}</p>
    {media.phase === 'loading' && <div className="preview-placeholder" role="status">Videodatei wird geprüft …</div>}
    {media.url && <video key={`${media.url}:${record.clipStart}:${record.clipEnd}`} src={media.url} controls muted playsInline preload="metadata"
      onLoadedMetadata={event => {
        const video = event.currentTarget;
        if (Number.isFinite(record.clipStart)) video.currentTime = record.clipStart;
        setMedia(current => ({ ...current, error: '' }));
      }}
      onTimeUpdate={event => {
        if (Number.isFinite(record.clipEnd) && event.currentTarget.currentTime >= record.clipEnd) event.currentTarget.pause();
      }}
      onError={event => setMedia(current => ({ ...current, error: `Der Player kann das Video nicht laden (Medienfehler ${event.currentTarget.error?.code || 'unbekannt'}). Datei-Link separat testen.` }))} />}
    {media.error && <p role="alert" className="error">{media.error}</p>}
    <div className="actions">
      <button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={15} /> Datei erneut prüfen</button>
      {media.url && <a className="button" href={media.url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Datei öffnen</a>}
    </div>
    <dl>
      <dt>Zuordnung</dt><dd className={record.valid ? '' : 'error'}>{record.valid ? 'Vom App-Client lesbar' : 'Ungültiger Datensatz'}</dd>
      <dt>Status</dt><dd>{record.status || 'Fehlt'}</dd>
      <dt>Sichtbarkeit</dt><dd>Angemeldete Konten; auch bei „pending“</dd>
      <dt>Dauer / Größe</dt><dd>{Number(record.duration || 0).toFixed(2)} s · {(Number(record.sizeBytes || 0) / 1048576).toFixed(1)} MiB</dd>
      <dt>Format</dt><dd>{record.contentType || 'Unbekannt'}</dd>
      <dt>Hochgeladen</dt><dd>{formatDate(record.createdAt)}</dd>
      <dt>Konto</dt><dd>{record.uploaderUid}{mine ? ' (du)' : ''}</dd>
      <dt>Storage-Pfad</dt><dd>{record.storagePath || 'Fehlt'}</dd>
      {record.clipStart != null && <><dt>Abspielbereich</dt><dd>{record.clipStart} – {record.clipEnd} s</dd></>}
    </dl>
    {(mine || teamManager) && record.valid && <div className="actions">
      <button disabled={busy} className="primary" onClick={() => change(() => setVideoStatus(record.id, record.status === 'approved' ? 'pending' : 'approved'), 'Status gespeichert.')}>
        <Check size={15} />{record.status === 'approved' ? 'Auf ausstehend setzen' : 'Freigeben'}
      </button>
      {mine && media.url && <button disabled={busy} onClick={() => {
        setTrimError(''); setTrimStatus(''); setTrim({ start: record.clipStart ?? 0, end: record.clipEnd ?? record.duration });
      }}>Ausschnitt bearbeiten</button>}
      {mine && <button disabled={busy} onClick={() => {
        setConfirmDelete(false); setMoveOpen(value => !value); setMoveTarget(''); setMoveProgress(null); setMoveError('');
      }}><ArrowRightLeft size={15} /> Verschieben …</button>}
      {mine && <button disabled={busy} onClick={() => {
        setMoveOpen(false); setConfirmDelete(value => !value);
      }}><Trash2 size={15} /> Entfernen …</button>}
    </div>}
    {trim && <Editor url={media.url} duration={record.duration} start={trim.start} end={trim.end}
      exerciseName={nameOf(record.id)} submitLabel="Ausschnitt speichern" busy={busy} error={trimError}
      status={trimStatus || 'Die gekürzte Datei ersetzt das bisherige Video. Entfernte Teile werden gelöscht.'} onChange={setTrim}
      onCancel={() => { if (!busy) setTrim(null); }} onUpload={async () => {
        setBusy(true); setTrimError('');
        try { await setVideoClip(record, trim.start, trim.end, { onProgress: setTrimStatus }); setAttempt(value => value + 1); setTrim(null); setNotice('Gekürzte Videodatei gespeichert. Entfernte Teile sind gelöscht; Freigabe erneut prüfen.'); }
        catch (error) { setTrimError(problem(error)); } finally { setBusy(false); }
      }} />}
    {moveOpen && <div className="confirmation move" aria-busy={busy || undefined}>
      <p>Video einer anderen Übung zuordnen. Quelle wird geleert; Status und Ausschnitt bleiben. Hat die Zielübung schon ein Video, wird dieses ersetzt.</p>
      <label>Zielübung<select value={moveTarget} onChange={event => {
        setMoveTarget(event.target.value); setMoveError('');
      }} disabled={busy}>
        <option value="">Übung wählen …</option>
        {freeTargets.map(({ day, week, exerciseIds }) => <optgroup key={day} label={dayLabel(day, week)}>
          {exerciseIds.map(id => <option key={`${day}:${id}`} value={id}>{nameOf(id)}{hasVideo?.(id) ? ' · ersetzt vorhandenes Video' : ''}</option>)}
        </optgroup>)}
      </select></label>
      {moveTarget && <p className="move-preview" role="status">
        <span>{nameOf(record.id)}</span>
        <ArrowRightLeft size={14} aria-hidden />
        <span>{nameOf(moveTarget)}{hasVideo?.(moveTarget) ? ' (überschreibt)' : ''}</span>
      </p>}
      {!freeTargets.length && <p className="muted small">Keine andere Übung verfügbar.</p>}
      {busy && moveProgress && <div className="move-progress" role="status">
        <p>{movePhaseLabel(moveProgress.phase, moveProgress.ratio)}</p>
        {moveProgress.phase === 'uploading' && Number.isFinite(moveProgress.ratio) && (
          <progress max={1} value={Math.max(0, Math.min(1, moveProgress.ratio))} />
        )}
      </div>}
      {moveError && <p role="alert" className="error">{moveError}</p>}
      <button className="primary" disabled={busy || !moveTarget} onClick={async () => {
        setBusy(true); setMoveError(''); setNotice(''); setMoveProgress({ phase: 'reading', ratio: null });
        try {
          await moveExerciseVideo(record.id, moveTarget, {
            onProgress: progress => setMoveProgress(progress),
          });
          const toId = moveTarget;
          const text = `Video verschoben: ${nameOf(record.id)} → ${nameOf(toId)}`;
          setMoveOpen(false); setMoveProgress(null);
          onFlash?.({ kind: 'ok', text });
          onMoved?.(toId);
        } catch (error) {
          setMoveError(problem(error));
          setMoveProgress(null);
        } finally {
          setBusy(false);
        }
      }}>{busy ? 'Verschiebe …' : 'Jetzt verschieben'}</button>
      <button disabled={busy} onClick={() => { setMoveOpen(false); setMoveError(''); setMoveProgress(null); }}>Abbrechen</button>
    </div>}
    {confirmDelete && <div className="confirmation">
      <p>Dein Video und die Zuordnung zu dieser Übung entfernen? Danach läuft wieder das Standardvideo.</p>
      <button className="danger" disabled={busy} onClick={() => change(() => deleteExerciseVideo(record.id), 'Video entfernt.')}>Video endgültig entfernen</button>
      <button disabled={busy} onClick={() => setConfirmDelete(false)}>Behalten</button>
    </div>}
    {notice && <p role="status">{notice}</p>}
    <p className="muted small">Freigeben ändert den Prüfstatus. Es behebt keine Lade- oder Verbindungsfehler auf anderen Geräten.</p>
  </aside>;
}

function matchesFilters(id, record, query, filter, userUid, nameOf) {
  const haystack = `${nameOf(id)} ${id} ${record?.uploaderUid || ''}`.toLowerCase();
  if (!haystack.includes(query.toLowerCase())) return false;
  if (filter === 'all') return true;
  if (filter === 'missing') return !record;
  if (!record) return false;
  if (filter === 'invalid') return !record.valid;
  if (filter === 'mine') return record.uploaderUid === userUid;
  return record.status === filter;
}

export function VideoControlPanel() {
  const { session, teamManager, records, loading, fromCache, error, retry, refresh } = useVideoLibrary();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [dayFilter, setDayFilter] = useState('all');
  const [dayOpen, setDayOpen] = useState({});
  const [selected, setSelected] = useState('hands_back_tucks');
  const [uploadId, setUploadId] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [sheetFor, setSheetFor] = useState('');
  const [source, setSource] = useState(null);
  const [shared, setShared] = useState(null);
  const [flash, setFlash] = useState(null);
  const [server, setServer] = useState(null);
  const [domainId, setDomainId] = useState(() => new URLSearchParams(globalThis.location?.search || '').get('domain') || 'sixpack');
  const domain = activeDomain(domainId);
  const nameOf = id => nameIn(domain, id);
  const [view, setView] = useHashRoute('list');
  const touch = useTouchLayout();
  const Editor = touch ? ExerciseClipEditor : ProClipEditor;
  useEffect(() => { takeSharedVideo().then(file => { if (file) setShared(file); }).catch(() => {}); }, []);
  useEffect(() => {
    let active = true;
    serverStatus().then(value => { if (active) setServer(value); }).catch(() => {});
    return () => { active = false; };
  }, [retry]);
  // Kontrollzustände zurücksetzen, wenn die Session wechselt (An-/Abmeldung).
  useEffect(() => {
    setSource(null); setUploadId(''); setDayOpen({}); setFlash(null);
  }, [session.user]);
  useEffect(() => {
    if (!session.user || !shared) return;
    setSource({ file: shared });
    openUpload(uploadId || selected, true);
  }, [session.user, shared]);

  const byId = new Map(records.map(item => [item.id, item]));
  const daySections = PROGRAM_DAYS
    .filter(section => dayFilter === 'all' || section.day === Number(dayFilter))
    .map(section => ({
      ...section,
      rows: section.exerciseIds
        .filter(id => matchesFilters(id, byId.get(id), query, filter, session.user?.uid, nameOf))
        .map(id => ({ id, record: byId.get(id) || null })),
    }))
    .filter(section => section.rows.length > 0);

  const visibleIds = daySections.flatMap(section => section.rows.map(row => row.id));
  const nextMissing = PROGRAM_DAYS.flatMap(section => section.exerciseIds).find(id => !byId.has(id)) || '';
  const selectedId = visibleIds.includes(selected) ? selected : visibleIds[0] || '';
  const record = selectedId ? byId.get(selectedId) || null : null;
  const withVideo = records.length;
  const visibleWithVideo = daySections.reduce((count, section) => count + section.rows.filter(row => row.record).length, 0);
  const freeTargets = PROGRAM_DAYS.map(section => ({
    ...section,
    exerciseIds: section.exerciseIds.filter(id => id !== selectedId),
  })).filter(section => section.exerciseIds.length > 0);

  function selectExercise(id) {
    setSelected(id);
    if (!byId.get(id)) setUploadId(id);
    setSheetFor(id);
  }

  function openUpload(id, force = false) {
    if (id) setUploadId(id);
    if (touch || force) setUploadOpen(true);
    else document.querySelector('.upload')?.scrollIntoView({ behavior: 'smooth' });
  }

  function uploadPanel() {
    return <>
      <label>Zielübung<select value={uploadId} onChange={event => setUploadId(event.target.value)}>
        <option value="">Übung wählen …</option>
        {PROGRAM_DAYS.map(({ day, week, exerciseIds }) => <optgroup key={day} label={dayLabel(day, week)}>
          {exerciseIds.map(id => <option key={`${day}:${id}`} value={id}>{nameOf(id)}</option>)}
        </optgroup>)}
      </select></label>
      {uploadId && <ExerciseVideoUpload key={`${session.user.uid}:${uploadId}`} exerciseId={uploadId} exerciseName={nameOf(uploadId)} signedIn
        ownership={byId.has(uploadId) ? byId.get(uploadId).uploaderUid === session.user.uid ? 'mine' : 'other' : 'none'}
        onUpload={uploadExerciseVideo} onDelete={deleteExerciseVideo} Editor={Editor} exactCut videoSource={source} onVideoSourceChange={setSource} />}
    </>;
  }

  function isDayOpen(day, rows) {
    if (dayFilter !== 'all' && Number(dayFilter) === day) return true;
    if (Object.hasOwn(dayOpen, day)) return dayOpen[day];
    return dayDefaultOpen(rows);
  }

  function toggleDay(day, rows) {
    setDayOpen(current => ({ ...current, [day]: !isDayOpen(day, rows) }));
  }

  const inspector = record
    ? <Inspector key={`${session.user.uid}:${record.id}`} record={record} user={session.user} teamManager={teamManager}
      Editor={Editor} freeTargets={freeTargets} hasVideo={id => byId.has(id)} onMoved={selectExercise} onFlash={setFlash} nameOf={nameOf} />
    : selectedId && <aside className="inspector" aria-label="Kein Video">
      <h2>{nameOf(selectedId)}</h2>
      <p className="muted">{selectedId}</p>
      {flash?.kind === 'ok'
        ? <p role="status">Zuordnung wird übernommen. Sobald Firebase bestätigt, erscheint das Video hier.</p>
        : <p>Für diese Übung liegt noch kein Cloud-Video. Unten als Ziel wählen und den ersten Clip hochladen.</p>}
      <button className="primary" onClick={() => openUpload(selectedId)}>Zum Upload</button>
    </aside>;

  return <main>
    <header><div><h1><Video size={27} /> Video-Control</h1><p>6Pack · Übungsvideos verwalten</p></div>
      <div className="header-side">
        <span className={`server-badge${server?.ffmpeg ? ' online' : ''}`} title={server ? 'Schnitt läuft auf dem Heimserver, ohne Firestore-Umweg' : 'Heimserver nicht erreichbar — Schnitt im Browser, Sync direkt über Firebase'}>
          {server?.ffmpeg ? 'Server verbunden · Schnitt am PC' : 'Nur Cloud · Schnitt im Browser'}
        </span>
        <a href="https://vos-6pack.web.app" target="_blank" rel="noreferrer">Standalone-App öffnen <ExternalLink size={14} /></a>
      </div>
    </header>
    {!session.ready ? <p role="status">Anmeldung wird geprüft …</p> : !session.user ? <Login /> : <>
      <section className="account" aria-label="Angemeldetes Konto"><span>{session.user.email || session.user.uid}<small>{teamManager ? 'Coach · Teamstatus bearbeiten' : 'Eigene Videos bearbeiten · Teamvideos ansehen'}</small></span>
        <button onClick={() => logoutPhotos().catch(err => setFlash({ kind: 'err', text: problem(err) }))}>Abmelden</button>
      </section>
      <div className="toolbar">
        <div className="view-switch" role="group" aria-label="Ansicht">
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>Liste</button>
          <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>Galerie</button>
        </div>
        <label className="search">Suche<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Übung, ID oder Konto" /></label>
        <label>Welt<select value={domainId} onChange={event => setDomainId(event.target.value)}>
          {DOMAINS.map(entry => <option key={entry.id} value={entry.id} disabled={!entry.enabled}>
            {entry.label}{entry.enabled ? '' : ' (ausstehend)'}
          </option>)}
        </select></label>
        <label>Tag<select value={dayFilter} onChange={event => setDayFilter(event.target.value)}>
          <option value="all">Alle Tage</option>
          {PROGRAM_DAYS.map(({ day, week }) => <option key={day} value={day}>{dayLabel(day, week)}</option>)}
        </select></label>
        <label>Status<select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">Alle Übungen</option>
          <option value="missing">Ohne Video</option>
          <option value="pending">Ausstehend</option>
          <option value="approved">Freigegeben</option>
          <option value="mine">Meine Videos</option>
          <option value="invalid">Ungültige Zuordnung</option>
        </select></label>
        <button onClick={refresh}><RefreshCw size={16} /> Aktualisieren</button>
      </div>
      <p className="sync" role="status">{loading ? 'Videoliste wird geladen …' : `${visibleWithVideo}/${withVideo} Videos sichtbar · ${visibleIds.length} Übungen · ${fromCache ? 'Lokaler Cache · Serverbestätigung steht aus' : 'Live mit Firebase verbunden'}`}</p>
      {error && <p role="alert" className="error">{error}</p>}
      {flash && <div className={`flash ${flash.kind === 'err' ? 'err' : 'ok'}`} role="status">
        <p>{flash.text}</p>
        <button type="button" onClick={() => setFlash(null)} aria-label="Meldung schließen">Schließen</button>
      </div>}
      {view === 'grid'
        ? <GalleryView rows={daySections.flatMap(section => section.rows)} nameOf={nameOf}
            statusBadge={statusBadge} selectedId={selectedId}
            onOpen={id => { selectExercise(id); setView('list'); }} />
        : <div className="workspace">
        <section aria-label="Übungen nach Tag" className="list">
          {daySections.length ? daySections.map(section => {
            const open = isDayOpen(section.day, section.rows);
            const withClip = section.rows.filter(row => row.record).length;
            const pending = section.rows.filter(row => row.record && (row.record.status === 'pending' || !row.record.valid)).length;
            return <div key={section.day} className="day-block" data-open={open}>
              <h3 className="day-heading">
                <button type="button" className="day-toggle" aria-expanded={open} onClick={() => toggleDay(section.day, section.rows)}>
                  <ChevronDown size={18} className="day-chevron" aria-hidden />
                  <span>{dayLabel(section.day, section.week)}</span>
                </button>
                <small>{withClip}/{section.rows.length} mit Video{pending ? ` · ${pending} ausstehend` : ''}</small>
              </h3>
              {open && <table><thead><tr><th>Übung</th><th>Status</th><th>Dauer</th></tr></thead>
                <tbody>{section.rows.map(row => <tr key={`${section.day}:${row.id}`} data-selected={row.id === selectedId}>
                  <td><button className="row-link" aria-pressed={row.id === selectedId} onClick={() => selectExercise(row.id)}>
                    {nameOf(row.id)}
                    <small>{row.record
                      ? `${row.record.uploaderUid === session.user.uid ? 'Dein Video' : 'Teamvideo'} · ${(Number(row.record.sizeBytes || 0) / 1048576).toFixed(1)} MiB`
                      : 'Noch kein Clip · Klick setzt Upload-Ziel'}</small>
                  </button></td>
                  <td>{statusBadge(row.record)}</td>
                  <td>{row.record ? `${Number(row.record.duration || 0).toFixed(1)} s` : '—'}</td>
                </tr>)}</tbody>
              </table>}
            </div>;
          }) : !loading && <p className="empty">{withVideo || query || filter !== 'all' || dayFilter !== 'all'
            ? 'Keine Übungen für diese Suche. Filter ändern oder Suche leeren.'
            : 'Programm-Tage fehlen in den Daten.'}</p>}
        </section>
        <div className="inspector-inline">{inspector}</div>
      </div>}
      {touch && view === 'list' && sheetFor === selectedId && selectedId && <InspectorSheet title={nameOf(selectedId)} onClose={() => setSheetFor('')}>{inspector}</InspectorSheet>}
      <section className="upload"><h2>Video hochladen oder ersetzen</h2>
        {shared && source?.file === shared && <p role="status" className="shared">Geteiltes Video bereit: {shared.name}. Zielübung wählen, dann „Weiteren Clip schneiden“.</p>}
        {uploadPanel()}
      </section>
      <button type="button" className="upload-fab" onClick={() => openUpload(nextMissing || selectedId)} aria-label={nextMissing ? `Video hochladen für ${nameOf(nextMissing)}` : 'Video hochladen öffnen'}>
        <Video size={22} /> <span>{nextMissing ? nameOf(nextMissing) : 'Video hochladen'}</span>
      </button>
      {uploadOpen && <UploadDialog onClose={() => setUploadOpen(false)}>{uploadPanel()}</UploadDialog>}
    </>}
    <footer>Firebase-Projekt fitness-aos · Lokales Werkzeug · Keine Admin-Zugangsdaten im Browser</footer>
  </main>;
}

registerWorker();
createRoot(document.getElementById('root')).render(<VideoControlPanel />);
