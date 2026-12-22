/**
 * Hindi-script words that matter to the safety checks, in the Latin spelling those checks already read.
 * Speech to text (and some keyboards) write "हाँ, order कर दो" where a typed message says "haan, order kar do".
 * Not a translator: unknown words are left as they are, and the model always sees the original text.
 */
const WORDS: Record<string, string> = {
  // yes
  हाँ: "haan", हां: "haan", हा: "haan", जी: "ji", ठीक: "theek", है: "hai", कर: "kar", करो: "karo", करें: "karo", दो: "do", दीजिए: "do", चलो: "chalo",
  ओके: "ok", यस: "yes", कन्फर्म: "confirm", कंफर्म: "confirm",
  // no, wait, change
  नहीं: "nahi", नही: "nahi", ना: "nahi", न: "nahi", मत: "mat", नो: "no", रुको: "ruko", रुकिए: "ruko", रहने: "rehne", लेकिन: "lekin", मगर: "lekin", पर: "lekin", और: "aur",
  बदल: "badal", बदलो: "badal", हटा: "hata", हटाओ: "hata", क्या: "kya", कैंसल: "cancel", कैंसिल: "cancel", रद्द: "cancel", बंद: "band", चाहिए: "chahiye",
  // price limits
  से: "se", कम: "kam", के: "ke", अंदर: "andar", अन्दर: "andar", नीचे: "neeche", तक: "tak", बजट: "budget", हज़ार: "k", प्रति: "per", प्लेट: "plate",
  रुपये: "rupees", रुपए: "rupees", रुपया: "rupees", रूपये: "rupees", रुपयों: "rupees", ज़्यादा: "zyada", महंगा: "mehnga", कोई: "koi", भी: "bhi", प्राइस: "price",
  // amounts that are not prices
  मिनट: "minutes", मिनटों: "minutes", घंटा: "hours", घंटे: "hours", लोग: "people", लोगों: "people", कैलोरी: "calories",
};
// "ज़" can be stored as one character or two, and is often typed without its dot.
const plain = (s: string) => s.normalize("NFD").replace(/\u093c/g, "");
const LOOKUP = new Map(Object.entries(WORDS).map(([hindi, latin]) => [plain(hindi), latin]));

export function latinWords(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u0900-\u0963\u0970-\u097f]+/g, (word) => LOOKUP.get(plain(word)) ?? word);
}
