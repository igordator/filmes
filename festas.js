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
    { id: 'natal', ui: 'snow', countries: ALL, range: (y) => [D(y, 12, 1), D(y, 12, 26)], chip: '🎄',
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
    { id: 'de-oktoberfest', ui: 'bavaria', countries: ['DE'], range: oktoberfest, chip: '🥨',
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
  let ptr = { x: -999, y: -999, t: 0 }, nextAmbientFx = 0, decorEls = [], listeners = [];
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

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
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
    return Math.max(3, Math.min(48, Math.round(base * k)));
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
    if (k === 'snow') Object.assign(p, { t: 'flake', r: rnd(0.8, 2.6), vy: rnd(14, 42), sw: rnd(8, 22), a: rnd(0.35, 0.8), star: Math.random() < 0.12 });
    else if (k === 'confetti') Object.assign(p, { t: 'conf', w: rnd(3, 6), hh: rnd(6, 11), vy: rnd(30, 60), sw: rnd(10, 30), c: pick(palette()), a: rnd(0.55, 0.9), vr: rnd(-4, 4) });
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
      if (k === 'snow') parts.push({ ...base, t: 'flake', r: rnd(1, 2.8), a: 0.9, g: 30 });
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
  function frecce() {   // Frecce Tricolori: três rastos verde/branco/vermelho a atravessar o topo
    const y = rnd(H * 0.12, H * 0.22), dir = Math.random() < 0.5 ? 1 : -1;
    parts.push({ t: 'frecce', x: dir > 0 ? -60 : W + 60, y, dir, life: 6, max: 6, trail: [] });
  }

  function step(now) {
    raf = requestAnimationFrame(step);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    if (now - last < 30) return;           // ~30 fps chega e poupa bateria
    last = now;
    ctx.clearRect(0, 0, W, H);
    const tgt = targetCount();
    let amb = 0;
    for (const p of parts) if (p.amb) amb++;
    if (amb < tgt && Math.random() < 0.3) spawnAmbient(false);
    if (cfg.kind === 'fireworks' && now > nextAmbientFx) { rocket(); nextAmbientFx = now + rnd(4500, 9000); }
    if (cfg.frecce && now > nextAmbientFx) { frecce(); nextAmbientFx = now + rnd(14000, 22000); }
    const pNear = now - ptr.t < 1200;
    const keep = [];
    for (const p of parts) {
      // o dedo/rato afasta as partículas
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
    if (p.t === 'flake') {
      ctx.fillStyle = '#fff';
      if (p.star) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.9; const r = p.r * 2.4;
        ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = p.rot + (i * Math.PI) / 3; ctx.moveTo(p.x - Math.cos(a) * r, p.y - Math.sin(a) * r); ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } ctx.stroke();
      } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); }
    } else if (p.t === 'conf') {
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

  // ---------------------------------------------------------------- decorações (luzes de Natal, fita da bandeira)
  function decorate(header) {
    undecorate();
    if (!header || !active) return;
    const fx = active.fx;
    if (fx.lights) {
      const n = Math.max(8, Math.min(26, Math.round(window.innerWidth / 52)));
      const cols = ['#ff4d4d', '#ffd36b', '#4dd1ff', '#5ee36a', '#ff7ae0'];
      let popped = 0;
      const wire = document.createElement('div');
      wire.className = 'festa-lights'; wire.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < n; i++) {
        const b = document.createElement('i');
        b.style.setProperty('--c', cols[i % cols.length]);
        b.style.animationDelay = `${(i % 5) * 0.37}s`;
        b.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          const ci = (cols.indexOf(b.style.getPropertyValue('--c')) + 1) % cols.length;
          b.style.setProperty('--c', cols[ci]); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
          const r = b.getBoundingClientRect();
          if (cv) addBurst(r.left + r.width / 2, r.bottom + 4, false);
          if (++popped % 6 === 0 && cv) { for (let k = 0; k < 4; k++) setTimeout(() => addBurst(rnd(W * 0.2, W * 0.8), rnd(H * 0.2, H * 0.4), true), k * 220); }
        });
        wire.append(b);
      }
      header.append(wire); decorEls.push(wire);
    }
    if (fx.ribbon || fx.bavaria) {
      const rib = document.createElement('div');
      rib.className = `festa-ribbon ${fx.bavaria ? 'bavaria' : ''}`; rib.setAttribute('aria-hidden', 'true');
      if (!fx.bavaria) {
        const cols = COUNTRIES[country].colors;
        rib.style.background = `linear-gradient(90deg, ${cols.map((c, i) => `${c} ${(i * 100) / cols.length}%, ${c} ${((i + 1) * 100) / cols.length}%`).join(', ')})`;
      }
      header.append(rib); decorEls.push(rib);
    }
  }
  function undecorate() { decorEls.forEach((e) => e.remove()); decorEls = []; }

  // ---------------------------------------------------------------- ligar / desligar
  const INTERACTIVE = 'a, button, input, select, textarea, label, .card, .modal-wrap, .tour, [role="tab"], .chip, .rail-track, nav, .toast, .festa-lights';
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
    if (cfg.tint) { root.style.setProperty('--festa1', cfg.tint[0]); root.style.setProperty('--festa2', cfg.tint[1]); }
    else { const c = COUNTRIES[country].colors; root.style.setProperty('--festa1', c[0]); root.style.setProperty('--festa2', c[c.length - 1]); }
    if (reduce() || opts.motion === false) return;           // só cores e decoração, sem animação
    cv = document.createElement('canvas');
    cv.className = 'festa-canvas'; cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    ctx = cv.getContext('2d');
    resize();
    for (let i = 0; i < targetCount(); i++) spawnAmbient(true);
    nextAmbientFx = performance.now() + (cfg.kind === 'fireworks' ? 1500 : 6000);
    on(window, 'resize', resize);
    on(window, 'pointermove', (e) => { ptr = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
    on(window, 'pointerdown', (e) => {
      ptr = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (e.target.closest && e.target.closest(INTERACTIVE)) return;     // não atrapalha botões nem cartões
      addBurst(e.clientX, e.clientY, false);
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
    const root = document.documentElement;
    delete root.dataset.festa; delete root.dataset.festaStyle;
    ['--festa1', '--festa2', '--flag', '--flagline'].forEach((v) => root.style.removeProperty(v));
  }
  // grande explosão (botão da festa no topo)
  function celebrate(x, y) {
    if (!cv) return;
    addBurst(x ?? W / 2, y ?? H / 3, true);
    setTimeout(() => cv && addBurst(rnd(W * 0.2, W * 0.8), rnd(H * 0.15, H * 0.4), true), 260);
    if (cfg.frecce) frecce();
  }

  window.FILMES_FESTAS = Object.freeze({
    COUNTRIES, FESTAS, current, upcoming, start, stop, decorate, celebrate,
    active: () => active, running: () => !!cv, _count: () => parts.length,
  });
})();
