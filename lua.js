// Đọc bảng dữ liệu trong file .lua (chỉ đọc dữ liệu, không chạy code Lua).
// docLua(text, ['tenBang']) -> { tenBang: Map }
function docLua(s, names) {
  let i = 0;
  const err = m => { throw Error(m + ' ở dòng ' + s.slice(0, i).split('\n').length); };
  const skip = () => {
    for (;;) {
      const c = s.charCodeAt(i);
      if (c <= 32 || c === 0xFEFF) i++;
      else if (c === 45 && s[i + 1] === '-') {
        if (s.startsWith('--[[', i)) { const e = s.indexOf(']]', i); i = e < 0 ? s.length : e + 2; }
        else { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e + 1; }
      } else return;
    }
  };
  const ESC = { n: '\n', t: '\t', r: '\r', a: '', b: '', f: '', v: '' };
  const str = q => {
    let o = '', a = ++i;
    for (;;) {
      const c = s[i];
      if (c === undefined) err('Thiếu dấu đóng chuỗi');
      if (c === q) { o += s.slice(a, i++); return o; }
      if (c === '\\') {
        o += s.slice(a, i++);
        const d = /^\d{1,3}/.exec(s.slice(i, i + 3));
        if (d) { // \228\184\173 = byte UTF-8
          const b = []; i--;
          for (let m; (m = /^\\(\d{1,3})/.exec(s.slice(i, i + 4)));) { b.push(+m[1]); i += m[0].length; }
          o += new TextDecoder().decode(new Uint8Array(b));
        } else { const k = s[i++]; o += k in ESC ? ESC[k] : k; }
        a = i;
      } else i++;
    }
  };
  const NUM = /-?(?:0x[\da-f]+|\d*\.?\d+(?:e[-+]?\d+)?)/iy, ID = /[A-Za-z_]\w*/y;
  const value = () => {
    skip();
    const c = s[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") return str(c);
    if (s.startsWith('[[', i)) { const e = s.indexOf(']]', i), v = s.slice(i + 2, e); i = e + 2; return v; }
    NUM.lastIndex = i; let m = NUM.exec(s);
    if (m) { i = NUM.lastIndex; return Number(m[0]); }
    ID.lastIndex = i; m = ID.exec(s);
    if (m) { i = ID.lastIndex; return m[0] === 'true' ? true : m[0] === 'false' ? false : null; }
    err('Không hiểu dữ liệu');
  };
  const table = () => {
    const t = new Map(); let n = 1; i++;
    for (;;) {
      skip();
      const c = s[i];
      if (c === '}') { i++; return t; }
      if (c === ',' || c === ';') { i++; continue; }
      if (c === undefined) err('Thiếu dấu }');
      let k;
      if (c === '[' && s[i + 1] !== '[') {
        i++; k = value(); skip(); if (s[i] !== ']') err('Thiếu dấu ]');
        i++; skip(); if (s[i] !== '=') err('Thiếu dấu ='); i++;
      } else {
        ID.lastIndex = i; const m = ID.exec(s);
        if (m) { const p = i; i = ID.lastIndex; skip(); if (s[i] === '=') { k = m[0]; i++; } else i = p; }
      }
      const v = value();
      t.set(k === undefined ? n++ : k, v);
    }
  };
  const out = {};
  for (const name of names) {
    const re = new RegExp('(?:^|[^\\w.])' + name + '\\s*=\\s*(?=\\{)', 'g');
    for (let m; (m = re.exec(s));) { i = re.lastIndex; const t = table(); if (t.size) out[name] = t; re.lastIndex = i; }
  }
  return out;
}

// Ghép 2 file Lua -> danh sách bộ [{id, ten, nhom, mon:[mã đồ], them:[mã thưởng, đổi màu]}]
function docBo(achievement, convert, tenNhom) {
  const A = docLua(achievement, ['gdAchievementDetailData', 'gdAchievementGenreDisplayName', 'gdAchievementGenreName']);
  const C = (convert && docLua(convert, ['gdSuitConvertData']).gdSuitConvertData) || new Map();
  if (!A.gdAchievementDetailData) throw Error('Không thấy bảng gdAchievementDetailData trong achievement_detail_data.lua');
  const V = A.gdAchievementGenreDisplayName || new Map(), Z = A.gdAchievementGenreName || new Map(), bo = new Map(), chu = new Map();
  const ds = [...A.gdAchievementDetailData.values()].filter(d => d.get('type') === 1).sort((a, b) => a.get('id') - b.get('id'));
  const vals = m => m instanceof Map ? [...m.values()] : [];
  const nhan = (c, id, k) => { if (c && !chu.has(c)) { chu.set(c, id); bo.get(id)[k].push(c); } };
  for (const d of ds) {
    const g = d.get('genre'), id = d.get('id');
    bo.set(id, { id, ten: String(d.get('name') || 'Bộ ' + id).trim(), nhom: String((tenNhom || {})[g] || V.get(g) || Z.get(g) || 'Khác').trim(), mon: [], them: [] });
    for (const c of vals(d.get('clothes'))) nhan(c, id, 'mon');
  }
  for (const d of ds) {
    for (const r of vals(d.get('rewardcomplex'))) if (r.get('type') === 0) nhan(r.get('id'), d.get('id'), 'them');
    if (d.get('reward_type') === 0) nhan(d.get('reward_id'), d.get('id'), 'them');
  }
  for (const id of [...C.keys()].sort((a, b) => a - b)) if (bo.has(id)) for (const x of vals(C.get(id))) for (const c of vals(x.get('clothes'))) nhan(c, id, 'them');
  return { bo, chu };
}
