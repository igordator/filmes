// =====================================================================
//  FILMES — temas festivos (por país)
//  Calendário de festas + efeitos subtis e interativos num <canvas>.
//  Sem rede, sem bibliotecas, sem dados pessoais. Pára quando a app está
//  escondida e respeita "reduzir movimento" do sistema.
// =====================================================================
(() => {
  'use strict';

  // ---------------------------------------------------------------- datas
  const D = (y, m, d) => new Date(y, m - 1, d);
  const add = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
  const day0 = (dt) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  function easter(y) {   // Páscoa (algoritmo de Meeus) — só para calcular o Carnaval
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return D(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
  }
  const nthWeekday = (y, m, wd, n) => { const off = (wd - D(y, m, 1).getDay() + 7) % 7; return D(y, m, 1 + off + 7 * (n - 1)); };
  const lastWeekday = (y, m, wd) => { const last = D(y, m + 1, 0); return add(last, -((last.getDay() - wd + 7) % 7)); };
  const around = (dt, before = 1, after = 0) => [add(dt, -before), add(dt, after)];
  const carnival = (y, before = 4) => around(add(easter(y), -47), before, 0);       // até terça-feira de Carnaval
  function oktoberfest(y) {   // acaba no 1.º domingo de outubro (ou a 3 de outubro, se for depois) e começa 15 dias antes
    const sun = nthWeekday(y, 10, 0, 1);
    return [add(sun, -15), sun < D(y, 10, 3) ? D(y, 10, 3) : sun];
  }

  // ---------------------------------------------------------------- países
  const COUNTRIES = {
    PT: { flag: '🇵🇹', pt: 'Portugal', en: 'Portugal', inPt: 'em Portugal', inEn: 'in Portugal', ofPt: 'de Portugal', mini: 'linear-gradient(90deg, #046a38 0 40%, #da291c 40% 100%)', colors: ['#046a38', '#da291c', '#ffe900'] },
    BR: { flag: '🇧🇷', pt: 'Brasil', en: 'Brazil', inPt: 'no Brasil', inEn: 'in Brazil', ofPt: 'do Brasil', mini: 'radial-gradient(circle, #3b6fd6 0 26%, #ffdf00 27% 46%, #009c3b 47%)', colors: ['#009c3b', '#ffdf00', '#3b6fd6'] },
    ES: { flag: '🇪🇸', pt: 'Espanha', en: 'Spain', inPt: 'em Espanha', inEn: 'in Spain', ofPt: 'de Espanha', mini: 'linear-gradient(#c60b1e 0 25%, #ffc400 25% 75%, #c60b1e 75%)', colors: ['#c60b1e', '#ffc400'] },
    FR: { flag: '🇫🇷', pt: 'França', en: 'France', inPt: 'em França', inEn: 'in France', ofPt: 'de França', mini: 'linear-gradient(90deg, #2f6fd6 0 33.3%, #ffffff 33.3% 66.6%, #ef4135 66.6%)', colors: ['#2f6fd6', '#ffffff', '#ef4135'] },
    GB: { flag: '🇬🇧', pt: 'Reino Unido', en: 'United Kingdom', inPt: 'no Reino Unido', inEn: 'in the UK', ofPt: 'do Reino Unido', mini: 'linear-gradient(#c8102e, #c8102e) center / 100% 20% no-repeat, linear-gradient(90deg, transparent 40%, #c8102e 40% 60%, transparent 60%), linear-gradient(#fff, #fff) center / 100% 36% no-repeat, linear-gradient(90deg, #2a4cb3 0 34%, #fff 34% 66%, #2a4cb3 66%)', colors: ['#2a4cb3', '#ffffff', '#c8102e'] },
    US: { flag: '🇺🇸', pt: 'Estados Unidos', en: 'United States', inPt: 'nos Estados Unidos', inEn: 'in the US', ofPt: 'dos Estados Unidos', mini: 'linear-gradient(#4a5bd4, #4a5bd4) 0 0 / 48% 54% no-repeat, repeating-linear-gradient(#b22234 0 14.3%, #ffffff 14.3% 28.6%)', colors: ['#b22234', '#ffffff', '#4a5bd4'] },
    DE: { flag: '🇩🇪', pt: 'Alemanha', en: 'Germany', inPt: 'na Alemanha', inEn: 'in Germany', ofPt: 'da Alemanha', mini: 'linear-gradient(#222 0 33.3%, #dd0000 33.3% 66.6%, #ffce00 66.6%)', colors: ['#3a3a3a', '#dd0000', '#ffce00'] },
    IT: { flag: '🇮🇹', pt: 'Itália', en: 'Italy', inPt: 'em Itália', inEn: 'in Italy', ofPt: 'de Itália', mini: 'linear-gradient(90deg, #009246 0 33.3%, #ffffff 33.3% 66.6%, #ce2b37 66.6%)', colors: ['#009246', '#ffffff', '#ce2b37'] },
  };

  // ---------------------------------------------------------------- festas
  // range(y) → [início, fim] (inclusive). Ganha a mais curta quando duas se sobrepõem.
  // fx: efeito · movies: o que mostrar na fila «filmes para esta época»
  const XMAS_LOCAL = { PT: 'Feliz Natal!', BR: 'Feliz Natal!', ES: '¡Feliz Navidad!', FR: 'Joyeux Noël !', GB: 'Merry Christmas!', US: 'Merry Christmas!', DE: 'Frohe Weihnachten!', IT: 'Buon Natale!' };
  const NY_LOCAL = { PT: 'Feliz Ano Novo!', BR: 'Feliz Ano Novo! Bom Réveillon!', ES: '¡Feliz Año Nuevo! 🍇 Las doce uvas', FR: 'Bonne année !', GB: 'Happy New Year!', US: 'Happy New Year!', DE: 'Frohes neues Jahr! Guten Rutsch!', IT: 'Buon anno!' };
  const HW_LOCAL = { PT: 'Doçura ou travessura?', BR: 'Gostosuras ou travessuras?', ES: '¿Truco o trato?', FR: 'Des bonbons ou un sort !', GB: 'Trick or treat!', US: 'Trick or treat!', DE: 'Süßes oder Saures!', IT: 'Dolcetto o scherzetto?' };
  const VAL_LOCAL = { PT: 'Dia dos Namorados', BR: 'Dia dos Namorados', ES: 'Día de los Enamorados', FR: 'Fête des amoureux', GB: "Valentine's Day", US: "Valentine's Day", DE: 'Valentinstag', IT: 'Festa degli innamorati' };
  const CARN_LOCAL = { PT: 'É Carnaval, ninguém leva a mal!', BR: 'Bora pro bloco!', ES: '¡Viva el Carnaval!', FR: 'Vive le Carnaval de Nice !', US: 'Laissez les bons temps rouler!', DE: 'Helau! Alaaf!', IT: 'A Carnevale ogni scherzo vale!' };
  const ALL = Object.keys(COUNTRIES);

  const FESTAS = [
    { id: 'natal', ui: 'snow', countries: ALL, range: (y) => [D(y, 12, 1), D(y, 12, 26)], main: (y) => D(y, 12, 25), chip: '🎄',
      name: { pt: 'Natal', en: 'Christmas' }, hello: { pt: 'Boas festas! 🎄', en: 'Happy holidays! 🎄' }, local: XMAS_LOCAL,
      fx: { kind: 'snow', lights: true, tint: ['#c8102e', '#0f7a3c'] }, movies: { keyword: 'christmas' } },
    { id: 'ano-novo', ui: 'gold', countries: ALL, range: (y) => [D(y, 12, 27), D(y + 1, 1, 1)], chip: '🎆',
      name: { pt: 'Ano Novo', en: "New Year's" }, hello: { pt: 'Feliz Ano Novo! 🥂', en: 'Happy New Year! 🥂' }, local: NY_LOCAL,
      fx: { kind: 'fireworks', colors: ['#ffd36b', '#ffffff', '#ff7ab6', '#7ad7ff'], extra: { ES: '🍇' }, tint: ['#b8860b', '#4b3cff'] }, movies: { keyword: "new year's eve" } },
    { id: 'halloween', ui: 'spooky', countries: ALL, range: (y) => [D(y, 10, 25), D(y, 10, 31)], chip: '🎃',
      name: { pt: 'Halloween', en: 'Halloween' }, hello: { pt: 'Feliz Halloween! 🎃', en: 'Happy Halloween! 🎃' }, local: HW_LOCAL,
      fx: { kind: 'fly', emojis: ['🦇'], tint: ['#ff7518', '#6b2fbf'] }, movies: { keyword: 'halloween', genre: 27 } },
    { id: 'namorados', ui: 'love', countries: ALL.filter((c) => c !== 'BR'), range: (y) => [D(y, 2, 11), D(y, 2, 14)], chip: '💘',
      name: { pt: 'Dia dos Namorados', en: "Valentine's Day" }, hello: { pt: 'Feliz Dia dos Namorados! 💘', en: "Happy Valentine's Day! 💘" }, local: VAL_LOCAL,
      fx: { kind: 'up', emojis: ['💗', '💕', '❤️'], tint: ['#ff4d8d', '#ff9ac1'] }, movies: { genre: 10749 } },
    { id: 'namorados-br', ui: 'love', countries: ['BR'], range: (y) => [D(y, 6, 9), D(y, 6, 12)], chip: '💘',
      name: { pt: 'Dia dos Namorados', en: "Brazilian Valentine's Day" }, hello: { pt: 'Feliz Dia dos Namorados! 💘', en: "Happy Valentine's Day! 💘" }, local: VAL_LOCAL,
      fx: { kind: 'up', emojis: ['💗', '💕', '❤️'], tint: ['#ff4d8d', '#ff9ac1'] }, movies: { genre: 10749 } },
    { id: 'carnaval', ui: 'confetti', countries: ['PT', 'BR', 'ES', 'FR', 'US', 'DE', 'IT'], range: (y) => carnival(y), chip: '🎭',
      name: { pt: 'Carnaval', en: 'Carnival' }, hello: { pt: 'Bom Carnaval! 🎭', en: 'Happy Carnival! 🎭' }, local: CARN_LOCAL,
      fx: { kind: 'confetti', colors: ['#ff3d7f', '#ffd400', '#00d1b2', '#7c5cff', '#ff8a00'], byCountry: { US: ['#6b2fbf', '#1f9d55', '#f2c200'], IT: null }, extra: { IT: '🎭', BR: '🪇' }, tint: ['#ff3d7f', '#7c5cff'] },
      movies: { keyword: 'carnival' } },
    // ---- Portugal
    { id: 'pt-25abril', ui: 'flag cravo', countries: ['PT'], range: (y) => around(D(y, 4, 25)), chip: '🌺',
      name: { pt: '25 de Abril', en: 'Freedom Day (25 April)' }, hello: { pt: '25 de Abril, sempre! 🎉', en: 'Freedom Day 🎉' }, local: { PT: 'Grândola, vila morena 🎶' },
      fx: { kind: 'down', sprite: 'cravo', ribbon: true, tint: ['#da291c', '#046a38'] }, movies: { country: 'PT' } },
    { id: 'pt-10junho', ui: 'flag', countries: ['PT'], range: (y) => around(D(y, 6, 10)), chip: '🇵🇹',
      name: { pt: 'Dia de Portugal', en: 'Portugal Day' }, hello: { pt: 'Feliz Dia de Portugal! 🎉', en: 'Happy Portugal Day! 🎉' }, local: { PT: 'Dia de Portugal, de Camões e das Comunidades' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'PT' } },
    { id: 'pt-5outubro', ui: 'flag', countries: ['PT'], range: (y) => around(D(y, 10, 5)), chip: '🇵🇹',
      name: { pt: 'Implantação da República', en: 'Republic Day (Portugal)' }, hello: { pt: 'Viva a República! 🎉', en: 'Happy Republic Day! 🎉' }, local: { PT: '5 de Outubro de 1910' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'PT' } },
    { id: 'pt-1dezembro', ui: 'flag', countries: ['PT'], range: (y) => [D(y, 12, 1), D(y, 12, 1)], chip: '🇵🇹',
      name: { pt: 'Restauração da Independência', en: 'Restoration of Independence' }, hello: { pt: 'Viva a Independência! 🎉', en: 'Independence Restoration Day 🎉' }, local: { PT: '1 de Dezembro de 1640' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'PT' } },
    // ---- Brasil
    { id: 'br-7setembro', ui: 'flag', countries: ['BR'], range: (y) => around(D(y, 9, 7)), chip: '🇧🇷',
      name: { pt: 'Independência do Brasil', en: 'Brazilian Independence Day' }, hello: { pt: 'Viva o 7 de Setembro! 🎉', en: 'Happy Independence Day! 🎉' }, local: { BR: 'Independência ou morte!' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'BR' } },
    { id: 'br-15novembro', ui: 'flag', countries: ['BR'], range: (y) => around(D(y, 11, 15)), chip: '🇧🇷',
      name: { pt: 'Proclamação da República', en: 'Republic Day (Brazil)' }, hello: { pt: 'Viva a República! 🎉', en: 'Happy Republic Day! 🎉' }, local: { BR: '15 de novembro de 1889' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'BR' } },
    // ---- Espanha
    { id: 'es-tomatina', ui: 'tomato', countries: ['ES'], range: (y) => around(lastWeekday(y, 8, 3)), chip: '🍅',
      name: { pt: 'La Tomatina', en: 'La Tomatina' }, hello: { pt: 'É dia da Tomatina! 🍅', en: "It's La Tomatina! 🍅" }, local: { ES: '¡Tomates por todas partes! (Buñol)' },
      fx: { kind: 'down', emojis: ['🍅'], splat: true, tint: ['#e63b2e', '#ffb3a7'] }, movies: { country: 'ES' } },
    { id: 'es-12octubre', ui: 'flag', countries: ['ES'], range: (y) => around(D(y, 10, 12)), chip: '🇪🇸',
      name: { pt: 'Festa Nacional de Espanha', en: 'Spain National Day' }, hello: { pt: 'Feliz Dia de Espanha! 🎉', en: 'Happy National Day! 🎉' }, local: { ES: '¡Feliz Fiesta Nacional!' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'ES' } },
    { id: 'es-constitucion', ui: 'flag', countries: ['ES'], range: (y) => [D(y, 12, 6), D(y, 12, 6)], chip: '🇪🇸',
      name: { pt: 'Dia da Constituição', en: 'Constitution Day (Spain)' }, hello: { pt: 'Dia da Constituição 🎉', en: 'Constitution Day 🎉' }, local: { ES: 'Día de la Constitución' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'ES' } },
    // ---- França
    { id: 'fr-musique', ui: 'music', countries: ['FR'], range: (y) => around(D(y, 6, 21)), chip: '🎶',
      name: { pt: 'Festa da Música', en: 'Fête de la Musique' }, hello: { pt: 'Feliz Festa da Música! 🎶', en: 'Happy Fête de la Musique! 🎶' }, local: { FR: 'Faites de la musique !' },
      fx: { kind: 'up', notes: true, tint: ['#7c5cff', '#00d1b2'] }, movies: { genre: 10402 } },
    { id: 'fr-14juillet', ui: 'flag gold', countries: ['FR'], range: (y) => around(D(y, 7, 14)), chip: '🇫🇷',
      name: { pt: '14 de Julho', en: 'Bastille Day' }, hello: { pt: 'Feliz 14 de Julho! 🎉', en: 'Happy Bastille Day! 🎉' }, local: { FR: 'Bonne fête nationale !' },
      fx: { kind: 'fireworks', flag: true, ribbon: true }, movies: { country: 'FR' } },
    // ---- Reino Unido
    { id: 'gb-bonfire', ui: 'ember', countries: ['GB'], range: (y) => around(D(y, 11, 5)), chip: '🔥',
      name: { pt: 'Noite das Fogueiras', en: 'Bonfire Night' }, hello: { pt: 'Feliz Bonfire Night! 🔥', en: 'Happy Bonfire Night! 🔥' }, local: { GB: 'Remember, remember the fifth of November' },
      fx: { kind: 'fireworks', colors: ['#ff8a00', '#ffd36b', '#ff4d2e', '#ffffff'], tint: ['#ff6a00', '#3a1c00'] }, movies: { country: 'GB' } },
    // ---- Estados Unidos
    { id: 'us-4july', ui: 'flag gold', countries: ['US'], range: (y) => around(D(y, 7, 4), 2), chip: '🎆',
      name: { pt: '4 de Julho', en: 'Independence Day' }, hello: { pt: 'Feliz 4 de Julho! 🎉', en: 'Happy Fourth of July! 🎉' }, local: { US: 'Happy Fourth!' },
      fx: { kind: 'fireworks', flag: true, ribbon: true }, movies: { country: 'US' } },
    { id: 'us-thanksgiving', ui: 'autumn', countries: ['US'], range: (y) => around(nthWeekday(y, 11, 4, 4), 3), chip: '🦃',
      name: { pt: 'Dia de Ação de Graças', en: 'Thanksgiving' }, hello: { pt: 'Feliz Thanksgiving! 🦃', en: 'Happy Thanksgiving! 🦃' }, local: { US: 'Gobble gobble! 🥧' },
      fx: { kind: 'down', emojis: ['🍂', '🍁'], tint: ['#d2691e', '#8b4513'] }, movies: { keyword: 'thanksgiving' } },
    // ---- Alemanha
    { id: 'de-oktoberfest', ui: 'bavaria', countries: ['DE'], range: oktoberfest, main: (y) => oktoberfest(y)[0], chip: '🥨',
      name: { pt: 'Oktoberfest', en: 'Oktoberfest' }, hello: { pt: "O'zapft is! 🍻", en: "O'zapft is! 🍻" }, local: { DE: 'Prost! 🍻' },
      fx: { kind: 'down', emojis: ['🥨', '🍂'], bavaria: true, tint: ['#1e7fd6', '#ffffff'] }, movies: { country: 'DE' } },
    { id: 'de-einheit', ui: 'flag', countries: ['DE'], range: (y) => around(D(y, 10, 3)), chip: '🇩🇪',
      name: { pt: 'Dia da Unidade Alemã', en: 'German Unity Day' }, hello: { pt: 'Dia da Unidade Alemã 🎉', en: 'German Unity Day 🎉' }, local: { DE: 'Tag der Deutschen Einheit' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'DE' } },
    { id: 'de-mauerfall', ui: 'flag gold', countries: ['DE'], range: (y) => [D(y, 11, 9), D(y, 11, 9)], chip: '🧱',
      name: { pt: 'Queda do Muro de Berlim', en: 'Fall of the Berlin Wall' }, hello: { pt: 'O Muro caiu a 9 de novembro de 1989 🧱', en: 'The Wall fell on 9 November 1989 🧱' }, local: { DE: 'Mauerfall, 1989' },
      fx: { kind: 'fireworks', flag: true }, movies: { country: 'DE' } },
    // ---- Itália
    { id: 'it-liberazione', ui: 'flag', countries: ['IT'], range: (y) => around(D(y, 4, 25)), chip: '🇮🇹',
      name: { pt: 'Dia da Libertação', en: 'Liberation Day (Italy)' }, hello: { pt: 'Feliz Dia da Libertação! 🎉', en: 'Happy Liberation Day! 🎉' }, local: { IT: 'Festa della Liberazione' },
      fx: { kind: 'confetti', flag: true, ribbon: true }, movies: { country: 'IT' } },
    { id: 'it-repubblica', ui: 'flag', countries: ['IT'], range: (y) => around(D(y, 6, 2)), chip: '🇮🇹',
      name: { pt: 'Festa da República', en: 'Republic Day (Italy)' }, hello: { pt: 'Feliz Festa da República! 🎉', en: 'Happy Republic Day! 🎉' }, local: { IT: 'Festa della Repubblica' },
      fx: { kind: 'confetti', flag: true, ribbon: true, frecce: true }, movies: { country: 'IT' } },
  ];

  // contagem decrescente para o dia principal da festa
  function countdown(f, now = new Date()) {
    if (!f) return null;
    const t = day0(now);
    for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
      const [a, b] = f.range(y);
      if (t < a || t > b) continue;
      const m = f.main ? f.main(y) : b;
      return { target: m, ms: m - now, days: Math.round((day0(m) - t) / 864e5), today: +day0(m) === +t, past: t > day0(m) };
    }
    return null;
  }

  // ---------------------------------------------------------------- sons
  // Sons próprios (pasta sons/), feitos a partir de gravações CC0 transformadas — ver sons/CREDITOS.txt
  const SOUNDS = {
    natal: { tap: 'guizos', big: 'natal', bulb: 'tim' },
    'ano-novo': { tap: 'fogo', big: 'fogo-grande' },
    halloween: { tap: 'asas', big: 'assombrado' },
    namorados: { tap: 'plim', big: 'amor', bulb: 'plim' },
    'namorados-br': { tap: 'plim', big: 'amor', bulb: 'plim' },
    carnaval: { tap: 'pop', big: 'carnaval' },
    'es-tomatina': { tap: 'splat', big: 'splats' },
    'fr-musique': { tap: 'nota', big: 'musica', bulb: 'nota', scale: true },
    'gb-bonfire': { tap: 'brasas', big: 'fogo-grande' },
    'us-thanksgiving': { tap: 'folhas', big: 'outono' },
    'de-oktoberfest': { tap: 'brinde', big: 'brinde-grande', bulb: 'brinde' },
  };
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];          // pentatónica: qualquer ordem soa bem
  const SND = { ctx: null, master: null, bufs: new Map(), loading: new Map(), on: true, voices: 0, lastTap: 0, note: 0 };
  const sounds = () => (active && (SOUNDS[active.id] || (active.fx.kind === 'fireworks' ? { tap: 'fogo', big: 'fogo-grande' } : { tap: 'pop', big: 'nacional' }))) || {};
  function audio() {
    if (!SND.on) return null;
    if (!SND.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      SND.ctx = new C(); SND.master = SND.ctx.createGain(); SND.master.gain.value = 0.5; SND.master.connect(SND.ctx.destination);
    }
    if (SND.ctx.state === 'suspended') SND.ctx.resume().catch(() => {});
    return SND.ctx;
  }
  function loadSound(name) {
    if (SND.bufs.has(name)) return Promise.resolve(SND.bufs.get(name));
    if (SND.loading.has(name)) return SND.loading.get(name);
    const c = audio(); if (!c) return Promise.resolve(null);
    const p = fetch(`sons/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('som'))))
      .then((b) => new Promise((res, rej) => c.decodeAudioData(b, res, rej)))
      .then((buf) => { SND.bufs.set(name, buf); return buf; })
      .catch(() => null)
      .finally(() => SND.loading.delete(name));
    SND.loading.set(name, p);
    return p;
  }
  function preloadSounds() { const s = sounds(); [s.tap, s.big, s.bulb].filter(Boolean).forEach(loadSound); }
  async function play(name, { x = null, rate = 1, gain = 1 } = {}) {
    if (!name || !SND.on || SND.voices > 7) return;
    const c = audio(); if (!c) return;
    const buf = SND.bufs.get(name) || await loadSound(name);
    if (!buf) return;
    const src = c.createBufferSource();
    src.buffer = buf; src.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 0.07);   // nunca soa igual duas vezes
    const g = c.createGain(); g.gain.value = gain; src.connect(g);
    let out = g;
    if (x !== null && c.createStereoPanner) {                // o som vem do lado onde tocaste
      const pn = c.createStereoPanner(); pn.pan.value = Math.max(-0.7, Math.min(0.7, (x / (W || window.innerWidth)) * 2 - 1)); g.connect(pn); out = pn;
    }
    out.connect(SND.master);
    SND.voices++; src.onended = () => { SND.voices--; };
    src.start();
  }
  function tapSound(x) {
    const now = performance.now(), s = sounds();
    if (now - SND.lastTap < 90) return;
    SND.lastTap = now;
    if (s.scale) { play(s.tap, { x, rate: 2 ** (SCALE[SND.note++ % SCALE.length] / 12) }); return; }
    play(s.tap, { x, gain: 0.8 });
  }
  function setSound(on) { SND.on = !!on; if (!on && SND.ctx) SND.ctx.suspend().catch(() => {}); }

  function occurrences(f, y) {   // ocorrências que tocam o ano y (o Ano Novo atravessa o ano)
    return [y - 1, y].map((yy) => f.range(yy)).filter(([a, b]) => b >= D(y, 1, 1) && a <= D(y, 12, 31));
  }
  function current(country, now = new Date()) {
    const t = day0(now);
    let best = null, bestLen = Infinity;
    for (const f of FESTAS) {
      if (!f.countries.includes(country)) continue;
      for (const [a, b] of occurrences(f, t.getFullYear())) {
        if (t >= a && t <= b) { const len = b - a; if (len < bestLen) { best = f; bestLen = len; } }
      }
    }
    return best;
  }
  function upcoming(country, now = new Date()) {   // próximos 12 meses
    const t = day0(now), lim = add(t, 366), out = [];
    for (const f of FESTAS) {
      if (!f.countries.includes(country)) continue;
      for (const y of [t.getFullYear(), t.getFullYear() + 1]) for (const [a, b] of occurrences(f, y)) {
        if (b >= t && a <= lim && !out.some((o) => o.f === f && +o.a === +a)) out.push({ f, a, b });
      }
    }
    return out.sort((x, y) => x.a - y.a);
  }

  // ---------------------------------------------------------------- efeitos
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cv = null, ctx = null, W = 0, H = 0, DPR = 1, raf = 0, last = 0, parts = [], cfg = null, active = null, country = 'PT';
  let ptr = { x: -999, y: -999, t: 0, vx: 0, vy: 0 }, nextAmbientFx = 0, nextVisit = 0, lastTrail = 0, windX = 0, ledges = [], ledgeAt = 0, lastScrollY = 0, landedN = 0, decorEls = [], listeners = [];
  const sprites = new Map();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function sprite(key, size, draw) {
    const k = `${key}:${size}`;
    if (sprites.has(k)) return sprites.get(k);
    const c = document.createElement('canvas');
    const px = Math.ceil(size * DPR * 1.3);
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.scale(DPR, DPR);
    draw(g, size * 1.3);
    sprites.set(k, c);
    return c;
  }
  const emojiSprite = (e, size) => sprite(`e${e}`, size, (g, s) => {
    g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, s / 2, s / 2 + size * 0.06);
  });
  const noteSprite = (n, size, color) => sprite(`n${n}${color}`, size, (g, s) => {
    g.font = `700 ${size}px system-ui,sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, s / 2, s / 2);
  });
  // ❄ floco suave (desfocado) e cristal de 6 braços com raminhos (3 variantes)
  const softFlake = (r) => sprite(`sf${Math.round(r * 4)}`, Math.max(3, Math.ceil(r * 5)), (g, s) => {
    const c = s / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(215,232,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const crystal = (size, v) => sprite(`cr${v}:${size}`, size, (g, s) => {
    const R = s * 0.4;
    g.translate(s / 2, s / 2);
    g.strokeStyle = 'rgba(255,255,255,.96)'; g.lineWidth = Math.max(0.7, s / 24); g.lineCap = 'round';
    g.shadowColor = 'rgba(185,215,255,.95)'; g.shadowBlur = s / 7;
    const br = [[0.42, 0.3, 0.7, 0.2], [0.55, 0.36, 0.78, 0.18], [0.35, 0.22, 0.62, 0.28]][v];
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i * Math.PI) / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R);
      for (const [t, l] of [[br[0], br[1]], [br[2], br[3]]]) { const L = R * l; g.moveTo(0, -R * t); g.lineTo(-L * 0.85, -R * t - L * 0.75); g.moveTo(0, -R * t); g.lineTo(L * 0.85, -R * t - L * 0.75); }
      g.stroke(); g.restore();
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, s / 16, 0, 6.28); g.fill();
  });
  const cravoSprite = (size) => sprite('cravo', size, (g, s) => {   // cravo vermelho do 25 de Abril
    const cx = s / 2, cy = s * 0.36;
    g.strokeStyle = '#2f8f3a'; g.lineWidth = Math.max(1.2, size * 0.07); g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + size * 0.08, cy + size * 0.4, cx - size * 0.02, s * 0.95); g.stroke();
    g.fillStyle = '#2f8f3a'; g.beginPath(); g.ellipse(cx + size * 0.1, s * 0.7, size * 0.1, size * 0.04, -0.6, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#e0242b' : '#ff3b3b';
      g.beginPath(); g.arc(cx + Math.cos(a) * size * 0.13, cy + Math.sin(a) * size * 0.09, size * 0.14, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#b5121b'; g.beginPath(); g.arc(cx, cy, size * 0.1, 0, Math.PI * 2); g.fill();
  });

  function palette() {
    if (!cfg) return ['#fff'];
    const by = cfg.byCountry && cfg.byCountry[country];
    if (by) return by;
    if (cfg.flag) return COUNTRIES[country].colors;
    return cfg.colors || ['#ffffff'];
  }

  const lite = () => document.documentElement.classList.contains('lite');
  function resize() {
    DPR = lite() ? Math.min(window.devicePixelRatio || 1, 1.25) : Math.min(window.devicePixelRatio || 1, 2);   // no telemóvel, ~1× chega (flocos são pontinhos)
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  // quantidade "subtil": proporcional ao ecrã
  const targetCount = () => {
    const base = Math.round((W * H) / 42000);
    const k = cfg.kind === 'snow' ? 1.6 : cfg.kind === 'confetti' ? 0.55 : cfg.kind === 'fly' ? 0.16 : cfg.kind === 'fireworks' ? 0 : 0.32;
    const extra = cfg.extra && cfg.extra[country];
    if (cfg.kind === 'fireworks') return extra ? Math.max(3, Math.round(base * 0.12)) : 0;
    const L = lite() ? 0.8 : 1;
    if (cfg.kind === 'snow') return Math.round(L * Math.max(26, Math.min(110, Math.round(base * 2.4))));     // muitos são flocos minúsculos ao fundo
    return Math.max(2, Math.round(L * Math.max(3, Math.min(48, Math.round(base * k)))));
  };

  function spawnAmbient(initial) {
    const k = cfg.kind;
    const extra = cfg.extra && cfg.extra[country];
    if (extra && (k === 'fireworks' || Math.random() < 0.22)) {      // toque local (uvas, máscaras…)
      parts.push({ amb: true, t: 'spr', x: rnd(0, W), y: initial ? rnd(0, H) : -20, s: rnd(14, 20), vy: rnd(22, 40), sw: rnd(8, 18), a: rnd(0.55, 0.8),
        img: extra, rot: rnd(-0.4, 0.4), vr: rnd(-0.5, 0.5), ph: rnd(0, 6.28) });
      return;
    }
    const p = { amb: true, x: rnd(0, W), y: initial ? rnd(0, H) : -20, rot: rnd(0, 6.28), vr: rnd(-1, 1), ph: rnd(0, 6.28), a: 1 };
    if (k === 'snow') {
      const z = Math.random() ** 1.35;                      // 0 = longe (pequeno, lento, desfocado) · 1 = perto
      const cr = z > 0.7 && Math.random() < 0.55;           // perto: cristais de 6 braços a rodar e a cintilar
      const bokeh = !cr && z > 0.94;                         // mesmo à frente da "câmara": grande, desfocado, rápido
      Object.assign(p, { t: 'snow', z, r: bokeh ? rnd(6, 10) : 0.7 + z * 3, vy: (bokeh ? 70 : 10 + z * 50) + rnd(-3, 3), sw: 3 + z * 18,
        a: bokeh ? rnd(0.16, 0.26) : 0.35 + z * 0.6, bokeh,
        cr, cs: cr ? Math.round(13 + (z - 0.7) * 50) : 0, cv: (Math.random() * 3) | 0, vr: rnd(-0.9, 0.9), tw: rnd(0, 6.28) });
    } else
    if (k === 'confetti') Object.assign(p, { t: 'conf', w: rnd(3, 6), hh: rnd(6, 11), vy: rnd(30, 60), sw: rnd(10, 30), c: pick(palette()), a: rnd(0.55, 0.9), vr: rnd(-4, 4) });
    else if (k === 'down') Object.assign(p, { t: 'spr', s: rnd(14, 22), vy: rnd(22, 46), sw: rnd(10, 26), a: rnd(0.55, 0.85), vr: rnd(-0.8, 0.8),
      img: cfg.sprite === 'cravo' ? null : pick(cfg.emojis), cravo: cfg.sprite === 'cravo' });
    if (p.cravo) p.s = rnd(20, 28);
    else if (k === 'up') Object.assign(p, { t: 'spr', y: initial ? rnd(0, H) : H + 20, s: rnd(13, 20), vy: -rnd(18, 36), sw: rnd(8, 18), a: rnd(0.45, 0.75), vr: rnd(-0.3, 0.3),
      img: cfg.notes ? null : pick(cfg.emojis), note: cfg.notes ? pick(['♪', '♫', '♬', '♩']) : null, nc: pick(['#b9a6ff', '#7ff0dc', '#ffd36b', '#ff9ac1']) });
    else if (k === 'fly') { const dir = Math.random() < 0.5 ? 1 : -1; Object.assign(p, { t: 'spr', x: initial ? rnd(0, W) : (dir > 0 ? -30 : W + 30), y: rnd(H * 0.08, H * 0.55),
      s: rnd(16, 24), vx: dir * rnd(40, 80), vy: 0, sw: rnd(10, 24), a: rnd(0.45, 0.75), img: pick(cfg.emojis), dir, vr: 0, rot: 0 }); }
    parts.push(p);
  }
  function addBurst(x, y, big) {
    const k = cfg.kind, n = big ? 26 : 12;
    if (k === 'fireworks' || (big && k !== 'snow')) firework(x, y, big);
    if (k === 'fireworks') return;
    if (cfg.splat) { parts.push({ t: 'splat', x, y, r: rnd(10, 18), life: 1.4, max: 1.4, drops: Array.from({ length: 7 }, () => [rnd(-1, 1), rnd(-1, 1), rnd(2, 5)]) }); }
    for (let i = 0; i < n; i++) {
      const ang = rnd(0, 6.28), sp = rnd(60, big ? 260 : 170);
      const base = { x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40, life: rnd(0.9, 1.6), max: 1.6, rot: rnd(0, 6.28), vr: rnd(-6, 6), g: 160 };
      if (k === 'snow') { const z = rnd(0.35, 1); parts.push({ ...base, t: 'snow', z, r: 0.6 + z * 2.2, a: 0.9, ph: 0, tw: rnd(0, 6), sw: 0, vr: rnd(-1, 1), cr: z > 0.9, cs: 12, cv: (Math.random() * 3) | 0, life: rnd(1.8, 3), max: 3 }); }
      else if (k === 'confetti') parts.push({ ...base, t: 'conf', w: rnd(3, 6), hh: rnd(6, 10), c: pick(palette()), a: 1 });
      else if (cfg.notes) parts.push({ ...base, t: 'spr', s: rnd(14, 20), note: pick(['♪', '♫', '♬']), nc: pick(['#b9a6ff', '#7ff0dc', '#ffd36b']), a: 1, g: -20 });
      else parts.push({ ...base, t: 'spr', s: rnd(14, 22), img: cfg.sprite === 'cravo' ? null : pick(cfg.emojis), cravo: cfg.sprite === 'cravo', a: 1, g: k === 'up' ? -30 : 120 });
    }
  }
  function firework(x, y, big) {
    const cols = palette();
    const n = big ? 46 : 30, c = pick(cols);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * 6.28 + rnd(-0.05, 0.05), sp = rnd(50, big ? 190 : 140);
      parts.push({ t: 'spark', x, y, px: x, py: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: rnd(0.9, 1.5), max: 1.5, c: Math.random() < 0.7 ? c : pick(cols), g: 60 });
    }
  }
  function rocket() {   // fogo de artifício ambiente, discreto
    const x = rnd(W * 0.1, W * 0.9);
    parts.push({ t: 'rocket', x, y: H + 10, vx: rnd(-15, 15), vy: -rnd(H * 0.55, H * 0.8), ty: rnd(H * 0.12, H * 0.4), c: pick(palette()) });
  }
  function sleigh() {   // o trenó do Pai Natal atravessa o céu de vez em quando (toca-lhe!)
    parts.push({ t: 'sleigh', x: W + 90, y: rnd(H * 0.1, H * 0.22), vx: -rnd(W / 11, W / 8), ph: 0 });
  }
  function giftDrop(x, y) {
    for (let i = 0; i < 7; i++) parts.push({ t: 'spr', x, y, vx: rnd(-90, 90), vy: rnd(-160, -40), g: 260, life: 2.2, max: 2.2, s: rnd(14, 20), img: pick(['🎁', '🎁', '⭐', '🍬']), a: 1, rot: 0, vr: rnd(-3, 3) });
  }
  function trail(x, y) {   // rasto subtil atrás do rato
    const k = cfg.kind;
    const base = { x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: rnd(-14, 14), vy: rnd(-10, 20), life: 0.8, max: 0.8, rot: rnd(0, 6), vr: rnd(-3, 3), g: 30 };
    if (k === 'snow') parts.push({ ...base, t: 'snow', z: 0.5, r: rnd(0.6, 1.4), a: 0.85, ph: 0, tw: 0, sw: 0, vr: 0, vy: rnd(-10, 10), life: 1.1, max: 1.1 });
    else if (k === 'confetti') parts.push({ ...base, t: 'conf', w: 2.5, hh: 4.5, c: pick(palette()), a: 0.9 });
    else if (k === 'fireworks') parts.push({ ...base, t: 'spark', px: x, py: y, c: pick(palette()), g: 40 });
    else if (cfg.notes) parts.push({ ...base, t: 'spr', s: 10, note: pick(['♪', '♫']), nc: pick(['#b9a6ff', '#7ff0dc', '#ffd36b']), a: 0.8, g: -20 });
    else if (cfg.sprite !== 'cravo' && cfg.emojis) parts.push({ ...base, t: 'spr', s: 10, img: pick(cfg.emojis), a: 0.75 });
  }
  function frecce() {   // Frecce Tricolori: três rastos verde/branco/vermelho a atravessar o topo
    const y = rnd(H * 0.12, H * 0.22), dir = Math.random() < 0.5 ? 1 : -1;
    parts.push({ t: 'frecce', x: dir > 0 ? -60 : W + 60, y, dir, life: 6, max: 6, trail: [] });
  }

  function step(now) {
    raf = requestAnimationFrame(step);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    const lt = lite();
    if (now - last < 30) return;                         // ~30 fps chega e poupa bateria
    if (lt && now - scrollT < 180) return;              // leve: enquanto a página desliza, o deslizar tem prioridade
    if (lt && cv.width > Math.round(W * 1.25) + 1) resize();
    last = now;
    ctx.clearRect(0, 0, W, H);
    const tgt = targetCount();
    let amb = 0;
    for (const p of parts) if (p.amb) amb++;
    if (amb < tgt && Math.random() < 0.3) spawnAmbient(false);
    if (cfg.kind === 'fireworks' && now > nextAmbientFx) { rocket(); nextAmbientFx = now + rnd(4500, 9000); }
    if (cfg.frecce && now > nextAmbientFx) { frecce(); nextAmbientFx = now + rnd(14000, 22000); }
    if (active.id === 'natal' && now > nextVisit) { sleigh(); nextVisit = now + rnd(45000, 80000); }
    const pNear = now - ptr.t < 1200;
    if (cfg.kind === 'snow') {
      const t = now / 1000;
      // brisa que muda devagar + rajadas de vez em quando (ora para um lado, ora para o outro)
      windX = 9 * Math.sin(t / 7.3) + 5 * Math.sin(t / 2.9 + 1) + 46 * Math.max(0, Math.sin(t / 19)) ** 6 * (Math.sin(t / 53) > 0 ? 1 : -1);
      ptr.vx *= 0.9; ptr.vy *= 0.9;
      if (now - ledgeAt > 700) { ledgeAt = now; findLedges(); }
    }
    const keep = [];
    for (const p of parts) {
      // o dedo/rato afasta as partículas
      if (p.t === 'snow' || p.t === 'landed') { if (drawSnow(p, dt, now, pNear)) keep.push(p); continue; }   // drawSnow: true = continua viva
      if (pNear && p.t !== 'rocket' && p.t !== 'frecce' && p.t !== 'splat') {
        const dx = p.x - ptr.x, dy = p.y - ptr.y, d2 = dx * dx + dy * dy;
        if (d2 < 8100 && d2 > 1) { const d = Math.sqrt(d2), f = (90 - d) * 9; p.ox = (p.ox || 0) + (dx / d) * f * dt; p.oy = (p.oy || 0) + (dy / d) * f * dt; }
      }
      if (p.ox) { p.x += p.ox * dt; p.ox *= 0.92; if (Math.abs(p.ox) < 0.5) p.ox = 0; }
      if (p.oy) { p.y += p.oy * dt; p.oy *= 0.92; if (Math.abs(p.oy) < 0.5) p.oy = 0; }
      if (!draw(p, dt, now)) keep.push(p);
    }
    parts = keep;
    if (parts.length > 400) parts.splice(0, parts.length - 400);
  }

  // ---------- neve: onde pode pousar (topo dos cartões e botões, monte de neve, barra de baixo)
  // altura atual da neve em cima de um elemento (menor depois de a abanarem; os flocos pousam em cima dela)
  const capTop = (el) => { const st = capState.get(el); const t = Number(el.dataset.capt) || 2; return st && st.k != null ? Math.max(2, t * st.k) : t; };
  const LEDGE_SEL = '.welcome, .set-card, .notice, .hero, .seg, .btn:not(.ghost), #tabs';
  function findLedges() {
    const out = [];
    const els = document.querySelectorAll(LEDGE_SEL);
    for (let i = 0; i < els.length && out.length < 40; i++) {
      const el = els[i];
      if (el.closest('.modal-wrap, .rail-track, .tour')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.bottom < 0 || r.top > H || r.top < 60) continue;
      const fixed = el.id === 'tabs';
      if (fixed && getComputedStyle(el).position !== 'fixed') continue;
      out.push({ l: r.left + 10, r: r.right - 10, y: r.top - capTop(el), fixed });   // em cima do monte de neve
    }
    if (W > 720) out.push({ l: 0, r: W, y: H - 10, fixed: true, floor: true });       // monte de neve do fundo (computador)
    ledges = out;
  }
  let scrollT = 0, ledgeTimer = 0;
  function onScroll() {
    const y = window.scrollY, dy = y - lastScrollY; lastScrollY = y;
    if (!dy) return;
    scrollT = performance.now();
    for (const p of parts) if (p.t === 'landed' && !p.fixed) p.y -= dy;       // a neve pousada anda com a página
    // as "prateleiras" andam com a página (sem medir tudo outra vez a cada frame — isso pesava muito no iPhone)
    for (const L of ledges) if (!L.fixed) L.y -= dy;
    clearTimeout(ledgeTimer); ledgeTimer = setTimeout(() => { ledgeAt = 0; }, 250);
  }
  function drawSnow(p, dt, now, pNear) {
    if (p.t === 'landed') {                                    // pousado: fica um bocadinho e derrete
      p.life -= dt;
      if (p.life <= 0 || p.y < -10 || p.y > H + 10) { landedN--; return false; }
      const k = Math.min(1, p.life / 1.2);
      ctx.globalAlpha = p.a * k;
      const img = softFlake(p.r), s = p.r * 5 * (0.6 + 0.4 * k);
      ctx.drawImage(img, p.x - s / 2, p.y - s / 2, s, s);
      return true;
    }
    p.ph += dt;
    const prevY = p.y;
    if (p.amb) {
      p.x += (windX * (0.3 + p.z) + Math.sin(p.ph * 1.1 + p.tw) * p.sw) * dt;
      p.y += p.vy * dt;
    } else {                                                   // floco de um "sopro" (toque): abranda e volta a cair
      p.vx = p.vx * 0.94 + windX * 0.02; p.vy = p.vy * 0.94 + 26 * dt * 4;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life !== undefined) { p.life -= dt; if (p.life <= 0) return false; }
    }
    // o rato/dedo a passar é como uma rajada: empurra a neve na direção do movimento
    if (pNear) {
      const dx = p.x - ptr.x, dy = p.y - ptr.y, d2 = dx * dx + dy * dy;
      if (d2 < 16900) { const k = 1 - Math.sqrt(d2) / 130; p.ox = (p.ox || 0) + ptr.vx * k * 0.05 * (0.4 + p.z); p.oy = (p.oy || 0) + ptr.vy * k * 0.05 * (0.4 + p.z); }
    }
    if (p.ox) { p.x += p.ox * dt; p.ox *= 0.93; if (Math.abs(p.ox) < 0.5) p.ox = 0; }
    if (p.oy) { p.y += p.oy * dt; p.oy *= 0.93; if (Math.abs(p.oy) < 0.5) p.oy = 0; }
    p.rot += p.vr * dt;
    // pousar: só os flocos "do meio" (os do fundo passam por trás, os cristais da frente passam à frente)
    if (p.amb && p.z > 0.22 && !p.cr && !p.bokeh && landedN < 70 && p.y > prevY) {
      for (const L of ledges) {
        if (p.x > L.l && p.x < L.r && prevY < L.y && p.y >= L.y) {
          if (Math.random() < (L.floor ? 0.5 : 0.75)) {
            parts.push({ t: 'landed', x: p.x, y: L.y - rnd(0, 3), r: Math.max(1.4, p.r * 1.15), a: Math.min(0.95, p.a + 0.1), life: rnd(2.5, 6), fixed: L.fixed });
            landedN++;
            return false;
          }
          break;
        }
      }
    }
    // dar a volta (com vento, entra pelo outro lado) e recomeçar em cima
    if (p.amb) {
      if (p.x < -24) p.x = W + 20; else if (p.x > W + 24) p.x = -20;
      if (p.y > H + 12) return false;
    } else if (p.y > H + 12) return false;
    const fade = p.life !== undefined && p.max ? Math.min(1, p.life / (p.max * 0.4)) : 1;
    if (p.cr) {
      ctx.globalAlpha = p.a * fade * (0.78 + 0.22 * Math.sin(now / 260 + p.tw));      // cintila
      const img = crystal(p.cs, p.cv), s = p.cs * 1.3;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.drawImage(img, -s / 2, -s / 2, s, s); ctx.restore();
    } else {
      ctx.globalAlpha = p.a * fade;
      const img = softFlake(p.r), s = p.r * 5;
      ctx.drawImage(img, p.x - s / 2, p.y - s / 2, s, s);
    }
    return true;
  }

  // desenha e devolve true quando a partícula acabou
  function draw(p, dt, now) {
    if (p.life !== undefined) { p.life -= dt; if (p.life <= 0) return true; }
    const fade = p.life !== undefined ? Math.min(1, p.life / (p.max * 0.5)) : 1;
    if (p.t === 'rocket') {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
      ctx.globalAlpha = 0.75; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, 6.28); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.fillRect(p.x - 0.6, p.y, 1.2, 14);
      if (p.y <= p.ty || p.vy >= 0) { firework(p.x, p.y, false); return true; }
      return false;
    }
    if (p.t === 'spark') {
      p.px = p.x; p.py = p.y; p.vx *= 0.985; p.vy = p.vy * 0.985 + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = 0.85 * fade; ctx.strokeStyle = p.c; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
      return false;
    }
    if (p.t === 'splat') {
      const k = 1 - p.life / p.max, r = p.r * (0.6 + Math.min(1, k * 4) * 0.6);
      ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = '#d7261e';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.28); ctx.fill();
      for (const [dx, dy, rr] of p.drops) { ctx.beginPath(); ctx.arc(p.x + dx * r * 1.8, p.y + dy * r * 1.8, rr, 0, 6.28); ctx.fill(); }
      return false;
    }
    if (p.t === 'sleigh') {
      p.x += p.vx * dt; p.ph += dt; const yy = p.y + Math.sin(p.ph * 2.2) * 6;
      ctx.globalAlpha = 0.9;
      const s = 22, put = (e, dx, dy, sz) => { const im = emojiSprite(e, sz); ctx.drawImage(im, p.x + dx - sz * 0.65, yy + dy - sz * 0.65, sz * 1.3, sz * 1.3); };
      put('🦌', -64, Math.sin(p.ph * 6) * 2, s * 0.95); put('🦌', -34, Math.sin(p.ph * 6 + 1) * 2, s * 0.95);
      put('🛷', 0, 4, s); put('🎅', 2, -10, s * 0.8);
      ctx.strokeStyle = 'rgba(200,170,120,.5)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(p.x - 10, yy + 2); ctx.lineTo(p.x - 34, yy); ctx.stroke();
      if (Math.random() < 0.5) parts.push({ t: 'spark', x: p.x + 16, y: yy + 6, px: p.x + 16, py: yy + 6, vx: rnd(10, 40), vy: rnd(-10, 10), life: 0.9, max: 0.9, c: pick(['#ffd36b', '#ffffff']), g: 20 });
      return p.x < -120;
    }
    if (p.t === 'frecce') {
      p.x += p.dir * W / 4.2 * dt; p.trail.push([p.x, p.y + Math.sin(now / 600) * 6]);
      if (p.trail.length > 90) p.trail.shift();
      const cols = ['#2fbf6a', '#ffffff', '#ef3340'];
      cols.forEach((c, i) => {
        ctx.globalAlpha = 0.28 * fade; ctx.strokeStyle = c; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); p.trail.forEach(([x, y], j) => { const yy = y + (i - 1) * 7; if (j) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); }); ctx.stroke();
      });
      return false;
    }
    // partículas "normais"
    if (p.amb) {
      p.ph += dt;
      if (p.t === 'spr' && cfg.kind === 'fly') { p.x += p.vx * dt; p.y += Math.sin(p.ph * 3) * 18 * dt; }
      else { p.y += p.vy * dt; p.x += Math.sin(p.ph * 1.3) * p.sw * dt; }
      p.rot += p.vr * dt;
      if (p.y > H + 30 || p.y < -40 || p.x < -50 || p.x > W + 50) return true;
    } else {
      p.vx *= 0.985; p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    ctx.globalAlpha = (p.a ?? 1) * fade;
    if (p.t === 'conf') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 2));
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.hh / 2, p.w, p.hh); ctx.restore();
    } else if (p.t === 'spr') {
      const img = p.cravo ? cravoSprite(p.s) : p.note ? noteSprite(p.note, p.s, p.nc) : emojiSprite(p.img, p.s);
      const s = p.s * 1.3;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0); if (p.dir < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -s / 2, -s / 2, s, s); ctx.restore();
    }
    return false;
  }

  // ---------------------------------------------------------------- decorações (luzes, bandeirinhas, corações, aranha)
  function garlandColors() {
    const ui = active.ui || '';
    if (ui.includes('flag')) return COUNTRIES[country].colors;
    if (ui.includes('confetti')) return ['#ff3d7f', '#ffd400', '#00d1b2', '#7c5cff', '#ff8a00'];
    if (ui.includes('bavaria')) return ['#1e7fd6', '#ffffff'];
    if (ui.includes('music')) return ['#7c5cff', '#00d1b2', '#ffd36b', '#ff6fa3'];
    if (ui.includes('autumn')) return ['#d2691e', '#e6a23c', '#8b4513', '#b8860b'];
    if (ui.includes('gold')) return ['#d4af37', '#f5e6a8', '#c0c0c0', '#b8860b'];
    if (ui.includes('ember')) return ['#ff6a00', '#ff3b2e', '#ffb347'];
    if (ui.includes('tomato')) return ['#e0362b', '#2f8f3a', '#ff6a5a'];
    if (ui.includes('love')) return ['#ff4d8d', '#ff9ac1', '#ff6fa3', '#e0245e'];
    if (ui.includes('spooky')) return ['#ff7518', '#8a2be2', '#2b2b2b'];
    return ['#ffffff'];
  }
  function decorate(header) {
    undecorate();
    if (!header || !active) return;
    const fx = active.fx, ui = active.ui || '';
    const type = fx.lights ? 'lights' : ui.includes('love') ? 'hearts' : ui.includes('spooky') ? 'bats' : 'flags';
    const cols = fx.lights ? ['#ff4d4d', '#ffd36b', '#4dd1ff', '#5ee36a', '#ff7ae0'] : garlandColors();
    const n = Math.max(8, Math.min(type === 'lights' ? 26 : 22, Math.round(window.innerWidth / (type === 'lights' ? 52 : 58))));
    const s = sounds();
    let taps = 0;
    const wire = document.createElement('div');
    wire.className = `festa-garland g-${type}`; wire.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i');
      b.style.setProperty('--c', cols[i % cols.length]);
      b.style.animationDelay = `${-(i % 7) * 0.41}s`;
      if (type === 'hearts') b.textContent = '♥';
      if (type === 'bats') b.textContent = i % 3 === 1 ? '🎃' : '🦇';
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (type === 'lights' || type === 'flags') { const ci = (cols.indexOf(b.style.getPropertyValue('--c')) + 1) % cols.length; b.style.setProperty('--c', cols[ci]); }
        b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
        const r = b.getBoundingClientRect();
        play(s.bulb || s.tap, { x: r.left, rate: s.bulb === 'tim' || s.scale ? 2 ** (SCALE[i % SCALE.length] / 12) : 1, gain: 0.8 });
        if (cv) addBurst(r.left + r.width / 2, r.bottom + 4, false);
        if (++taps % 6 === 0) celebrate(rnd(W * 0.3, W * 0.7), rnd(H * 0.2, H * 0.35));
      });
      wire.append(b);
    }
    header.append(wire); decorEls.push(wire);
    if (fx.ribbon) {
      const rib = document.createElement('div');
      rib.className = 'festa-ribbon'; rib.setAttribute('aria-hidden', 'true');
      const c = COUNTRIES[country].colors;
      rib.style.background = `linear-gradient(90deg, ${c.map((x, i) => `${x} ${(i * 100) / c.length}%, ${x} ${((i + 1) * 100) / c.length}%`).join(', ')})`;
      header.append(rib); decorEls.push(rib);
    }
    if (type === 'bats') {   // uma aranha pendurada; toca-lhe e ela foge para cima
      const sp = document.createElement('div');
      sp.className = 'festa-spider'; sp.setAttribute('aria-hidden', 'true');
      sp.innerHTML = '<span>🕷️</span>';
      sp.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (sp.classList.contains('up')) return;
        sp.classList.add('up'); play('asas', { x: sp.getBoundingClientRect().left, rate: 1.25 });
        setTimeout(() => sp.classList.remove('up'), 2600);
      });
      header.append(sp); decorEls.push(sp);
    }
  }
  function undecorate() { decorEls.forEach((e) => e.remove()); decorEls = []; }

  // ---------------------------------------------------------------- montes de neve nos botões e cartões
  // Cada elemento recebe o SEU monte (SVG gerado à largura dele): mais grosso ao meio, fino nas pontas,
  // a sair um bocadinho para fora, com sombra, pingentes de gelo e um ou outro brilho. Sempre igual para o mesmo elemento.
  const CAP_SEL = '.btn, .welcome, .set-card, .notice, .seg, .hero, .modal-head, #tabs';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const caps = { on: false, kind: 'snow', motion: false, set: new Set(), mo: null, timer: 0, poll: 0, uid: 0 };
  const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const capState = new WeakMap();
  // espaço livre por cima de um elemento: procura o que está imediatamente acima (irmãos anteriores, subindo até 4 níveis)
  // posição "de layout" (sem contar com animações/transform, que mexem no getBoundingClientRect enquanto os cartões entram)
  function lbox(e) {
    let x = 0, y = 0;
    for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { top: y, left: x, right: x + e.offsetWidth, bottom: y + e.offsetHeight, w: e.offsetWidth, h: e.offsetHeight };
  }
  // espaço livre por cima de um elemento: procura o que está imediatamente acima (irmãos anteriores, subindo até 4 níveis)
  function roomAbove(el) {
    const er = lbox(el);
    let node = el;
    for (let lvl = 0; lvl < 4 && node && node !== document.body; lvl++) {
      let best = -Infinity;
      for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
        if (!(s instanceof HTMLElement) || s.classList.contains('snowcap')) continue;
        const r = lbox(s);
        if (!r.w || !r.h || r.left >= er.right - 2 || r.right <= er.left + 2) continue;
        if (r.bottom <= er.top + 2 && r.bottom > best) best = r.bottom;
      }
      if (best > -Infinity) return er.top - best;
      node = node.parentElement;
      if (node && node !== document.body) {                       // chegou ao topo do "pai": não sai por cima de uma caixa com fundo/borda
        const cs = getComputedStyle(node);
        if (cs.overflow !== 'visible' || cs.borderTopWidth !== '0px' || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent')) {
          const room = er.top - lbox(node).top - 4;                // não toca na borda da caixa
          if (room < 60) return room;
        }
      }
    }
    return 999;
  }
  function dropCap(el, key) {
    const old = el.querySelector(':scope > .snowcap');
    if (old) { old.remove(); caps.set.delete(old); }
    el.dataset.capw = key || String(Math.round(el.offsetWidth));  // lembra-se que já viu (para não estar sempre a tentar)
    delete el.dataset.capt;
    capState.delete(el);
  }                                  // elemento → estado do monte (para o abanar e o rato "limpar" a neve)
  const isInside = (el) => el.classList.contains('modal-head');
  // (lê o layout todo antes e só depois escreve: evita que o browser recalcule a página a cada monte)
  function buildCap(el, key, room, w = Math.round(el.offsetWidth), radius = null) {
    if (w < 28 || el.closest('.festa-garland, .tour')) return;
    if (caps.kind !== 'snow') {
      const rad = Math.min(w / 2, radius ?? (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
      if (caps.kind === 'gold') return buildGold(el, key, w, rad);
      if (caps.kind === 'love') return buildLove(el, key, room, w, rad);
      if (caps.kind === 'confetti') return buildConfetti(el, key, room, w, rad);
      return;
    }
    const small = el.classList.contains('small'), btn = el.classList.contains('btn');
    const inside = el.classList.contains('modal-head');   // estes cortam o que sai para fora
    let maxT = btn ? (small ? 8 : 12) : inside ? 8 : el.id === 'tabs' ? 11 : 16;        // espessura máxima da neve
    const ice = btn ? (small ? 4 : 6) : 12;                                                // comprimento máximo dos pingentes
    const rad = inside ? 0 : Math.min(w / 2, radius ?? (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
    // a neve só ocupa o espaço livre por cima: se houver texto/botão logo acima, fica mais baixa (ou nem aparece)
    if (!inside) {
      const gap = room ?? roomAbove(el);
      if (gap < 6) { dropCap(el, key); return; }
      if (gap < maxT * 1.35 + 1) maxT = Math.max(3.5, (gap - 1.5) / 1.35);
    }
    const capH = Math.ceil(maxT * 1.35), oh = inside ? 0 : 1.5;
    const R = seeded(hashStr(`${el.className}|${el.textContent.slice(0, 40)}|${w}`));
    const p1 = R() * 6.3, p2 = R() * 6.3;
    // montinhos "fofos" espalhados ao acaso (é isto que tira o ar de padrão repetido)
    const lumps = Array.from({ length: Math.max(2, Math.round(w / 45)) }, () => ({ x: R() * w, a: 0.25 + R() * 0.45, s: 7 + R() * 22 }));
    const E = Math.max(10, Math.min(30, rad * 0.9 + 6, w * 0.25)), M = Math.max(rad, E);
    // a base da neve segue o canto arredondado (escorrega pela curva)
    const arc = (x) => { if (!rad) return 0; const u = x < rad ? rad - x : x > w - rad ? x - (w - rad) : 0; return u > 0 ? rad - Math.sqrt(Math.max(0, rad * rad - u * u)) : 0; };
    const base = (x) => capH + Math.min(rad, arc(Math.max(0, Math.min(w, x))));
    const thick0 = (x) => {
      const taper = smooth(-oh, E, x) * smooth(-oh, E, w - x);
      let n = 0.55 + 0.16 * Math.sin(x / Math.max(40, w * 0.31) + p1) + 0.06 * Math.sin(x / 13 + p2);
      for (const L of lumps) n += L.a * Math.exp(-(((x - L.x) / L.s) ** 2));
      return maxT * (0.15 + 0.85 * taper) * Math.max(0.3, Math.min(1.25, n)) * (0.35 + 0.65 * taper);
    };
    const xs = [];
    for (let x = -oh; x <= w + oh; x += 2.5) xs.push(x);
    xs.push(w + oh);
    const T0 = xs.map(thick0);                                    // espessura "cheia" em cada ponto (calculada uma vez)
    const st = { el, w, capH, maxT, inside, k: 1, dents: [], xs, T0, base, oh, M, busy: false, lastBrush: 0, svg: null, drift: null, hl: null, glit: null, ice: [], man: null };
    // espessura atual: cheia × quanto já voltou a crescer × "buracos" feitos pelo rato
    const thickAt = (i) => {
      let t = T0[i] * st.k;
      for (const D of st.dents) t *= 1 - D.a * Math.exp(-(((xs[i] - D.x) / D.s) ** 2));
      return Math.max(0.6, t);
    };
    st.thickX = (x) => { const i = Math.max(0, Math.min(xs.length - 1, Math.round((x + oh) / 2.5))); return thickAt(i); };
    st.shape = () => {
      const pts = xs.map((x, i) => [x, base(x) - thickAt(i)]);
      let d = `M${-oh},${base(-oh).toFixed(1)}L${pts[0][0]},${pts[0][1].toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {                     // curva suave pelos pontos médios
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        d += `Q${x0},${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)},${((y0 + y1) / 2).toFixed(1)}`;
      }
      // borda de baixo: acompanha o topo do elemento (e as curvas dos cantos), 1px por cima da borda
      d += `L${w + oh},${(base(w + oh) + 0.6).toFixed(1)}`;
      for (let x = w; x >= 0; x -= 3) d += `L${x},${(base(x) + 1.2).toFixed(1)}`;
      let hl = `M${pts[0][0]},${(pts[0][1] + 1).toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) hl += `L${pts[i][0]},${(pts[i][1] + 1).toFixed(1)}`;
      st.drift.setAttribute('d', `${d}Z`); st.shadow.setAttribute('d', `${d}Z`);
      st.hl.setAttribute('d', hl);
      const full = st.k > 0.86 && !st.dents.length;
      if (st.glit) st.glit.style.opacity = full ? '1' : '0';    // os brilhos só voltam quando a neve volta
      if (st.man) st.man.style.transform = `translateY(${(st.T0man - st.thickX(st.manX)).toFixed(1)}px)`;
    };
    const id = `sc${++caps.uid}`;
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', caps.motion ? 'snowcap' : 'snowcap still'); svg.setAttribute('aria-hidden', 'true');
    const hh = capH + Math.max(ice + 16, Math.min(rad, maxT * 1.6)) + 4;
    const withMan = el.classList.contains('welcome') && w > 220;
    const top = withMan ? 26 : 0;                                 // espaço extra em cima (só para o boneco de neve)
    svg.setAttribute('width', String(w + oh * 2)); svg.setAttribute('height', String(hh + top));
    svg.setAttribute('viewBox', `${-oh} ${-top} ${w + oh * 2} ${hh + top}`);
    svg.style.left = `${-oh}px`; svg.style.top = inside ? `${-top}px` : `${-capH - top}px`;
    const mk = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    const defs = mk('defs', {});
    const g1 = mk('linearGradient', { id: `${id}a`, x1: '0', y1: '0', x2: '0', y2: '1' });
    [['0', '#ffffff'], ['.5', '#f3f8ff'], ['1', '#c3d6ef']].forEach(([o, c]) => g1.append(mk('stop', { offset: o, 'stop-color': c })));
    const g2 = mk('linearGradient', { id: `${id}b`, x1: '0', y1: '0', x2: '0', y2: '1' });
    [['0', '#ffffff', '1'], ['.6', '#e3efff', '.85'], ['1', '#bcd6f5', '.15']].forEach(([o, c, op]) => g2.append(mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': op })));
    const g3 = mk('radialGradient', { id: `${id}c` });
    [['0', '#ffffff', '1'], ['.4', '#e8f3ff', '.6'], ['1', '#cfe4ff', '0']].forEach(([o, c, op]) => g3.append(mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': op })));
    defs.append(g1, g2, g3); svg.append(defs);
    // pingentes de gelo (só onde há neve grossa); alguns pingam uma gota de vez em quando
    const n = Math.round((w / 85) * (0.5 + R() * 0.8));
    for (let i = 0; i < n; i++) {
      const x = M + R() * Math.max(1, w - 2 * M);
      if (thick0(x) < maxT * 0.5) continue;
      const len = ice * (0.35 + R() * 0.65), wd = 1.4 + R() * 1.4, y0 = capH + 0.8;
      const ic = mk('path', { class: 'ic', d: `M${(x - wd).toFixed(1)},${y0}L${(x + wd).toFixed(1)},${y0}Q${(x + wd * 0.35).toFixed(1)},${(y0 + len * 0.55).toFixed(1)} ${x.toFixed(1)},${(y0 + len).toFixed(1)}Q${(x - wd * 0.35).toFixed(1)},${(y0 + len * 0.55).toFixed(1)} ${(x - wd).toFixed(1)},${y0}Z`, fill: `url(#${id}b)` });
      svg.append(ic); st.ice.push(ic);
      if (!btn && len > ice * 0.6 && R() < 0.5) {
        const drop = mk('ellipse', { class: 'drip', cx: x.toFixed(1), cy: (y0 + len + 1).toFixed(1), rx: '1', ry: '1.3', fill: '#d9ecff' });
        drop.style.animationDelay = `${(R() * 9).toFixed(1)}s`; drop.style.animationDuration = `${(8 + R() * 6).toFixed(1)}s`;
        svg.append(drop);
      }
    }
    st.shadow = mk('path', { fill: '#000', 'fill-opacity': '.3', transform: 'translate(0 1.6)' });   // sombra fixa (um filtro faria o browser redesenhar tudo a cada brilho)
    st.drift = mk('path', { fill: `url(#${id}a)` });
    st.hl = mk('path', { fill: 'none', stroke: '#ffffff', 'stroke-width': '1.1', 'stroke-opacity': '.95', 'stroke-linecap': 'round' });
    svg.append(st.shadow, st.drift, st.hl);
    svg.append(mk('path', { d: `M${M},${capH - 0.6}L${w - M},${capH - 0.6}`, stroke: '#9fbbe0', 'stroke-width': '1.6', 'stroke-opacity': '.4', 'stroke-linecap': 'round' }));
    // purpurina: pontinhos que cintilam (mais rápido quando o rato passa por cima) e uma ou outra estrelinha nos cartões
    st.glit = mk('g', { class: 'glit' });
    const nG = btn ? Math.max(2, Math.round(w / 45)) : Math.min(16, Math.round(w / 50) + 3);
    for (let i = 0; i < nG; i++) {
      const x = M * 0.7 + R() * Math.max(1, w - 1.4 * M), y = base(x) - thick0(x) * (0.25 + R() * 0.6);
      const c = mk('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (0.45 + R() * 0.55).toFixed(2), fill: R() < 0.25 ? '#cfe6ff' : '#ffffff', class: 'sp' });
      c.style.animationDelay = `${(R() * 2.6).toFixed(2)}s`;
      st.glit.append(c);
    }
    if (!btn) for (let i = 0; i < Math.min(3, Math.round(w / 260) + 1); i++) {
      const x = M + R() * Math.max(1, w - 2 * M), y = base(x) - thick0(x) + 1.5, s = 2.6 + R() * 1.6;
      const star = mk('path', { class: 'cstar', fill: `url(#${id}c)`, d: `M${x},${y - s}Q${x},${y} ${x + s},${y}Q${x},${y} ${x},${y + s}Q${x},${y} ${x - s},${y}Q${x},${y} ${x},${y - s}Z` });
      star.style.animationDelay = `${(R() * 4).toFixed(2)}s`;
      st.glit.append(star);
    }
    svg.append(st.glit);
    // um bonequinho de neve no cartão de boas-vindas (toca-lhe!)
    if (withMan) {
      st.manX = w - Math.max(M + 26, w * 0.12); st.T0man = thick0(st.manX);
      const bx = st.manX, by = base(bx) - thick0(bx) + 2;
      const man = mk('g', { class: 'snowman' });
      const body = mk('g', { class: 'sm-body' });
      body.append(
        mk('ellipse', { cx: bx, cy: by + 0.5, rx: 9, ry: 1.8, fill: '#9fbbe0', opacity: '.5' }),
        mk('circle', { cx: bx, cy: by - 7, r: 7.5, fill: `url(#${id}a)` }),
        mk('circle', { cx: bx, cy: by - 18, r: 5.4, fill: `url(#${id}a)` }),
        mk('path', { d: `M${bx - 5},${by - 14.5}Q${bx},${by - 12} ${bx + 5},${by - 14.5}L${bx + 5.5},${by - 13}Q${bx},${by - 10.5} ${bx - 5.5},${by - 13}Z`, fill: '#e5484d' }),
        mk('path', { d: `M${bx + 3},${by - 13.5}l1.5,6l2.4,-0.6l-1.6,-5.6Z`, fill: '#c9363b' }),
        mk('circle', { cx: bx - 1.9, cy: by - 19, r: 0.75, fill: '#26303e' }),
        mk('circle', { cx: bx + 1.9, cy: by - 19, r: 0.75, fill: '#26303e' }),
        mk('path', { d: `M${bx},${by - 17.6}l4.2,1l-4.2,0.9Z`, fill: '#f28c28' }),
        mk('circle', { cx: bx, cy: by - 8.5, r: 0.7, fill: '#26303e' }),
        mk('circle', { cx: bx, cy: by - 5.5, r: 0.7, fill: '#26303e' }),
        mk('path', { d: `M${bx - 4.5},${by - 23}h9v1.3h-9Z M${bx - 3},${by - 23}v-5h6v5Z`, fill: '#26303e' }),
        mk('path', { d: `M${bx - 3},${by - 24.6}h6v1.1h-6Z`, fill: '#e5484d' }),
        mk('path', { d: `M${bx - 7},${by - 9}l-6,-4 M${bx - 10},${by - 11}l-1,-3`, stroke: '#7a5236', 'stroke-width': '1.1', 'stroke-linecap': 'round', fill: 'none' }),
      );
      const arm = mk('path', { class: 'sm-arm', d: `M${bx + 7},${by - 9}l6,-4 M${bx + 10},${by - 11}l2,-2.6`, stroke: '#7a5236', 'stroke-width': '1.1', 'stroke-linecap': 'round', fill: 'none' });
      body.append(arm);
      man.append(mk('rect', { x: bx - 12, y: by - 30, width: 24, height: 31, fill: 'transparent' }), body);   // área de toque maior
      const title = mk('title', {}); title.textContent = '☃'; man.append(title);
      st.man = man; svg.append(man);
    }
    const old = el.querySelector(':scope > .snowcap');
    if (old) { old.remove(); caps.set.delete(old); }
    st.svg = svg;
    st.shape();
    el.append(svg);
    el.dataset.capw = key || String(w);
    el.dataset.capt = String(Math.round(maxT * 0.75));            // altura média da neve (para os flocos pousarem em cima dela)
    caps.set.add(svg);
    capState.set(el, st);
  }

  // ---- interação: tocar abana a neve (cai e volta a crescer); o rato a passar rápido "limpa" um bocadinho
  const growing = new Set();
  let growRaf = 0, growLast = 0;
  function growLoop(now) {
    growRaf = 0;
    if (!caps.on || !growing.size) return;
    const dt = Math.min(0.1, (now - growLast) / 1000 || 0.016);
    growLast = now;
    for (const st of growing) {
      if (!st.el.isConnected) { growing.delete(st); continue; }
      if (st.kt != null) {                                       // a cair (rápido, mas não de repente)
        st.k += (st.kt - st.k) * Math.min(1, dt * 14);
        if (Math.abs(st.k - st.kt) < 0.01) { st.k = st.kt; st.kt = null; }
      } else st.k = Math.min(1, st.k + (1 - st.k) * dt * 0.28 + dt * 0.012);         // a neve volta a acumular devagar (~10 s)
      for (const D of st.dents) {
        if (D.t != null) { D.a += (D.t - D.a) * Math.min(1, dt * 12); if (D.a >= D.t * 0.97) D.t = null; }
        else D.a -= dt * 0.06;
      }
      st.dents = st.dents.filter((D) => D.t != null || D.a > 0.02);
      st.shape();
      if (st.k >= 1 && st.kt == null && !st.dents.length) growing.delete(st);
    }
    if (growing.size) growRaf = requestAnimationFrame(growLoop);
  }
  const keepGrowing = (st) => { growing.add(st); if (!growRaf) { growLast = performance.now(); growRaf = requestAnimationFrame(growLoop); } };
  // flocos que saltam do monte (no canvas, se a animação estiver ligada)
  function capPuff(st, from, to, k0, strength) {
    if (!cv) return;
    const r = st.el.getBoundingClientRect(), n = Math.min(26, Math.round(((to - from) / 14) * strength) + 4);
    for (let i = 0; i < n; i++) {
      const x = rnd(from, to), z = rnd(0.45, 1);
      parts.push({ t: 'snow', x: r.left + x, y: r.top - st.thickX(x) * k0 * rnd(0.3, 1), vx: rnd(-70, 70) + windX, vy: -rnd(30, 140) * strength,
        z, r: 0.7 + z * 1.6, a: 0.95, ph: 0, tw: rnd(0, 6), sw: 0, rot: 0, vr: 0, life: rnd(1.1, 2), max: 2 });
    }
  }
  function shakeCap(el, x, y) {
    const st = capState.get(el);
    if (!st || !caps.motion) return;
    const now = performance.now();
    if (now - st.lastShake < 350) return;
    st.lastShake = now;
    if (st.kind) { st.shake(x, y); return; }
    const k0 = st.k;
    capPuff(st, st.M * 0.6, st.w - st.M * 0.6, k0, 1);
    st.kt = Math.max(0.3, k0 * 0.4);
    knockLanded(el, -Infinity, Infinity);
    ledgeAt = 0;                                                 // os flocos passam a pousar na neve mais baixa
    st.svg.classList.remove('shake'); void st.svg.getBoundingClientRect(); st.svg.classList.add('shake');
    // um pingente solta-se, cai e volta a formar-se
    const ic = st.ice.filter((p) => !p.classList.contains('fall'));
    if (ic.length && Math.random() < 0.7) {
      const p = ic[(Math.random() * ic.length) | 0];
      p.classList.add('fall');
      setTimeout(() => { p.classList.remove('fall'); p.classList.add('regrow'); setTimeout(() => p.classList.remove('regrow'), 6000); }, 900);
      play(sounds().bulb || 'plim', { x, rate: 1.7, gain: 0.18 });
    }
    play('pop', { x, rate: 0.5, gain: 0.22 });                   // um "puf" abafado
    st.shape(); keepGrowing(st);
  }
  // flocos que tinham pousado em cima deste monte: se a neve sai, eles também (senão ficavam a flutuar no ar)
  function knockLanded(el, x0, x1) {
    if (!cv) return;
    const r = el.getBoundingClientRect();
    for (const p of parts) {
      if (p.t !== 'landed' || p.x < r.left + x0 || p.x > r.left + x1 || p.x < r.left - 4 || p.x > r.right + 4) continue;
      if (p.y < r.top - 30 || p.y > r.top + 4) continue;
      Object.assign(p, { t: 'snow', amb: false, z: 0.6, vx: rnd(-40, 40), vy: -rnd(20, 70), ph: 0, tw: 0, sw: 0, rot: 0, vr: 0, life: rnd(0.8, 1.4), max: 1.4 });
      landedN--;
    }
  }
  function brushCap(st, x, dir) {
    if (x < 0 || x > st.w) return;
    const last = st.dents[st.dents.length - 1];
    if (last && last.t != null && Math.abs(last.x - x) < 9) return;          // ainda a "cavar" ali ao lado
    st.dents.push({ x, a: 0, t: 0.6, s: 13 });
    if (st.dents.length > 14) st.dents.shift();
    capPuff(st, x - 10 + dir * 6, x + 10 + dir * 6, 1, 0.45);
    knockLanded(st.el, x - 16, x + 16);
    keepGrowing(st);
  }
  function snowmanTap(st, x) {
    const b = st.man;
    b.classList.remove('hop'); void b.getBoundingClientRect(); b.classList.add('hop');
    play(sounds().tap || 'guizos', { x, gain: 0.7 });
    if (cv) { const r = b.getBoundingClientRect(); addBurst(r.left + r.width / 2, r.top + 6, false); }
  }
  function onCapDown(e) {
    // o boneco: conta a posição (no telemóvel as luzes da grinalda ficam por cima dele)
    for (const m of document.querySelectorAll('.snowcap .snowman')) {
      const r = m.getBoundingClientRect();
      if (e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 2) {
        const st = capState.get(m.closest('[data-capw]'));
        if (st) { snowmanTap(st, e.clientX); e.stopPropagation(); }   // só o boneco responde (não a luz que está por cima)
        return;
      }
    }
    if (e.button > 0) return;                                     // só o botão principal do rato / toque
    const el = e.target.closest && e.target.closest('[data-capw]');
    if (!el) return;
    const inner = e.target.closest('a, button, input, select, textarea, label, [role="tab"], .card, .chip, .gchip');
    if (inner && inner !== el && el.contains(inner)) return;      // ex.: escrever num campo dentro do cartão não abana a neve
    shakeCap(el, e.clientX, e.clientY);
  }
  let hoverEl = null;
  function onCapOver(e) {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest && e.target.closest('[data-capw]');
    if (el === hoverEl) return;
    hoverEl = el;
    const st = el && capState.get(el);
    if (!st || !st.hover) return;
    const now = performance.now();
    if (now - st.lastHover < 1200) return;
    st.lastHover = now; st.hover();
  }
  let lastMove = { x: 0, y: 0, t: 0 };
  function onCapMove(e) {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const now = performance.now(), dt = now - lastMove.t;
    if (dt < 24) return;                                         // ~40 verificações por segundo chegam
    const dx = e.clientX - lastMove.x, dy = e.clientY - lastMove.y;
    const prev = lastMove;
    lastMove = { x: e.clientX, y: e.clientY, t: now };
    if (dt > 120) return;
    const sp = Math.hypot(dx, dy) / dt * 1000;
    if (sp < 600 || Math.abs(dx) < Math.abs(dy) * 1.5) return;   // só um gesto rápido e de lado "varre" a neve (não ao ir clicar num botão)
    for (const svg of caps.set) {
      const el = svg.parentNode;
      const st = el && capState.get(el);
      if (!st || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      const y0 = st.band ? r.top + st.band[0] : st.inside ? r.top : r.top - st.capH, y1 = st.band ? r.top + st.band[1] : st.inside ? r.top + st.capH : r.top + 4;
      if (e.clientY < y0 - 2 || e.clientY > y1 || e.clientX < r.left - 6 || e.clientX > r.right + 6) continue;
      // marca o caminho entre o ponto anterior e este (para não ficar "aos saltos")
      const steps = Math.min(6, Math.ceil(Math.abs(dx) / 14));
      for (let i = 1; i <= steps; i++) {
        const bx = prev.x + (dx * i) / steps - r.left;
        if (st.kind) { if (st.brush) st.brush(bx, Math.sign(dx)); } else brushCap(st, bx, Math.sign(dx));
      }
      break;
    }
  }
  // ======================= outras festas: decorações por cima de botões e cartões =======================
  // (mesmo motor da neve: cada elemento recebe a SUA decoração, sempre igual para o mesmo elemento)
  const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const HEART = 'M0,0 C-0.08,-0.1 -0.5,-0.38 -0.5,-0.68 C-0.5,-0.92 -0.28,-1.04 -0.12,-0.98 C-0.05,-0.95 0,-0.88 0,-0.84 C0,-0.88 0.05,-0.95 0.12,-0.98 C0.28,-1.04 0.5,-0.92 0.5,-0.68 C0.5,-0.38 0.08,-0.1 0,0Z';
  function decoBase(el, w, key, extraClass) {
    const svg = svgEl('svg', { class: `snowcap deco ${extraClass}${caps.motion ? '' : ' still'}`, 'aria-hidden': 'true' });
    const old = el.querySelector(':scope > .snowcap');
    if (old) { old.remove(); caps.set.delete(old); }
    return { svg, finish: (st, capt) => {
      el.append(svg); el.dataset.capw = key || String(w); el.dataset.capt = String(capt);
      caps.set.add(svg); st.svg = svg; capState.set(el, st);
    } };
  }
  const stagger = (list, fn, spread) => list.forEach((n, i) => setTimeout(() => fn(n, i), Math.random() * spread));

  // ---- Ano Novo: fita dourada (tinsel) presa nos cantos, com brilhos; tocar → fogo de artifício e a fita abana
  function buildGold(el, key, w, rad) {
    const btn = el.classList.contains('btn'), inside = el.classList.contains('modal-head');
    if (btn && (el.classList.contains('small') || w < 70)) { dropCap(el, key); return; }
    const R = seeded(hashStr(`${el.className}|${el.textContent.slice(0, 40)}|${w}|g`));
    const M = Math.max(10, Math.min(rad * 0.8 + 6, 30)), top = inside ? 2 : 4;
    const n = Math.max(1, Math.round((w - 2 * M) / (btn ? 90 : 120)));
    const xs = Array.from({ length: n + 1 }, (_, i) => M + ((w - 2 * M) * i) / n);
    const sagMax = btn ? 5 : 9;
    let d = '', maxSag = 0;
    for (let i = 0; i < n; i++) {
      const x0 = xs[i], x1 = xs[i + 1], sag = Math.min(sagMax, (x1 - x0) * 0.09) * (0.8 + R() * 0.4);
      maxSag = Math.max(maxSag, sag);
      d += `${i ? '' : `M${x0.toFixed(1)},${top}`}Q${((x0 + x1) / 2).toFixed(1)},${(top + sag * 2).toFixed(1)} ${x1.toFixed(1)},${top}`;
    }
    const { svg, finish } = decoBase(el, w, key, 'gold');
    const id = `gd${++caps.uid}`, H = top + maxSag + 8;
    svg.setAttribute('width', String(w)); svg.setAttribute('height', String(H)); svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
    svg.style.left = '0px'; svg.style.top = inside ? '0px' : `${-top}px`;
    const gr = svgEl('linearGradient', { id, x1: '0', y1: '0', x2: '1', y2: '0' });
    [['0', '#b8862b'], ['.25', '#ffe28a'], ['.5', '#d4a13a'], ['.75', '#fff1b8'], ['1', '#b8862b']].forEach(([o, c]) => gr.append(svgEl('stop', { offset: o, 'stop-color': c })));
    const rg = svgEl('radialGradient', { id: `${id}p`, cx: '.35', cy: '.35', r: '.7' });
    [['0', '#fff8d6'], ['.5', '#f2c14e'], ['1', '#8a5a12']].forEach(([o, c]) => rg.append(svgEl('stop', { offset: o, 'stop-color': c })));
    svg.append(svgEl('defs'), svgEl('g'));
    svg.firstChild.append(gr, rg);
    const g = svgEl('g', { class: 'tinsel' });
    g.append(svgEl('path', { d, fill: 'none', stroke: 'rgba(0,0,0,.35)', 'stroke-width': btn ? '3' : '4', 'stroke-linecap': 'round', transform: 'translate(0 1.4)' }),
      svgEl('path', { d, fill: 'none', stroke: `url(#${id})`, 'stroke-width': btn ? '2.6' : '3.4', 'stroke-linecap': 'round' }),
      svgEl('path', { d, fill: 'none', class: 'tshine', stroke: '#fffbe6', 'stroke-width': btn ? '1.3' : '1.7', 'stroke-dasharray': '0.1 5', 'stroke-linecap': 'round' }));
    // brilhos (estrelinhas) ao longo da fita
    const nS = btn ? 1 : Math.min(4, Math.round(w / 220) + 1);
    for (let i = 0; i < nS; i++) {
      const seg = (R() * n) | 0, t = 0.25 + R() * 0.5, x0 = xs[seg], x1 = xs[seg + 1];
      const x = x0 + (x1 - x0) * t, sag = Math.min(sagMax, (x1 - x0) * 0.09), y = top + 4 * sag * t * (1 - t) * 0.95, s = btn ? 2.6 : 3.4;
      const star = svgEl('path', { class: 'cstar', fill: '#fff6cf', d: `M${x},${y - s}Q${x},${y} ${x + s},${y}Q${x},${y} ${x},${y + s}Q${x},${y} ${x - s},${y}Q${x},${y} ${x},${y - s}Z` });
      star.style.animationDelay = `${(R() * 5).toFixed(2)}s`;
      g.append(star);
    }
    for (const x of xs) g.append(svgEl('circle', { cx: x.toFixed(1), cy: String(top), r: btn ? '2.2' : '2.8', fill: `url(#${id}p)` }));
    svg.lastChild.append(g);
    const st = { el, kind: 'gold', w, band: inside ? [0, H] : [-top - 2, maxSag + 6], lastShake: 0, lastBrush: 0, lastHover: 0 };
    const swing = (cls) => { g.classList.remove('swing', 'swing2'); void g.getBoundingClientRect(); g.classList.add(cls); };
    st.shake = (x, y) => { swing('swing'); if (cv) addBurst(x, y, false); tapSound(x); };
    st.brush = () => { const now = performance.now(); if (now - st.lastBrush > 500) { st.lastBrush = now; swing('swing2'); } };
    st.hover = st.brush;
    finish(st, 2);
  }

  // ---- Dia dos Namorados: coraçõezinhos pousados em cima; batem devagar; tocar → voam e voltam
  function buildLove(el, key, room, w, rad) {
    const btn = el.classList.contains('btn'), small = el.classList.contains('small'), inside = el.classList.contains('modal-head');
    if (inside) { dropCap(el, key); return; }
    let sMax = btn ? (small ? 12 : 16) : 23;
    if (room != null && room < sMax + 2) sMax = room - 2;
    if (sMax < 6) { dropCap(el, key); return; }
    const R = seeded(hashStr(`${el.className}|${el.textContent.slice(0, 40)}|${w}|h`));
    const M = Math.max(rad, 10) + 4;
    const want = btn ? (w < 130 ? 1 : 2) : Math.max(2, Math.min(10, Math.round(w / 105)));
    const hs = [];
    for (let tries = 0; hs.length < want && tries < 60; tries++) {
      const s = sMax * (0.62 + R() * 0.38), x = M + R() * Math.max(1, w - 2 * M);
      if (hs.some((o) => Math.abs(o.x - x) < (o.s + s) * 0.9)) continue;
      hs.push({ x, s, rot: (R() - 0.5) * 36, c: R() });
    }
    const { svg, finish } = decoBase(el, w, key, 'love');
    const id = `lv${++caps.uid}`, H = sMax + 4;
    svg.setAttribute('width', String(w)); svg.setAttribute('height', String(H)); svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
    svg.style.left = '0px'; svg.style.top = `${-H + 1}px`;
    const defs = svgEl('defs');
    [['a', '#ff8fb1', '#e5304f'], ['b', '#ffb3c8', '#ff5a87'], ['c', '#ff6f91', '#c9184a']].forEach(([k, c1, c2]) => {
      const gr = svgEl('linearGradient', { id: `${id}${k}`, x1: '0', y1: '0', x2: '0', y2: '1' });
      gr.append(svgEl('stop', { offset: '0', 'stop-color': c1 }), svgEl('stop', { offset: '1', 'stop-color': c2 }));
      defs.append(gr);
    });
    svg.append(defs);
    const inner = [];
    for (const o of hs) {
      // posição (atributo) › animação (CSS, em px) › forma (rodada e à escala)
      const pos = svgEl('g', { transform: `translate(${o.x.toFixed(1)} ${H - 0.5})` });
      const hb = svgEl('g', { class: 'hb' });
      const shape = svgEl('g', { transform: `rotate(${o.rot.toFixed(1)}) scale(${o.s.toFixed(2)})` });
      shape.append(svgEl('path', { d: HEART, fill: `url(#${id}${'abc'[(o.c * 3) | 0]})`, stroke: 'rgba(0,0,0,.25)', 'stroke-width': String(0.9 / o.s) }),
        svgEl('ellipse', { cx: '-0.22', cy: '-0.72', rx: '0.12', ry: '0.07', fill: '#fff', opacity: '.7', transform: 'rotate(-35 -0.22 -0.72)' }));
      hb.style.animationDelay = `${(R() * 3).toFixed(2)}s`;
      hb.append(shape); pos.append(hb); svg.append(pos); inner.push({ hb, x: o.x });
    }
    const st = { el, kind: 'love', w, band: [-H - 2, 4], lastShake: 0, lastBrush: 0, lastHover: 0 };
    const fly = (list) => {
      list.forEach(({ hb }) => { if (hb.classList.contains('fly')) return; hb.style.setProperty('--dx', `${rnd(-10, 10).toFixed(0)}px`); hb.style.setProperty('--dr', `${rnd(-40, 40).toFixed(0)}deg`); hb.classList.remove('back'); hb.classList.add('fly'); });
      setTimeout(() => stagger(list, ({ hb }) => { hb.classList.remove('fly'); hb.classList.add('back'); setTimeout(() => hb.classList.remove('back'), 700); }, 2500), 1100);
    };
    st.shake = (x, y) => { fly(inner); if (cv) addBurst(x, y, false); tapSound(x); };
    st.brush = (x) => { const near = inner.filter((o) => Math.abs(o.x - x) < 18 && !o.hb.classList.contains('fly')); if (near.length) fly(near); };
    st.hover = () => inner.forEach(({ hb }, i) => setTimeout(() => { hb.classList.remove('hop'); void hb.getBoundingClientRect(); hb.classList.add('hop'); }, i * 60));
    finish(st, Math.round(sMax * 0.8));
  }

  // ---- Carnaval: montinho de serpentinas/confetis em cima; tocar → explode em confetis e volta a juntar-se
  function buildConfetti(el, key, room, w, rad) {
    const btn = el.classList.contains('btn'), small = el.classList.contains('small'), inside = el.classList.contains('modal-head');
    if (inside) { dropCap(el, key); return; }
    let maxT = btn ? (small ? 5 : 8) : 11;
    if (room != null && room < maxT * 1.4 + 1) maxT = (room - 1.5) / 1.4;
    if (maxT < 2.5) { dropCap(el, key); return; }
    const R = seeded(hashStr(`${el.className}|${el.textContent.slice(0, 40)}|${w}|c`));
    const E = Math.max(10, Math.min(30, rad * 0.9 + 6, w * 0.25));
    const lumps = Array.from({ length: Math.max(2, Math.round(w / 50)) }, () => ({ x: R() * w, a: 0.3 + R() * 0.5, s: 8 + R() * 20 }));
    const thick = (x) => {
      const taper = smooth(0, E, x) * smooth(0, E, w - x);
      let v = 0.45;
      for (const L of lumps) v += L.a * Math.exp(-(((x - L.x) / L.s) ** 2));
      return maxT * taper * Math.min(1.2, v);
    };
    const arc = (x) => { if (!rad) return 0; const u = x < rad ? rad - x : x > w - rad ? x - (w - rad) : 0; return u > 0 ? rad - Math.sqrt(Math.max(0, rad * rad - u * u)) : 0; };
    const H = Math.ceil(maxT * 1.4) + 2;
    const cols = palette();
    const { svg, finish } = decoBase(el, w, key, 'confetti');
    svg.setAttribute('width', String(w)); svg.setAttribute('height', String(H + rad * 0.5 + 2)); svg.setAttribute('viewBox', `0 0 ${w} ${H + rad * 0.5 + 2}`);
    svg.style.left = '0px'; svg.style.top = `${-H}px`;
    const n = Math.min(btn ? 70 : 240, Math.round(w / (btn ? 2.6 : 3)));
    const bits = [];
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const x = E * 0.5 + R() * (w - E);
      const t = thick(x);
      if (t < 1.2) continue;
      i++;
      const y = H + arc(x) * 0.6 - R() ** 0.8 * t, kind = R(), c = cols[(R() * cols.length) | 0];
      const pos = svgEl('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
      const cf = svgEl('g', { class: 'cf' });
      const sz = btn ? 0.85 : 1;
      const shape = kind < 0.6 ? svgEl('rect', { x: (-2.4 * sz).toFixed(1), y: '-1.1', width: ((3.6 + R() * 2.6) * sz).toFixed(1), height: ((1.9 + R() * 1.1) * sz).toFixed(1), rx: '0.5', fill: c })
        : kind < 0.86 ? svgEl('circle', { r: ((1.2 + R() * 0.9) * sz).toFixed(2), fill: c })
          : svgEl('path', { d: 'M-4,0 q2,-2.6 4,0 t4,0', fill: 'none', stroke: c, 'stroke-width': '1.4', 'stroke-linecap': 'round' });   // serpentina
      shape.setAttribute('transform', `rotate(${(R() * 180).toFixed(0)})`);
      cf.append(shape); pos.append(cf); svg.append(pos); bits.push({ el: cf, x });
    }
    const st = { el, kind: 'confetti', w, band: [-H - 2, 4], lastShake: 0, lastBrush: 0, lastHover: 0 };
    const blow = (list, dir = 0) => {
      list.forEach(({ el: s }) => {
        if (s.classList.contains('fly') || s.classList.contains('gone')) return;
        s.style.setProperty('--dx', `${(rnd(-26, 26) + dir * 22).toFixed(0)}px`); s.style.setProperty('--dy', `${-rnd(14, 46).toFixed(0)}px`); s.style.setProperty('--dr', `${rnd(-400, 400).toFixed(0)}deg`);
        s.classList.remove('drop'); s.classList.add('fly');
        setTimeout(() => { s.classList.remove('fly'); s.classList.add('gone'); }, 900);
      });
      // voltam a cair aos poucos (o monte "junta-se" outra vez)
      setTimeout(() => stagger(list, ({ el: s }) => { s.classList.remove('gone'); s.classList.add('drop'); setTimeout(() => s.classList.remove('drop'), 600); }, 7000), 1200);
    };
    st.shake = (x, y) => { blow(bits.filter(() => Math.random() < 0.75)); if (cv) addBurst(x, y, false); tapSound(x); };
    st.brush = (x, dir) => { const near = bits.filter((b) => Math.abs(b.x - x) < 14); if (near.length) blow(near, dir); };
    finish(st, Math.round(maxT));
  }

  function scanCaps() {
    clearTimeout(caps.timer); caps.timer = 0;
    if (!caps.on) return;
    const todo = [];
    for (const el of document.querySelectorAll(CAP_SEL)) {
      if (el.id === 'tabs' && getComputedStyle(el).position !== 'fixed') continue;   // no computador a barra não é "flutuante"
      const w = Math.round(el.offsetWidth);
      if (!w) continue;
      // a "chave" muda se mudar a largura ou o espaço livre por cima → só então se refaz o monte
      const room = isInside(el) ? null : Math.min(30, Math.round(roomAbove(el)));
      const key = room === null ? String(w) : `${w}:${room}`;
      if (el.dataset.capw !== key || (!el.querySelector(':scope > .snowcap') && el.dataset.capt)) {
        todo.push([el, key, room, w, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0]);
      }
    }
    for (const [el, key, room, w, rad] of todo) buildCap(el, key, room, w, rad);
  }
  const scheduleCaps = () => { if (caps.on && !caps.timer) caps.timer = setTimeout(scanCaps, 120); };
  function startCaps(motion) {
    if (caps.on) return;
    caps.on = true; caps.motion = !!motion;
    if (motion) { document.addEventListener('pointerdown', onCapDown, { passive: true, capture: true }); document.addEventListener('pointermove', onCapMove, { passive: true }); document.addEventListener('pointerover', onCapOver, { passive: true }); }
    // junta todas as mudanças do mesmo instante num só varrimento, antes de o ecrã ser pintado (sem "piscar")
    let capRaf = 0;
    const soon = () => { if (!capRaf) capRaf = requestAnimationFrame(() => { capRaf = 0; scanCaps(); }); };
    caps.mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'attributes') { soon(); return; }
        for (const n of m.addedNodes) if (n.nodeType === 1 && !(n.classList && n.classList.contains('snowcap'))) { soon(); return; }
      }
    });
    caps.mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('resize', scheduleCaps);
    document.addEventListener('animationend', scheduleCaps, true);
    caps.poll = setInterval(() => { if (performance.now() - scrollT > 400) scanCaps(); }, 2500);   // não mede nada enquanto deslizas
    scanCaps();
  }
  function stopCaps() {
    if (!caps.on) return;
    caps.on = false;
    document.removeEventListener('pointerdown', onCapDown, { capture: true }); document.removeEventListener('pointermove', onCapMove); document.removeEventListener('pointerover', onCapOver);
    growing.clear(); cancelAnimationFrame(growRaf); growRaf = 0;
    if (caps.mo) caps.mo.disconnect();
    window.removeEventListener('resize', scheduleCaps);
    document.removeEventListener('animationend', scheduleCaps, true);
    clearInterval(caps.poll); clearTimeout(caps.timer); caps.timer = 0;
    for (const s of caps.set) { if (s.parentNode) { delete s.parentNode.dataset.capw; delete s.parentNode.dataset.capt; s.remove(); } }
    caps.set.clear();
  }

  // ---------------------------------------------------------------- ligar / desligar
  const INTERACTIVE = 'a, button, input, select, textarea, label, .card, .modal-wrap, .tour, [role="tab"], .chip, .rail-track, nav, .toast, .festa-garland, .festa-spider';
  function on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); listeners.push([t, ev, fn, opt]); }
  function start(festa, opts = {}) {
    stop();
    if (!festa) return;
    active = festa; country = opts.country || 'PT';
    cfg = { ...festa.fx };
    const root = document.documentElement;
    root.dataset.festa = festa.id;
    root.dataset.festaStyle = festa.ui || '';
    const fc = COUNTRIES[country];
    root.style.setProperty('--flag', fc.mini || `linear-gradient(90deg, ${fc.colors.join(', ')})`);
    root.style.setProperty('--flagline', `linear-gradient(90deg, ${fc.colors.map((c, i) => `${c} ${(i * 100) / fc.colors.length}%, ${c} ${((i + 1) * 100) / fc.colors.length}%`).join(', ')})`);
    const capKind = ['snow', 'gold', 'love', 'confetti'].find((k) => (festa.ui || '').split(/\s+/).includes(k));
    if (capKind) { caps.kind = capKind; startCaps(!(reduce() || opts.motion === false)); }          // os montes de neve também aparecem em «Só cores»
    if (cfg.tint) { root.style.setProperty('--festa1', cfg.tint[0]); root.style.setProperty('--festa2', cfg.tint[1]); }
    else { const c = COUNTRIES[country].colors; root.style.setProperty('--festa1', c[0]); root.style.setProperty('--festa2', c[c.length - 1]); }
    SND.on = opts.sound !== false;
    if (reduce() || opts.motion === false) {                 // só cores e decoração, sem animação
      on(window, 'pointerdown', () => { if (!SND.ctx && SND.on) { audio(); preloadSounds(); } }, { passive: true });
      return;
    }
    cv = document.createElement('canvas');
    cv.className = 'festa-canvas'; cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    ctx = cv.getContext('2d');
    resize();
    for (let i = 0; i < targetCount(); i++) spawnAmbient(true);
    nextAmbientFx = performance.now() + (cfg.kind === 'fireworks' ? 1500 : 6000);
    nextVisit = performance.now() + rnd(9000, 16000);
    on(window, 'resize', () => { resize(); ledgeAt = 0; });
    lastScrollY = window.scrollY; landedN = 0;
    on(window, 'scroll', onScroll, { passive: true });
    on(window, 'pointermove', (e) => {
      const now = performance.now();
      const dtm = Math.max(16, now - ptr.t);
      const vx = ptr.t ? ((e.clientX - ptr.x) / dtm) * 1000 : 0, vy = ptr.t ? ((e.clientY - ptr.y) / dtm) * 1000 : 0;
      ptr = { x: e.clientX, y: e.clientY, t: now, vx: Math.max(-1500, Math.min(1500, vx)), vy: Math.max(-1500, Math.min(1500, vy)) };
      if (e.pointerType === 'mouse' && now - lastTrail > 45 && !document.hidden) { lastTrail = now; trail(e.clientX, e.clientY); }
    }, { passive: true });
    on(window, 'pointerdown', (e) => {
      ptr = { x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0 };
      if (!SND.ctx && SND.on) { audio(); preloadSounds(); }            // o som só arranca depois de um toque (regra dos browsers)
      const sl = parts.find((p) => p.t === 'sleigh' && !p.hit && Math.abs(p.x - 20 - e.clientX) < 80 && Math.abs(p.y - e.clientY) < 40);
      if (sl) { sl.hit = true; giftDrop(sl.x, sl.y); play('natal', { x: e.clientX }); return; }
      if (e.target.closest && e.target.closest(INTERACTIVE)) return;     // não atrapalha botões nem cartões
      if (e.target.closest && e.target.closest('[data-capw], .snowman')) return;   // aí quem responde é o monte de neve
      addBurst(e.clientX, e.clientY, false);
      tapSound(e.clientX);
    }, { passive: true });
    last = performance.now();
    raf = requestAnimationFrame(step);
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    listeners.forEach(([t, ev, fn, opt]) => t.removeEventListener(ev, fn, opt)); listeners = [];
    if (cv) cv.remove();
    cv = null; ctx = null; parts = []; active = null; cfg = null;
    undecorate();
    stopCaps();
    const root = document.documentElement;
    delete root.dataset.festa; delete root.dataset.festaStyle;
    ['--festa1', '--festa2', '--flag', '--flagline'].forEach((v) => root.style.removeProperty(v));
  }
  // grande explosão (botão da festa no topo)
  function celebrate(x, y) {
    play(sounds().big, { x: x ?? null });
    if (!cv) return;
    addBurst(x ?? W / 2, y ?? H / 3, true);
    setTimeout(() => cv && addBurst(rnd(W * 0.2, W * 0.8), rnd(H * 0.15, H * 0.4), true), 260);
    if (cfg.frecce) frecce();
  }

  window.FILMES_FESTAS = Object.freeze({
    COUNTRIES, FESTAS, current, upcoming, countdown, start, stop, decorate, celebrate, setSound, play,
    burst: (x, y) => { if (!active) return; if (cv) addBurst(x, y, false); tapSound(x); },   // pequena festa num ponto (ex.: «Já vi»)
    _scan: () => { const t = performance.now(); scanCaps(); return performance.now() - t; },
    active: () => active, running: () => !!cv, _count: () => parts.length, _parts: () => parts, _sound: () => ({ on: SND.on, loaded: [...SND.bufs.keys()], ctx: SND.ctx ? SND.ctx.state : null }),
  });
})();
