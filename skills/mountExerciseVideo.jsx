import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import ExerciseVideo from './ExerciseVideo.jsx';

// The three DOM-based designs use the same React player as the classic UI.
// Designs replace their DOM on navigation; unmount also releases cached blobs.
export function mountExerciseVideo(container, name) {
  const root = createRoot(container);
  const observer = new MutationObserver(() => {
    if (!container.isConnected) { observer.disconnect(); root.unmount(); }
  });
  observer.observe(container.getRootNode(), { childList: true, subtree: true });
  if (container.getRootNode() !== document) observer.observe(document, { childList: true, subtree: true });
  root.render(createElement(ExerciseVideo, { name, autoPlay: true }));
}
