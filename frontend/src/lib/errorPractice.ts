const clean = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function errorCard(text: string, correct: string, wrong: string) {
  const question = text.replace(/^[ \t]*(?:correct answer|answer key|kunci(?: jawaban)?|jawaban (?:benar|tepat)|answer)\s*[:：].*$/gim, "")
    .replace(/[✅✔✓]/gu, "").trim();
  const markers = Array.from(question.matchAll(/(?:^|\s)(?:\(([A-H])\)|([A-H])[.):：])\s*/g));
  const options = markers.map((m, i) =>
    question.slice(m.index! + m[0].length, markers[i + 1]?.index).trim());
  const unique = (a: string[]) => a.filter((s, i) => s && a.findIndex(x => clean(x) === clean(s)) === i);
  if (markers.length > 1 && markers.every((m,i) => (m[1] || m[2]) === String.fromCharCode(65+i))) {
    const label = correct.trim().match(/^\(?([A-H])(?:\)|[.:：])?(?:\s+(.+))?$/);
    const candidate = label && options[label[1].charCodeAt(0) - 65];
    const key = options.find(s => clean(s) === clean(correct)) ||
      (candidate && (!label?.[2] || clean(label[2]) === clean(candidate)) ? candidate : "");
    const prompt = question.slice(0, markers[0].index).trim();
    if (key && prompt && unique(options).length === options.length) {
      return { prompt, options, key };
    }
  }
  // Unstructured questions keep their context; a single answer becomes a recall card.
  return { prompt: question, key: correct.trim(), options: unique([correct.trim(), wrong?.trim() || ""]) };
}

export function reviewLabel(date: string, level: number) {
  return !date ? "Baru" : level === 0 ? "Perlu diulang" : level >= 3 ? "Dikuasai" : "Sedang dilatih";
}

export function recurringPatterns(items: {category: string; target_pattern: string}[]) {
  const groups = new Map<string, {name:string; count:number}>();
  for (const item of items) {
    const name = item.target_pattern?.trim() || item.category?.trim();
    if (!name) continue;
    const key = clean(name);
    const row = groups.get(key) ?? {name, count:0};
    row.count++;
    groups.set(key,row);
  }
  return Array.from(groups.values()).filter(g => g.count > 1).sort((a,b) => b.count - a.count);
}
