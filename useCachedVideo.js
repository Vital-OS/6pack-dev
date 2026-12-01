import { useEffect, useState } from 'react';
import { cacheVideo, getCachedVideoBlobUrl, isCacheableVideo } from './videoCache.js';

// Read local bytes before assigning a network source. New files are downloaded
// in full; keep the active source stable while caching to avoid restarting play.
export function useCachedVideo(url) {
  const [checked, setChecked] = useState({ url: null, src: '', offline: false });
  useEffect(() => {
    if (!isCacheableVideo(url)) return;
    let stopped = false;
    let blobUrl;
    getCachedVideoBlobUrl(url).then(src => {
      if (stopped) { if (src) URL.revokeObjectURL(src); return; }
      blobUrl = src;
      setChecked({ url, src: src || url, offline: Boolean(src) });
      if (!src) cacheVideo(url).then(saved => {
        if (!stopped) setChecked({ url, src: url, offline: saved });
      });
    });
    return () => { stopped = true; if (blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [url]);
  if (!isCacheableVideo(url)) return { src: url, offline: false };
  return checked.url === url ? checked : { src: '', offline: false };
}
