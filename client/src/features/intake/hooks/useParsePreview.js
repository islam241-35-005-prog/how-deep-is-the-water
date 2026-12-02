import { useEffect, useState } from 'react';
import { api } from '../../../api/client.js';

/**
 * FR-06: debounced live preview of how the server will read the text.
 * Returns { parsed, loading }. Network errors keep the last preview (the preview is a nicety,
 * never a blocker for sending).
 */
export function useParsePreview(text, { reportToken, delay = 400 } = {}) {
  const [parsed, setParsed] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setParsed(null);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      api('/api/parse/preview', { method: 'POST', body: { text: trimmed }, reportToken, signal: controller.signal })
        .then((d) => setParsed(d.parsed))
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, reportToken, delay]);

  return { parsed, loading };
}
