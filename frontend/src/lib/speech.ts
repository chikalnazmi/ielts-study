/**
 * Memutar pelafalan kosakata bahasa Inggris memakai Web Speech API bawaan browser
 * (opsional, hanya untuk cek bunyi kata tanpa backend audio berat).
 */
export function speakEnglishWord(text: string): void {
  const trimmed = text.trim();
  if (!trimmed || typeof window === "undefined") {
    return;
  }
  if (!("speechSynthesis" in window)) {
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = "en-US";
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}
