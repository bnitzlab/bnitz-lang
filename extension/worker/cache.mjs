const ttl = 30 * 24 * 60 * 60;

export async function openPaperCache(namespace, {arxivId, abstract, body}, recipes) {
  if (!namespace) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([abstract, body, recipes])));
  const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  // Recipe changes invalidate cached maps through the fingerprint.
  // Maps with earlier formats expire under their original keys.
  const key = `paper-map:v6:${encodeURIComponent(arxivId)}`;

  return {
    async get() {
      try {
        const {value, metadata} = await namespace.getWithMetadata(key, 'json');
        return metadata?.fingerprint === fingerprint ? value : null;
      } catch {
        return null;
      }
    },
    async put(result) {
      try {
        await namespace.put(key, JSON.stringify(result), {expirationTtl: ttl, metadata: {fingerprint}});
      } catch {
        // Return the generated map even if the cache write fails.
      }
    },
  };
}
