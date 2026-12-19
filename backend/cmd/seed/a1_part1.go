package main

import "english-rw-backend/models"

// a1Categories menyiapkan 4 kategori yang langsung digunakan oleh 8 topik Grammar A1.
func a1Categories() []models.GrammarCategory {
	return []models.GrammarCategory{
		{
			Slug:        "sentence-structure",
			Name:        "Sentence Structure",
			Description: "Fondasi penyusunan kata, frasa, klausa, kalimat nominal (to be), dan struktur inti kalimat bahasa Inggris.",
			SortOrder:   1,
		},
		{
			Slug:        "nouns-determiners",
			Name:        "Nouns & Determiners",
			Description: "Kata benda (countable/uncountable), kata ganti (pronouns), kata sandang (a/an/the), demonstratives, dan quantifiers.",
			SortOrder:   2,
		},
		{
			Slug:        "tenses-time",
			Name:        "Tenses & Time",
			Description: "Bentuk waktu kata kerja untuk menyatakan fakta, kebiasaan, kejadian yang sedang berlangsung, serta penanda waktu/tempat dasar.",
			SortOrder:   3,
		},
		{
			Slug:        "clauses-connectors",
			Name:        "Clauses & Connectors",
			Description: "Urutan kata standar dan kata penghubung dasar untuk menggabungkan ide secara jelas dan logis.",
			SortOrder:   4,
		},
	}
}

// a1TopicsPart1 berisi Topik A1 #1 sampai #4 dengan struktur 15 blok pembelajaran.
func a1TopicsPart1() []topicSeed {
	return []topicSeed{
		// =========================================================================
		// TOPIK 1: Word, Phrase, Clause & Parts of Speech
		// =========================================================================
		{
			CategorySlug: "sentence-structure",
			Topic: models.GrammarTopic{
				Slug:                 "word-phrase-clause-parts-of-speech",
				Title:                "Word, Phrase, Clause & Parts of Speech",
				CEFRLevel:            "A1",
				CEFRIsEstimated:      true,
				SourceType:           "local_book",
				SourceBook:           "Complete English Grammar (Pauzan, 2021)",
				SourceUnit:           "BAB 1",
				SourcePages:          "hal. 10–36",
				SecondarySourceBook:  "Oxford Guide (Ch. 1–2) & Cambridge Grammar Today",
				SecondarySourceUnit:  "word-classes-and-phrase-classes; clauses",
				SecondarySourcePages: "hal. 1–14 + dictionary.cambridge.org",
				LearningOrder:        1,
				SimpleExplanation:    "Topik ini membahas batu bata penyusun kalimat bahasa Inggris: mulai dari kata tunggal (word) dengan 8 peran tradisional (parts of speech: Noun = kata benda, Pronoun = kata ganti, Verb = kata kerja, Adjective = kata sifat, Adverb = kata keterangan, Preposition = kata depan, Conjunction = kata penghubung, dan Interjection = kata seru), gabungan kata tanpa predikat lengkap (phrase), hingga unit yang sudah memiliki Subject + Verb (clause).",
				UsageFunction:        "Memahami peran masing-masing dari 8 parts of speech dan batas phrase/clause membantu Anda tidak menebak-nebak arti per kata saat membaca teks panjang, serta mencegah kebiasaan menulis kalimat terpotong (tanpa verb) saat latihan menulis.",
				CorePattern:          "[8 Parts of Speech: Noun, Pronoun, Verb, Adj, Adv, Prep, Conj, Interj] -> [Phrase: NP / PP] -> [Clause: Subject + Verb (+ Obj/Comp)]",
				RecognitionGuide:     "Cara mengenali dengan Chunking: (1) Cari dulu Verb (kata kerja/tindakan atau to be) sebagai jangkar kalimat. (2) Kelompok kata di sebelah kirinya biasanya adalah Subject chunk (sering berupa Noun Phrase seperti 'The new student'). (3) Gabungan kata yang diawali Preposition ('in the morning', 'at the library') adalah Prepositional Phrase, bukan Subject. (4) Interjection ('Wow!', 'Oh!') berdiri sendiri untuk ekspresi spontan.",
				ConfusableComparison: "Bedakan Phrase vs Clause: 'the busy university library' adalah Noun Phrase karena belum punya Verb. Begitu ditambah Verb menjadi 'The busy university library opens at eight', barulah ia menjadi Clause (dan kalimat utuh). [Pengayaan]: Tata bahasa modern (Oxford Guide & Cambridge Grammar Today) juga memisahkan Determiner ('a, the, this, my') dari Adjective. Selain itu, kelas kata tidak kaku—kata seperti 'study' bisa menjadi Noun atau Verb tergantung posisinya.",
				IELTSReadingTip:      "Saat bertemu kalimat IELTS Reading sepanjang 3 baris, jangan panik membaca kata demi kata. Tandai Subject chunk utama dan Verb utamanya terlebih dahulu untuk menangkap ide pokok, lalu baca Prepositional Phrase di sekelilingnya sebagai informasi tambahan.",
				IELTSWritingTip:      "Kesalahan paling sering di Writing pemula adalah menulis Noun Phrase panjang sebagai kalimat utuh tanpa Verb (fragment), misalnya 'The rapid growth of online education.' Pastikan setiap kalimat berita lengkap punya minimal 1 Subject + 1 Verb utama.",
				IsPublished:          true,
			},
			Examples: []models.GrammarExample{
				{
					SortOrder:        1,
					IsCorrect:        true,
					SentenceEN:       "Many university students read academic journals in the morning.",
					TranslationID:    "Banyak mahasiswa membaca jurnal akademik pada pagi hari.",
					PatternHighlight: "[Many university students] (NP/S) + [read] (V) + [academic journals] (NP/O) + [in the morning] (PP)",
				},
				{
					SortOrder:        2,
					IsCorrect:        true,
					SentenceEN:       "The new library near my campus provides quiet study rooms.",
					TranslationID:    "Perpustakaan baru di dekat kampus saya menyediakan ruang belajar yang tenang.",
					PatternHighlight: "[The new library near my campus] (Subject chunk) + [provides] (Verb)",
				},
				{
					SortOrder:        3,
					IsCorrect:        true,
					SentenceEN:       "The article is short, and it explains the main idea clearly.",
					TranslationID:    "Artikelnya pendek, dan tulisan itu menjelaskan gagasan utamanya dengan jelas.",
					PatternHighlight: "[The article is short] (Clause 1) + [and] (Conj) + [it explains...] (Clause 2)",
				},
				{
					SortOrder:        4,
					IsCorrect:        false,
					SentenceEN:       "The modern library with many computers and fast internet.",
					PatternHighlight: "Tidak ada Verb utama (fragment)",
					ErrorReason:      "Grammatically incorrect sebagai kalimat berita lengkap: ini baru berupa Noun Phrase panjang (Subject), belum memiliki Verb/predikat (sentence fragment).",
				},
				{
					SortOrder:        5,
					IsCorrect:        false,
					SentenceEN:       "He gave a quickly answer to the teacher.",
					PatternHighlight: "a quickly answer",
					ErrorReason:      "Grammatically incorrect: 'quickly' adalah Adverb, sedangkan untuk menerangkan Noun 'answer' diperlukan Adjective ('quick') -> 'a quick answer'.",
				},
			},
			CommonMistakes: []models.GrammarCommonMistake{
				{
					SortOrder:     1,
					Title:         "Menganggap Noun Phrase panjang sebagai kalimat utuh",
					WrongPattern:  "High electricity prices in big cities.",
					RightPattern:  "High electricity prices in big cities affect small businesses.",
					ExplanationID: "Sebuah kalimat minimal wajib memiliki Subject dan Verb. Panjangnya sebuah frasa benda tidak otomatis membuatnya menjadi kalimat.",
				},
				{
					SortOrder:     2,
					Title:         "Tertukar peran Adjective dan Adverb",
					WrongPattern:  "He answered the question quick.",
					RightPattern:  "He answered the question quickly.",
					ExplanationID: "Adjective ('quick') menjelaskan Noun, sedangkan untuk menjelaskan cara melakukan Verb ('answered') dibutuhkan Adverb ('quickly').",
				},
			},
			Questions: []models.GrammarPracticeQuestion{
				{
					SortOrder:     1,
					QuestionType:  "mcq",
					Prompt:        "Manakah kelompok kata berikut yang merupakan Clause lengkap (memiliki Subject + Verb)?",
					Options:       models.StringList{"in the quiet reading room", "several useful grammar books", "the students discuss the text", "during the afternoon class"},
					CorrectAnswer: "the students discuss the text",
					ExplanationID: "'the students' adalah Subject dan 'discuss' adalah Verb utama. Pilihan A & D hanya berupa Prepositional Phrase ('in...', 'during...'), sedangkan pilihan B hanya Noun Phrase tanpa Verb.",
				},
				{
					SortOrder:     2,
					QuestionType:  "mcq",
					Prompt:        "Pada kalimat 'Online articles often explain complex ideas simply', kata 'complex' berperan sebagai apa?",
					Options:       models.StringList{"Noun", "Verb", "Adjective", "Preposition"},
					CorrectAnswer: "Adjective",
					ExplanationID: "'complex' berdiri tepat sebelum Noun 'ideas' untuk menerangkan sifat kata benda tersebut, sehingga berperan sebagai Adjective (bukan Noun, Verb, maupun Preposition).",
				},
				{
					SortOrder:     3,
					QuestionType:  "mcq",
					Prompt:        "Pilih kalimat berita yang lengkap dan berdiri sendiri (bukan fragment):",
					Options:       models.StringList{"The new policy for international students.", "Because the graph shows a steady rise.", "Public transport reduces traffic congestion.", "Every morning in the central park."},
					CorrectAnswer: "Public transport reduces traffic congestion.",
					ExplanationID: "Kalimat ini memiliki Subject ('Public transport'), Verb ('reduces'), dan Object ('traffic congestion'). Pilihan A & D tidak punya Verb, sedangkan pilihan B punya Subject + Verb tetapi diawali 'Because' sehingga menjadi anak kalimat (dependent clause) yang menggantung tanpa induk kalimat.",
				},
			},
		},

		// =========================================================================
		// TOPIK 2: Kalimat Nominal (To Be) & There is/are
		// =========================================================================
		{
			CategorySlug: "sentence-structure",
			Topic: models.GrammarTopic{
				Slug:                 "nominal-sentences-to-be-there-is-are",
				Title:                "Kalimat Nominal (To Be) & There is/are",
				CEFRLevel:            "A1",
				CEFRIsEstimated:      true,
				SourceType:           "local_book",
				SourceBook:           "Complete English Grammar (Pauzan, 2021)",
				SourceUnit:           "BAB 2, BAB 6, BAB 27",
				SourcePages:          "hal. 37, 133, 376",
				SecondarySourceBook:  "Oxford Guide (Ch. 2 §9, Ch. 11) & Cambridge Grammar Today",
				SecondarySourceUnit:  "be; there-is-there-s-and-there-are",
				SecondarySourcePages: "hal. 6, 104 + dictionary.cambridge.org",
				LearningOrder:        2,
				SimpleExplanation:    "Dalam bahasa Indonesia kita bisa berkata 'Saya mahasiswa' atau 'Ruangan ini dingin' tanpa kata kerja. Dalam kalimat pernyataan lengkap (tulisan standar) bahasa Inggris, predikat membutuhkan kata kerja; saat tidak ada aksi, kita memakai linking verb 'to be' (am/is/are/was/were) sebagai penyambung—inilah kalimat nominal. (Pengecualian konteks: frasa pendek seperti 'Great idea!', jawaban singkat 'Yes, ready', atau judul berita boleh tanpa verb.) Untuk menyatakan keberadaan sesuatu, kita memakai 'there is / there are'.",
				UsageFunction:        "Dipakai untuk mendeskripsikan identitas, sifat, kondisi, lokasi, dan fakta keberadaan benda/orang (misalnya saat menjelaskan situasi awal atau isi grafik di Writing).",
				CorePattern:          "Nominal: [Subject] + [am/is/are | was/were] + [Noun / Adjective / Place]  |  Keberadaan: [There is + Singular/Uncountable] / [There are + Plural]",
				RecognitionGuide:     "Cara mengenali di kalimat: (1) Jika setelah Subject langsung diikuti kata sifat ('important'), kata benda profesi ('a student'), atau lokasi ('on the table') pada kalimat pernyataan lengkap, pastikan ada 'be' di antaranya. (2) Pada pola 'There is/are', subjek aslinya berada SETELAH 'be'—jadi lihat kata benda di belakangnya untuk menentukan 'is' atau 'are'.",
				ConfusableComparison: "Jangan campurkan 'to be' dengan kata kerja aksi V1! 'I am work' adalah grammatically incorrect karena 'work' sudah menjadi kata kerja aksi (cukup 'I work'). Mengenai 'There is/are': dalam percakapan informal penutur asli sering memakai singkatan 'There's two books' (context-dependent / informal), tetapi bentuk penuh 'There is + plural' maupun pemakaiannya dalam tulisan formal/IELTS tetap keliru—gunakan 'There are two books'.",
				IELTSReadingTip:      "Dalam teks Reading, pola 'There is/are + Noun + keterangan tempat/waktu' sering dipakai untuk memperkenalkan fakta baru atau temuan survei dalam suatu paragraf.",
				IELTSWritingTip:      "Saat menulis Task 1 atau Task 2, pastikan kalimat pernyataan deskriptif seperti 'The chart is clear' tidak kehilangan 'is', dan gunakan 'There is a significant increase...' atau 'There are three main reasons...' dengan kesesuaian tunggal/jamak yang tepat.",
				IsPublished:          true,
			},
			Examples: []models.GrammarExample{
				{
					SortOrder:        1,
					IsCorrect:        true,
					SentenceEN:       "Clean water is essential for public health.",
					TranslationID:    "Air bersih sangat penting bagi kesehatan masyarakat.",
					PatternHighlight: "[Clean water] (S) + [is] (to be) + [essential] (Adjective)",
				},
				{
					SortOrder:        2,
					IsCorrect:        true,
					SentenceEN:       "There are three main reasons behind this trend.",
					TranslationID:    "Ada tiga alasan utama di balik tren ini.",
					PatternHighlight: "[There are] + [three main reasons] (Plural Noun)",
				},
				{
					SortOrder:        3,
					IsCorrect:        true,
					SentenceEN:       "There is a small cafe opposite the train station.",
					TranslationID:    "Ada sebuah kafe kecil di seberang stasiun kereta.",
					PatternHighlight: "[There is] + [a small cafe] (Singular Noun)",
				},
				{
					SortOrder:        4,
					IsCorrect:        false,
					SentenceEN:       "The traffic in Jakarta very busy every morning.",
					PatternHighlight: "Hilang 'is' sebelum 'very busy'",
					ErrorReason:      "Grammatically incorrect untuk kalimat pernyataan lengkap: karena 'very busy' adalah Adjective, wajib ada linking verb 'is' setelah 'The traffic'.",
				},
				{
					SortOrder:        5,
					IsCorrect:        false,
					SentenceEN:       "There is many students in the lecture hall.",
					PatternHighlight: "There is + many students",
					ErrorReason:      "Grammatically incorrect pada tulisan standar: 'many students' berbentuk jamak (plural), sehingga harus memakai 'There are', bukan 'There is'.",
				},
			},
			CommonMistakes: []models.GrammarCommonMistake{
				{
					SortOrder:     1,
					Title:         "Menghilangkan 'to be' sebelum Adjective pada kalimat pernyataan standar",
					WrongPattern:  "This essay very clear and useful.",
					RightPattern:  "This essay is very clear and useful.",
					ExplanationID: "Dalam kalimat pernyataan lengkap bahasa Inggris, Subject tidak langsung bertemu Adjective tanpa linking verb ('is/are/was/were'). (Pengecualian hanya berlaku pada seruan/catatan singkat seperti 'Very clear!')",
				},
				{
					SortOrder:     2,
					Title:         "Memasukkan 'to be' di depan kata kerja V1 biasa",
					WrongPattern:  "They are study English every night.",
					RightPattern:  "They study English every night.",
					ExplanationID: "Grammatically incorrect: bentuk 'am/is/are' tidak boleh dipasangkan langsung dengan V1 dasar ('study'). Gunakan V1 saja untuk kebiasaan, atau V-ing ('are studying') jika sedang berlangsung.",
				},
			},
			Questions: []models.GrammarPracticeQuestion{
				{
					SortOrder:     1,
					QuestionType:  "mcq",
					Prompt:        "Lengkapi kalimat ini untuk tulisan standar: '_____ several useful charts in the annual report.'",
					Options:       models.StringList{"There is", "There are", "It has", "There was"},
					CorrectAnswer: "There are",
					ExplanationID: "Subjek sebenarnya adalah 'several useful charts' (jamak/plural), jadi wajib memakai 'There are'. Pilihan 'There is' dan 'There was' hanya untuk subjek tunggal/uncountable, sedangkan 'It has' tidak tepat untuk menyatakan keberadaan umum.",
				},
				{
					SortOrder:     2,
					QuestionType:  "mcq",
					Prompt:        "Manakah kalimat nominal yang benar secara tata bahasa?",
					Options:       models.StringList{"The internet connection very fast today.", "The internet connection is very fast today.", "The internet connection does very fast today.", "The internet connection are very fast today."},
					CorrectAnswer: "The internet connection is very fast today.",
					ExplanationID: "'The internet connection' adalah subjek tunggal dan 'very fast' adalah Adjective, sehingga membutuhkan 'is'. Pilihan A tidak punya verb, C salah memakai kata bantu 'does', dan D memakai 'are' untuk subjek tunggal.",
				},
				{
					SortOrder:     3,
					QuestionType:  "mcq",
					Prompt:        "Pilih kalimat yang bebas dari kesalahan 'double verb' (to be + V1):",
					Options:       models.StringList{"Most workers are commute by train.", "Most workers is commute by train.", "Most workers commute by train.", "Most workers be commute by train."},
					CorrectAnswer: "Most workers commute by train.",
					ExplanationID: "'commute' sudah berupa kata kerja aksi (verbal sentence), jadi tidak boleh ditambah 'are/is/be' langsung di depan V1.",
				},
			},
		},

		// =========================================================================
		// TOPIK 3: Kata Benda, Plural, & Pronouns
		// =========================================================================
		{
			CategorySlug: "nouns-determiners",
			Topic: models.GrammarTopic{
				Slug:                 "nouns-plurals-and-pronouns",
				Title:                "Kata Benda (Countable/Uncountable), Plural & Pronouns",
				CEFRLevel:            "A1",
				CEFRIsEstimated:      true,
				SourceType:           "oxford_grammar",
				SourceBook:           "Oxford Guide to English Grammar",
				SourceUnit:           "Ch. 17, Ch. 20, Ch. 22",
				SourcePages:          "hal. 175, 213, 233",
				SecondarySourceBook:  "Complete English Grammar (Pauzan, 2021) & Cambridge",
				SecondarySourceUnit:  "BAB 33, 35, 113–114; nouns-countable-and-uncountable",
				SecondarySourcePages: "hal. 403, 415, 798, 850 + cambridge.org",
				LearningOrder:        3,
				SimpleExplanation:    "Topik ini membedakan kata benda yang bisa dihitung satu per satu (countable, punya bentuk jamak '-s/-es' atau bentuk tidak beraturan) dari kata benda yang umumnya diperlakukan sebagai satu kesatuan tanpa bentuk jamak standar (uncountable), serta cara mengganti kata benda dengan pronoun sesuai posisinya (subjek, objek, atau milik).",
				UsageFunction:        "Supaya kita tidak salah menambah '-s' pada uncountable noun umum seperti 'information' atau 'advice', sekaligus menjaga rujukan kata ganti ('they/them/their') tetap konsisten saat merujuk ulang kata benda.",
				CorePattern:          "Countable: [1 book -> 2 books / child -> children] | Uncountable umum: [information, advice, equipment, research (umumnya tanpa -s)] | Pronoun: [Subjek: I/they] + Verb + [Objek: me/them] | [Possessive: my/their + Noun]",
				RecognitionGuide:     "Cara mengenali dengan Chunking: (1) Perhatikan bentuk pronoun sesuai posisi terhadap Verb: di kiri Verb pakai Subject Pronoun ('He/They'), di kanan Verb atau setelah Preposisi pakai Object Pronoun ('him/them'). (2) Kenali kata uncountable inti A1–B2 seperti 'information, advice, equipment, homework, knowledge, traffic'—dalam bahasa Inggris standar kata-kata ini selalu diikuti verb tunggal.",
				ConfusableComparison: "Bedakan Possessive Adjective ('my, your, their' yang wajib diikuti Noun seperti 'their report') dengan Possessive Pronoun ('mine, yours, theirs' yang berdiri sendiri tanpa Noun seperti 'The report is theirs'). [Pengayaan]: Jangan memukul rata semua kata benda! Kata seperti 'research' memang hampir selalu uncountable dalam bahasa Inggris modern dan IELTS ('do research', bentuk 'researches' jarang & less natural—gunakan 'studies' jika ingin jamak), namun beberapa kata bisa berubah makna antara uncountable dan countable tergantung konteks (context-dependent), misalnya 'paper' (kertas, uncountable) vs 'two papers' (dua makalah/koran, countable).",
				IELTSReadingTip:      "Soal IELTS Reading sangat sering menguji 'pronoun reference' (misalnya menanyakan kata 'they', 'it', atau 'these' di paragraf merujuk ke Noun Phrase mana di kalimat sebelumnya). Selalu cek kecocokan tunggal/jamaknya!",
				IELTSWritingTip:      "Kata 'information', 'advice', 'evidence', 'equipment', dan 'research' sangat sering muncul di Writing Task 2. Menulis 'informations' atau 'advices' adalah grammatically incorrect, sedangkan untuk jamak penelitian lebih alami memakai 'studies' daripada 'researches' (less natural).",
				IsPublished:          true,
			},
			Examples: []models.GrammarExample{
				{
					SortOrder:        1,
					IsCorrect:        true,
					SentenceEN:       "The report gives useful information, and students can download it for free.",
					TranslationID:    "Laporan itu memberikan informasi yang bermanfaat, dan siswa dapat mengunduhnya secara gratis.",
					PatternHighlight: "[information] (Uncountable, no -s) | [it] (Object Pronoun)",
				},
				{
					SortOrder:        2,
					IsCorrect:        true,
					SentenceEN:       "Many children learn faster when teachers encourage them.",
					TranslationID:    "Banyak anak belajar lebih cepat ketika guru menyemangati mereka.",
					PatternHighlight: "[children] (Irregular Plural) | [them] (Object Pronoun)",
				},
				{
					SortOrder:        3,
					IsCorrect:        true,
					SentenceEN:       "Their study habits improved after they changed their schedule.",
					TranslationID:    "Kebiasaan belajar mereka membaik setelah mereka mengubah jadwal mereka.",
					PatternHighlight: "[Their + study habits] (Possessive Adj) | [they] (Subject)",
				},
				{
					SortOrder:        4,
					IsCorrect:        false,
					SentenceEN:       "The website offers many helpful advices and informations.",
					PatternHighlight: "advices / informations",
					ErrorReason:      "'advice' dan 'information' adalah uncountable nouns sehingga tidak boleh diberi akhiran '-s' maupun kata 'many'.",
				},
				{
					SortOrder:        5,
					IsCorrect:        false,
					SentenceEN:       "The teacher gave the feedback to I yesterday.",
					PatternHighlight: "to I",
					ErrorReason:      "Setelah preposisi 'to', kita wajib memakai Object Pronoun ('me'), bukan Subject Pronoun ('I').",
				},
			},
			CommonMistakes: []models.GrammarCommonMistake{
				{
					SortOrder:     1,
					Title:         "Menambahkan '-s' pada uncountable noun akademik",
					WrongPattern:  "We need more informations and equipments.",
					RightPattern:  "We need more information and equipment.",
					ExplanationID: "Kata seperti information, equipment, advice, furniture, dan homework diperlakukan sebagai massa tunggal (uncountable), gunakan 'a piece of' jika ingin menghitung satuannya.",
				},
				{
					SortOrder:     2,
					Title:         "Memakai Subject Pronoun ('I/he/they') di posisi Object setelah Verb atau Preposisi",
					WrongPattern:  "The teacher helped I with the task.",
					RightPattern:  "The teacher helped me with the task.",
					ExplanationID: "Grammatically incorrect: setelah kata kerja ('helped') atau kata depan ('for/to/with'), pronoun berada di posisi objek dan wajib memakai Object Pronoun ('me, him, them'), bukan 'I'.",
				},
			},
			Questions: []models.GrammarPracticeQuestion{
				{
					SortOrder:     1,
					QuestionType:  "mcq",
					Prompt:        "Pilih kalimat yang penggunaan kata bendanya paling tepat:",
					Options:       models.StringList{"She gave me some useful advices.", "She gave me a useful advice.", "She gave me some useful advice.", "She gave me many useful advice."},
					CorrectAnswer: "She gave me some useful advice.",
					ExplanationID: "'advice' adalah uncountable noun: tidak memakai akhiran '-s' ('advices' salah), tidak memakai 'a/an' ('a advice' salah), dan tidak memakai 'many' ('many advice' salah), melainkan 'some' atau 'a piece of'.",
				},
				{
					SortOrder:     2,
					QuestionType:  "mcq",
					Prompt:        "Lengkapi kalimat berikut: 'The students finished the notes and shared _____ with the class.'",
					Options:       models.StringList{"they", "their", "them", "theirs"},
					CorrectAnswer: "them",
					ExplanationID: "Posisi setelah Verb 'shared' adalah objek dan kata yang dirujuk adalah 'the notes' (jamak), maka kita memakai Object Pronoun 'them'. Pilihan 'they' adalah subjek, 'their' harus diikuti Noun, sedangkan 'theirs' berarti 'milik mereka' (tidak cocok dengan arti kalimat).",
				},
				{
					SortOrder:     3,
					QuestionType:  "mcq",
					Prompt:        "Manakah bentuk jamak tidak beraturan (irregular plural) yang benar?",
					Options:       models.StringList{"three childs", "two womans", "five people", "four tooths"},
					CorrectAnswer: "five people",
					ExplanationID: "Bentuk jamak tidak beraturan yang benar adalah 'children' (bukan childs), 'women' (bukan womans), 'people', dan 'teeth' (bukan tooths).",
				},
			},
		},

		// =========================================================================
		// TOPIK 4: Articles (a, an, the, Zero Article) & Demonstratives
		// =========================================================================
		{
			CategorySlug: "nouns-determiners",
			Topic: models.GrammarTopic{
				Slug:                 "articles-and-demonstratives",
				Title:                "Articles (a, an, the, Zero Article) & Demonstratives",
				CEFRLevel:            "A1",
				CEFRIsEstimated:      true,
				SourceType:           "oxford_grammar",
				SourceBook:           "Oxford Guide to English Grammar",
				SourceUnit:           "Ch. 19–20",
				SourcePages:          "hal. 198, 213",
				SecondarySourceBook:  "Complete English Grammar (Pauzan, 2021) & Cambridge",
				SecondarySourceUnit:  "BAB 5, BAB 26; a-an-and-the; this-that-these-those",
				SecondarySourcePages: "hal. 84, 371 + dictionary.cambridge.org",
				LearningOrder:        4,
				SimpleExplanation:    "Articles ('a/an/the') dan demonstratives ('this/that/these/those') adalah penunjuk di depan kata benda yang memberi tahu pembaca apakah benda itu masih umum/baru disebut ('a/an'), sudah spesifik diketahui bersama ('the'), atau menunjuk jarak/jumlah ('this/these' vs 'that/those').",
				UsageFunction:        "Karena bahasa Indonesia tidak memiliki padanan wajib untuk 'a/an/the', penguasaan determiner ini sangat krusial agar Noun Phrase bahasa Inggris Anda terdengar alami dan jelas rujukannya.",
				CorePattern:          "[a/an + Singular Countable Umum] | [the + Benda Spesifik / Sudah Disebut] | [Zero Article + Plural/Uncountable Umum] | [this/that + Singular] / [these/those + Plural]",
				RecognitionGuide:     "Cara mengenali dengan Pattern Recognition: (1) Kata benda tunggal yang bisa dihitung ('book, university, hour') hampir TIDAK PERNAH berdiri telanjang—wajib ada determiner di depannya ('a book', 'the book', 'this book', atau 'my book'). (2) Pilih 'a' vs 'an' berdasarkan BUNYI awal kata, bukan hurufnya ('an hour' karena bunyi /aʊ/, 'a university' karena bunyi /juː/).",
				ConfusableComparison: "Bandingkan 'the' vs Zero Article sesuai konteks (context-dependent): jika Anda menulis 'The technology makes communication easier' tanpa menjelaskan teknologi mana yang dimaksud sebelumnya, pembaca akan bingung karena kalimat pernyataan umum lebih tepat memakai Zero Article ('Technology makes communication easier'). Namun jika sebelumnya Anda sudah menyebut suatu inovasi spesifik (mis. 'We tested a new translation app. The technology makes communication easier'), maka 'The technology' menjadi BENAR karena merujuk teknologi tersebut. Jangan tertukar juga 'this/these' (dekat) dengan 'that/those' (jauh).",
				IELTSReadingTip:      "Perhatikan pola 'a + Noun' di kalimat pertama yang berubah menjadi 'the + Noun' atau 'this + Noun' di kalimat berikutnya—ini menandakan kedua kalimat membicarakan hal yang sama (sangat membantu soal True/False/Not Given).",
				IELTSWritingTip:      "Dua kesalahan article paling sering di Writing Task 2 adalah membiarkan kata benda tunggal tanpa article ('Government should build hospital' -> grammatically incorrect, seharusnya 'a hospital' atau 'hospitals') dan memakai 'the' saat membicarakan konsep umum di awal kalimat ('The education is important' -> kurang tepat konteks, seharusnya 'Education is important').",
				IsPublished:          true,
			},
			Examples: []models.GrammarExample{
				{
					SortOrder:        1,
					IsCorrect:        true,
					SentenceEN:       "She spent an hour reading a book at a local university.",
					TranslationID:    "Dia menghabiskan satu jam membaca sebuah buku di sebuah universitas setempat.",
					PatternHighlight: "[an hour] (bunyi vokal) | [a university] (bunyi /juː/)",
				},
				{
					SortOrder:        2,
					IsCorrect:        true,
					SentenceEN:       "I bought a dictionary yesterday, and the dictionary is very clear.",
					TranslationID:    "Saya membeli sebuah kamus kemarin, dan kamus itu sangat jelas.",
					PatternHighlight: "[a dictionary] (sebutan pertama) -> [the dictionary] (sudah spesifik)",
				},
				{
					SortOrder:        3,
					IsCorrect:        true,
					SentenceEN:       "These charts show monthly rainfall in three cities.",
					TranslationID:    "Grafik-grafik ini menunjukkan curah hujan bulanan di tiga kota.",
					PatternHighlight: "[These] (jamak dekat) + [charts] (plural)",
				},
				{
					SortOrder:        4,
					IsCorrect:        false,
					SentenceEN:       "She bought new laptop for her online class.",
					PatternHighlight: "bought new laptop (tanpa article/determiner)",
					ErrorReason:      "Grammatically incorrect: 'laptop' adalah singular countable noun sehingga tidak boleh berdiri tanpa determiner ('a new laptop', 'the new laptop', atau 'her new laptop').",
				},
				{
					SortOrder:        5,
					IsCorrect:        false,
					SentenceEN:       "This students need more practice in writing.",
					PatternHighlight: "This + students",
					ErrorReason:      "Grammatically incorrect: 'students' berbentuk jamak, sehingga demonstrative yang tepat adalah 'These' (atau 'Those'), bukan 'This'.",
				},
			},
			CommonMistakes: []models.GrammarCommonMistake{
				{
					SortOrder:     1,
					Title:         "Memilih 'a' vs 'an' dari huruf tertulis, bukan bunyinya",
					WrongPattern:  "an university / a honest answer",
					RightPattern:  "a university / an honest answer",
					ExplanationID: "'university' diawali bunyi konsonan /j/ ('yoo') sehingga memakai 'a', sedangkan 'honest' huruf 'h'-nya tidak dibaca sehingga diawali bunyi vokal dan memakai 'an'.",
				},
				{
					SortOrder:     2,
					Title:         "Memakai 'the' saat membicarakan konsep umum tanpa rujukan spesifik",
					WrongPattern:  "The cars cause air pollution in big cities. (konteks umum)",
					RightPattern:  "Cars cause air pollution in big cities.",
					ExplanationID: "Context-dependent: jika membicarakan mobil secara umum di awal paragraf, gunakan Zero Article ('Cars...'). 'The cars...' hanya dipakai jika merujuk kelompok mobil tertentu (misal 'The cars in this parking area...').",
				},
			},
			Questions: []models.GrammarPracticeQuestion{
				{
					SortOrder:     1,
					QuestionType:  "mcq",
					Prompt:        "Pilih pasangan article yang benar: 'He waited for _____ hour near _____ European museum.'",
					Options:       models.StringList{"a / an", "an / a", "an / an", "a / a"},
					CorrectAnswer: "an / a",
					ExplanationID: "'hour' berbunyi vokal (/aʊə/) sehingga wajib memakai 'an'; 'European' berbunyi konsonan /j/ ('yoor...') sehingga memakai 'a'. Pilihan lain salah memilih bunyi awalnya.",
				},
				{
					SortOrder:     2,
					QuestionType:  "mcq",
					Prompt:        "Untuk kalimat pembuka esai yang membahas pendidikan secara umum (bukan sistem di negara tertentu), manakah kalimat yang paling tepat?",
					Options:       models.StringList{"The education is essential for economic growth.", "An education is essential for an economic growth.", "Education is essential for economic growth.", "These education is essential for economic growth."},
					CorrectAnswer: "Education is essential for economic growth.",
					ExplanationID: "Untuk konsep umum (uncountable abstract noun), gunakan Zero Article tanpa 'the'. Pilihan A tidak sesuai konteks pernyataan umum, pilihan B salah memakai 'an' sebelum uncountable 'economic growth', dan pilihan D salah memasangkan plural 'These' dengan singular 'education'.",
				},
				{
					SortOrder:     3,
					QuestionType:  "mcq",
					Prompt:        "Lengkapi kalimat berikut: 'Please compare _____ two graphs on page 10.'",
					Options:       models.StringList{"this", "that", "these", "a"},
					CorrectAnswer: "these",
					ExplanationID: "'two graphs' berbentuk jamak (plural), sehingga harus memakai demonstrative jamak 'these'. Pilihan 'this', 'that', dan 'a' hanya untuk benda tunggal.",
				},
			},
		},
	}
}
