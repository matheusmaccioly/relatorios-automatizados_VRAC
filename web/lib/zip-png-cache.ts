export function createZipPngCache(maxImages: number, maxBytes: number) {
  const images = new Map<string, Uint8Array>();
  const pending = new Map<string, Promise<Uint8Array>>();
  let storedBytes = 0;

  return {
    async get(key: string, render: () => Promise<Uint8Array>) {
      const image = images.get(key);
      if (image) {
        images.delete(key);
        images.set(key, image);
        return image;
      }

      const existing = pending.get(key);
      if (existing) return existing;
      if (pending.size >= maxImages) return render();

      const job = Promise.resolve().then(render).then((bytes) => {
        if (bytes.byteLength <= maxBytes) {
          images.set(key, bytes);
          storedBytes += bytes.byteLength;
          while (images.size > maxImages || storedBytes > maxBytes) {
            const oldest = images.keys().next().value!;
            storedBytes -= images.get(oldest)!.byteLength;
            images.delete(oldest);
          }
        }
        return bytes;
      }).finally(() => pending.delete(key));
      pending.set(key, job);
      return job;
    },
  };
}
