/**
 * Memutar pelafalan kosakata bahasa Inggris memakai Web Speech API bawaan browser
 * (opsional, hanya untuk cek bunyi kata tanpa backend audio berat).
 */
export function speakEnglishWord(text: string, rate = 0.92, onError?: () => void): void {
  const trimmed = text.trim();
  if (!trimmed || typeof window === "undefined") {
    return;
  }
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    onError?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = "en-US";
  utterance.rate = rate;
  utterance.onerror = (event) => {
    if (!["canceled", "interrupted"].includes(event.error)) onError?.();
  };
  window.speechSynthesis.speak(utterance);
}
