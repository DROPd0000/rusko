// Writes how a Russian word sounds in Latin letters: 'соба+ка' -> 'sabáka', 'ло+дка' -> 'lótka'.
// The accent marks the stressed vowel. Besides spelling the letters out, it applies the main sound rules:
// unstressed о sounds "a", and consonants lose or gain voice at the end of a word or before another consonant.
// If the stress isn't known (words translated by the Mac model), о stays "o" and there's no accent.
const SOUND = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya' };
const DEVOICE = { б: 'п', в: 'ф', г: 'к', д: 'т', ж: 'ш', з: 'с' };
const VOICE = { п: 'б', ф: 'в', к: 'г', т: 'д', ш: 'ж', с: 'з' };
const VOWELS = 'аеёиоуыэюя';
const PREPOSITIONS = ['в', 'из', 'под', 'над', 'без', 'от', 'с', 'к', 'для', 'на', 'по', 'до', 'за']; // said together with the next word

function soundWord(word) {
  const w = word.replace(/стн/g, 'сн').replace(/здн/g, 'зн').replace(/лнц/g, 'нц').replace(/рдц/g, 'рц').replace(/цц/g, 'ц'); // silent and double letters
  const ch = []; let stress = -1;
  for (const c of w) { if (c === '+') stress = ch.length - 1; else ch.push(c); }
  if (stress < 0) stress = ch.indexOf('ё');
  const syllables = ch.filter(c => VOWELS.includes(c)).length;
  const prep = PREPOSITIONS.includes(ch.join(''));

  // Consonants take the voice of the one after them, so go from the end backwards.
  const snd = ch.slice();
  for (let i = ch.length - 1; i >= 0; i--) {
    let j = i + 1; while (ch[j] === 'ь' || ch[j] === 'ъ') j++;
    const next = snd[j];
    if (next === undefined ? !prep : 'пфктшсхцчщ'.includes(next)) snd[i] = DEVOICE[snd[i]] || snd[i];
    else if (next && 'бгджз'.includes(next)) snd[i] = VOICE[snd[i]] || snd[i];
  }

  return snd.map((c, i) => {
    const prev = ch[i - 1];
    let s = SOUND[c] === undefined ? c : SOUND[c];
    if (c === 'о' && stress >= 0 && i !== stress) s = 'a';
    if (c === 'е' && (!prev || (VOWELS + 'ьъ').includes(prev))) s = 'ye';
    if (c === 'ё' && prev && 'жшчщ'.includes(prev)) s = 'o';
    if (c === 'й' && prev === 'ы') s = '';
    return i === stress && syllables > 1 ? s.replace(/[aeiouy]$/, v => v + '\u0301') : s;
  }).join('').normalize('NFC');
}
const pronounce = ru => String(ru || '').toLowerCase().replace(/\u0301/g, '+').replace(/[а-яё+]+/g, soundWord);
