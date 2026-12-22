export interface SentenceTask {
  parts: string[];
  target: number;
  wrong: string;
  clue: string;
  explanation: string;
}

interface Practice {
  focus: string;
  related: RegExp;
  examples: [SentenceTask, SentenceTask];
}

export const grammarPractice: Record<string, Practice> = {
  "word-phrase-clause-parts-of-speech": {
    focus: "Cari subjek dan kata kerja utama. Kata sifat menerangkan benda, sedangkan kata keterangan bisa menerangkan tindakan.",
    related: /parts? of speech|noun phrase|sentence fragment|adjective|kelas kata|frasa benda/i,
    examples: [
      { parts: ["The students", "gave", "a clear", "answer."], target: 2, wrong: "a clearly", clue: "Kata apa yang menerangkan answer?", explanation: "Clear adalah kata sifat yang menerangkan answer. Clearly biasanya menerangkan tindakan." },
      { parts: ["My sister", "explained", "the problem", "clearly."], target: 3, wrong: "clear.", clue: "Bagaimana cara ia menjelaskan masalah itu?", explanation: "Clearly menerangkan cara melakukan tindakan explained." },
    ],
  },
  "nominal-sentences-to-be-there-is-are": {
    focus: "Untuk menyatakan keadaan, cocokkan am, is, atau are dengan subjek. Untuk menyatakan keberadaan, lihat jumlah benda setelah there is atau there are.",
    related: /there (?:is|are)|\bto be\b|nominal sentence|kalimat nominal/i,
    examples: [
      { parts: ["There", "are", "two books", "on my desk."], target: 1, wrong: "is", clue: "Hitung benda yang disebut setelah kata kerja.", explanation: "Two books berbentuk jamak, jadi gunakan there are." },
      { parts: ["The library", "is", "very quiet", "today."], target: 1, wrong: "are", clue: "Apakah subjeknya tunggal atau jamak?", explanation: "The library adalah satu tempat. Gunakan is untuk menghubungkannya dengan very quiet." },
    ],
  },
  "nouns-plurals-and-pronouns": {
    focus: "Perhatikan jumlah benda dan pilih kata ganti sesuai perannya sebagai subjek atau objek.",
    related: /pronoun|plural|kata ganti|bentuk jamak|irregular noun/i,
    examples: [
      { parts: ["Our class", "has", "three", "children."], target: 3, wrong: "childs.", clue: "Ingat bentuk jamak tak beraturan.", explanation: "Bentuk jamak child adalah children." },
      { parts: ["The teacher", "helped", "us", "after class."], target: 2, wrong: "we", clue: "Siapa penerima bantuan setelah helped?", explanation: "Gunakan us untuk objek. We dipakai sebagai subjek." },
    ],
  },
  "articles-and-demonstratives": {
    focus: "Pilih a atau an dari bunyi pertama kata berikutnya. Cocokkan this dan these dengan jumlah benda.",
    related: /\barticles?\b|demonstrative|kata sandang|this (?:vs|and) these/i,
    examples: [
      { parts: ["She", "bought", "an", "umbrella."], target: 2, wrong: "a", clue: "Coba ucapkan umbrella dengan pelan.", explanation: "Umbrella diawali bunyi vokal sehingga memakai an." },
      { parts: ["These", "maps", "show", "the city."], target: 0, wrong: "This", clue: "Perhatikan jumlah maps.", explanation: "These menunjuk beberapa benda yang dekat, sedangkan this menunjuk satu benda." },
    ],
  },
  "basic-quantifiers-many-much-some-any": {
    focus: "Tentukan apakah bendanya bisa dihitung satu per satu. Many diikuti benda jamak yang bisa dihitung, much untuk benda yang tidak dihitung langsung.",
    related: /quantifier|\bmany\b|\bmuch\b|countable|uncountable|kata kuantitas/i,
    examples: [
      { parts: ["We", "do not have", "much", "time."], target: 2, wrong: "many", clue: "Apakah time di sini berarti durasi atau jumlah kejadian?", explanation: "Time berarti waktu yang tersedia. Untuk durasi gunakan much." },
      { parts: ["How", "many", "students", "joined the club?"], target: 1, wrong: "much", clue: "Bisakah kamu menghitung siswa satu per satu?", explanation: "Students bisa dihitung dan bentuknya jamak. Gunakan how many." },
    ],
  },
  "simple-present-and-adverbs-of-frequency": {
    focus: "Untuk kebiasaan, gunakan simple present. Setelah does atau doesn’t, kata kerja kembali ke bentuk dasar.",
    related: /simple present|present simple|subject.verb agreement|adverb.*frequency|third person|frekuensi/i,
    examples: [
      { parts: ["My brother", "usually", "studies", "before bed."], target: 2, wrong: "study", clue: "Subjeknya bisa diganti dengan kata ganti apa?", explanation: "My brother bisa diganti he. Kebiasaan dengan he menggunakan studies." },
      { parts: ["Mira", "does not", "drink", "coffee."], target: 2, wrong: "drinks", clue: "Kata mana yang sudah menandai subjek tunggal?", explanation: "Does sudah menandai subjek tunggal, jadi gunakan bentuk dasar drink." },
    ],
  },
  "present-continuous-and-basic-prepositions": {
    focus: "Untuk kegiatan yang sedang berlangsung, gunakan am, is, atau are diikuti kata kerja berakhiran -ing. Untuk jam yang spesifik, gunakan at.",
    related: /present continuous|present progressive|preposition|kata depan/i,
    examples: [
      { parts: ["The girls", "are", "studying", "right now."], target: 2, wrong: "study", clue: "Bentuk kata kerja apa yang mengikuti are untuk kegiatan yang sedang berlangsung?", explanation: "Right now menandai aktivitas yang sedang berlangsung. Gunakan are studying." },
      { parts: ["Our lesson", "starts", "at", "nine o’clock."], target: 2, wrong: "on", clue: "Apakah keterangan waktunya berupa jam atau hari?", explanation: "At dipakai untuk jam tertentu, sedangkan on dipakai untuk hari atau tanggal." },
    ],
  },
  "basic-word-order-and-conjunctions": {
    focus: "Mulai dari subjek, kata kerja, lalu objek. Gunakan satu penghubung yang sesuai untuk menyatakan hubungan antargagasan.",
    related: /word order|conjunction|connector|urutan kata|kata hubung|sebab.akibat/i,
    examples: [
      { parts: ["I", "read books", "because", "I enjoy stories."], target: 1, wrong: "books read", clue: "Di mana posisi kata kerja terhadap objek dalam pernyataan biasa?", explanation: "Read adalah tindakan dan books adalah objeknya. Urutannya read books." },
      { parts: ["It", "was raining,", "so", "we stayed inside."], target: 2, wrong: "so because", clue: "Berapa penghubung yang dibutuhkan untuk menyatakan akibat?", explanation: "So memperkenalkan akibat. Tidak perlu menambahkan because setelahnya." },
    ],
  },
};

export function chunkOrder(size: number) {
  const order = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((n,i) => n === i)) order.push(order.shift()!);
  return order;
}

export function grammarStatus(level?: number) {
  if (level === undefined) return "Belum dilatih";
  if (level === 0) return "Perlu diulang";
  return level >= 3 ? "Dikuasai" : "Sedang dipelajari";
}
