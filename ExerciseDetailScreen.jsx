import { useEffect, useRef, useState } from 'react';
import { equipmentLabel } from './workoutEquipment.js';
import { useCachedVideo } from './useCachedVideo.js';
import BackHeader from './BackHeader.jsx';
import ExerciseMuscles from './ExerciseMuscles.jsx';
import ExerciseVideoUpload from './ExerciseVideoUpload.jsx';
import { loadVideoUrls, videoDescriptor } from './exerciseMedia.js';
import { clipLoopHandlers, exerciseVideoOwnership, resolveExercisePlayback } from './exerciseVideo.js';

export default function ExerciseDetailScreen({ exercise, coaching, item, onBack, backLabel = 'Learn', ownVideos = {}, signedIn = false, uid = '', videoSource, onVideoSourceChange, onUploadExerciseVideo, onDeleteExerciseVideo }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.scrollIntoView({ block: 'start' }); heading.current?.focus({ preventScroll: true }); }, []);
  const [overrides] = useState(loadVideoUrls);
  const [videoError, setVideoError] = useState(false);

  const fallbackUrl = overrides[exercise?.name] ?? item?.videoUrl ?? exercise?.videoUrl ?? '';
  const playback = resolveExercisePlayback({ exerciseId: exercise?.id, ownVideos, fallbackUrl });
  const selectedVideo = playback.url;
  const video = videoDescriptor(selectedVideo);
  const { src: videoUrl, offline } = useCachedVideo(video?.src);
  useEffect(() => setVideoError(false), [selectedVideo, videoUrl]);
  const videoClip = video?.kind === 'file' ? playback.clip : null;
  const ownership = exerciseVideoOwnership({ exerciseId: exercise?.id, ownVideos, uid });
  if (!exercise) return null;
  return (
    <div ref={heading} tabIndex={-1} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onBack(); } }}>
      <BackHeader label={exercise.name} onBack={onBack} backLabel={backLabel} />
      <div className="px-4 pt-3 flex gap-2 flex-wrap text-xs font-bold" style={{ color: 'var(--dim)' }}>
        <span>{exercise.focusLabel}</span>
        {item?.seconds && <span>· {item.seconds} Sekunden im Workout</span>}
        {(coaching?.equipment || []).map(eq => <span key={eq}>· {equipmentLabel(eq)}</span>)}
      </div>
      {item?.notes && <p className="px-4 pt-2 text-sm">{item.notes}</p>}
      <ExerciseMuscles exercise={exercise} />
      <section className="px-4 py-3" aria-label="Übungsvideo">
        <h2 className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: '#e2001a' }}>Video</h2>
        {playback.source === 'own' && <p className="text-xs mb-2" style={{ color: 'var(--dim)' }}>{ownership === 'mine' ? (playback.status === 'approved' ? 'Dein Video · freigegeben' : 'Dein Video') : 'Eigenes Video aus dem Team'}</p>}
        {video && !videoError ? video.kind === 'embed' ? <iframe key={videoUrl} src={videoUrl} title={`Übungsvideo: ${exercise.name}`} className="w-full aspect-video rounded-xl border-0 bg-black" loading="lazy" allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen /> : <video key={`${videoUrl}:${videoClip?.start ?? ''}:${videoClip?.end ?? ''}`} src={videoUrl || undefined} controls muted playsInline loop={!videoClip} preload="metadata" className="w-full aspect-video rounded-xl bg-black object-contain" onError={() => setVideoError(true)} {...clipLoopHandlers(videoClip)} /> : <p className="rounded-xl p-4 text-sm" style={{ background: '#1a1a1a', color: 'var(--dim)' }}>{videoError ? 'Das Video konnte nicht geladen werden.' : 'Für diese Übung ist noch kein Video hinterlegt.'}</p>}
        {video?.kind === 'file' && <p role="status" className="mt-2 text-xs" style={{ color: 'var(--dim)' }}>{offline ? 'Auf dem Gerät · offline verfügbar' : 'Noch nicht offline gespeichert'}</p>}
        {playback.source !== 'own' && exercise.videoSource && selectedVideo === exercise.videoUrl && <a className="block mt-2 text-xs underline" style={{ color: 'var(--dim)' }} href={exercise.videoSource} target="_blank" rel="noopener noreferrer">Videoquelle: {exercise.videoAuthor || 'Original ansehen'}</a>}
        {(!videoUrl || videoError) && <a className="block mt-2 text-sm underline" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise.name} exercise demonstration ATHLEAN-X`)}`} target="_blank" rel="noopener noreferrer">Übungsvideo suchen</a>}
        {exercise.id && <ExerciseVideoUpload key={`${uid}:${exercise.id}`} videoSource={videoSource} onVideoSourceChange={onVideoSourceChange} exerciseId={exercise.id} exerciseName={exercise.name} signedIn={signedIn} ownership={signedIn ? ownership : 'none'} onUpload={onUploadExerciseVideo} onDelete={onDeleteExerciseVideo} />}
      </section>
      <section className="px-4 py-3" aria-label="Ausführung">
        <h2 className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: '#e2001a' }}>Ausführung</h2>
        {coaching?.coachingNotes?.length ? <ol className="space-y-2 list-decimal pl-5">{coaching.coachingNotes.map((note, i) => <li key={i} className="text-sm pl-1">{note}</li>)}</ol> : <p className="text-sm" style={{ color: 'var(--dim)' }}>Noch keine Anleitung hinterlegt.</p>}
      </section>
      {coaching?.commonErrors?.length > 0 && <section className="px-4 py-3 pb-6"><h2 className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: '#e2001a' }}>Häufige Fehler</h2><ul className="space-y-2">{coaching.commonErrors.map((error, i) => <li key={i} className="text-sm rounded-xl p-3" style={{ background: '#1a1a1a', color: 'var(--dim)' }}>{error}</li>)}</ul></section>}
    </div>
  );
}
