export const journalSources = ["Refleksi", "Buku", "Film", "Estudyme", "Writing Task 1", "Writing Task 2"];

export const writingIdeas = [
  ["What surprised you today?", "I didn’t expect…"],
  ["Which small decision made your day better?", "This morning, I decided to…"],
  ["Describe a place where you feel at ease.", "Whenever I go there, I notice…"],
  ["What did a mistake teach you recently?", "At first, I thought…"],
  ["How has your daily routine changed?", "I used to…, but now…"],
  ["What is one habit you want to build?", "If I set aside a few minutes each day,…"],
  ["Who helped you see something differently?", "After talking to…, I realised…"],
];

export function clockText(seconds: number) {
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

export function wordCount(text: string) {
  return text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function usesWord(text: string, word: string) {
  const normalize = (s: string) => " " + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  return !!word.trim() && normalize(text).includes(normalize(word));
}

// One legacy progress row can contain multiple dated activities and multiline notes.
export function entries(notes: string) {
  return notes.split(/\r?\n(?=\[(?:Speaking[^\]\n]*|Jurnal|Refleksi|Buku|Film|Estudyme|Writing Task [12]|Grammar|Sesi)\](?:\s|$))/i)
    .map(block => block.trim()).filter(Boolean).map(block => {
      const tag = block.match(/^\[([^\]\n]+)\]\s*/);
      const title = tag?.[1] ?? "Catatan";
      const kind = /^Speaking\b/i.test(title) ? "speaking"
        : journalSources.includes(title) || title === "Jurnal" ? "journal" : "other";
      return { kind, title, body: tag ? block.slice(tag[0].length) : block };
    });
}
