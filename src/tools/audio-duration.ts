// Measure locally without decoding the full track. Ignore a late result after
// another selection, a drop, or Clear has replaced the current file.
export function observeAudioDuration(form: Element, report: (seconds: number | null, name: string) => void) {
  let cancel: (() => void) | undefined;
  form.addEventListener('tool-files', event => {
    if (!(event instanceof CustomEvent)) return;
    cancel?.();
    report(null, '');
    const file = event.detail?.[0];
    if (!(file instanceof File)) return;
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    const release = () => {
      audio.onloadedmetadata = audio.onerror = null;
      URL.revokeObjectURL(url);
      cancel = undefined;
    };
    cancel = release;
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const seconds = audio.duration;
      release();
      if (Number.isFinite(seconds) && seconds > 0) report(seconds, file.name);
    };
    audio.onerror = release;
    audio.src = url;
  });
}
