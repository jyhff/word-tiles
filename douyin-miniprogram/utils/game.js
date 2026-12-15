/* =========================================================
   词灵牌局 · 引擎（抖音小程序移植版）
   与 word-tiles.html 的引擎层一一对应，仅把 DOM 渲染改为
   视图模型（VM）+ 回调，把 localStorage 改为 tt.* 存储 API。
   ========================================================= */
const DATA = require('./data.js');

const WORDS = DATA.WORDS;
const VAL = DATA.VAL;
const COUNTS = DATA.COUNTS;

const DICT = new Set(WORDS.trim().split(/\s+/));
const ALL_WORDS = [...DICT];

/* 词义表：单词<TAB>中文释义 */
const GLOSS = {};
DATA.GLOSS_RAW.trim().split('\n').forEach(line => {
  const i = line.indexOf('\t');
  if (i > 0) GLOSS[line.slice(0, i)] = line.slice(i + 1);
});
function glossOf(w){ return GLOSS[w] || ''; }

/* ---------- 难度 ---------- */
const TIERS = {
  starter: { label: '入门', hand: 14, slots: 5 },
  core:    { label: '进阶', hand: 12, slots: 5 },
  hard:    { label: '挑战', hand: 12, slots: 4 }
};
const MAX_ROUND = 8;
const START_GOLD = 8;
const MAX_HEARTS = 3;

/* ---------- 存储（替代 localStorage） ---------- */
function storageGet(key){
  try{
    if (typeof tt === 'undefined' || !tt.getStorageSync) return null;
    const v = tt.getStorageSync(key);
    if (v === '' || v === null || v === undefined) return null;
    return v;
  }catch(e){ return null; }
}
function storageSet(key, value){
  try{
    if (typeof tt === 'undefined' || !tt.setStorageSync) return;
    tt.setStorageSync(key, value);
  }catch(e){}
}

function loadSettings(){
  const s = { tier: 'core', case: 'upper' };
  try{
    let o = storageGet('wordTilesSettings');
    if (typeof o === 'string') o = JSON.parse(o);
    if (o && TIERS[o.tier]) s.tier = o.tier;
    if (o && (o.case === 'upper' || o.case === 'lower')) s.case = o.case;
  }catch(e){}
  return s;
}
const settings = loadSettings();
function saveSettings(){
  storageSet('wordTilesSettings', { tier: settings.tier, case: settings.case });
}
function wordText(w){ return settings.case === 'lower' ? w : w.toUpperCase(); }

/* ---------- 纯函数 ---------- */
function shuffle(a){
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function letterSum(w){
  let s = 0;
  for (const c of w) s += VAL[c] || 0;
  return s;
}
function tileValue(t){
  const base = (VAL[t.ch] || 0) * (t.star || 1);
  return base + ((t.star || 1) > 1 && owned('star') ? 5 : 0);
}
function canForm(tiles, w){
  const cnt = new Array(26).fill(0);
  for (const t of tiles) cnt[t.ch.charCodeAt(0) - 97]++;
  for (const c of w){
    const i = c.charCodeAt(0) - 97;
    if (--cnt[i] < 0) return false;
  }
  return true;
}
let _fSig = null, _fList = [];
function formableWords(tiles){
  const sig = tiles.map(t => t.ch).join('|');
  if (tiles === state.hand && sig === _fSig) return _fList;
  const out = [];
  for (const w of ALL_WORDS){
    if (w.length <= tiles.length && canForm(tiles, w)) out.push(w);
  }
  if (tiles === state.hand){ _fSig = sig; _fList = out; }
  return out;
}
function priceOf(ch){
  const v = VAL[ch] || 1;
  return v <= 1 ? 1 : v <= 3 ? 2 : 3;
}

/* 词性 & 词条标签 */
const TAG_CACHE = {};
function tagsOf(w){
  if (TAG_CACHE[w]) return TAG_CACHE[w];
  const t = [];
  const g = glossOf(w);
  const m = /^([a-z\/]+)\./.exec(g);
  if (m){
    const ps = m[1].split('/');
    if (ps.indexOf('n') >= 0) t.push('n');
    if (ps.some(p => p.charAt(0) === 'v')) t.push('v');
    if (ps.some(p => p === 'a')) t.push('a');
  }
  if (w.length >= 7) t.push('l');
  if (/[jqxz]/.test(w)) t.push('r');
  TAG_CACHE[w] = t;
  return t;
}

const SYN = {
  n: { label: '名词', th: [2, 4, 6], fx: ['伤害 +15%', '伤害 +30%', '伤害 +50%'] },
  v: { label: '动词', th: [2, 4, 6], fx: ['连击步进 +0.10', '连击步进 +0.20', '连击步进 +0.35'] },
  a: { label: '形容词', th: [2, 4, 6], fx: ['每回合首词 +1 金', '提示多给 1 个词', '商店字母 -1 金'] },
  l: { label: '长词 ≥7', th: [2, 4], fx: ['伤害 +8', '伤害 +18'] },
  r: { label: '稀有 JQ XZ', th: [2, 3], fx: ['无视护甲', '伤害 ×1.5'] }
};
const SYN_KEYS = ['n', 'v', 'a', 'l', 'r'];

/* 词灵特性 */
const TRAITS = {
  open: { label: '无特性', desc: '来者不拒，什么词都吃。', gate: () => null },
  long6: { label: '只吃长词', desc: '只有 6 字母以上的词能造成伤害。',
    gate: w => w.length >= 6 ? null : '它只吃 6 字母以上的长词，这个词太短。' },
  noe: { label: '免疫 E', desc: '含字母 E 的词完全无效。',
    gate: w => w.indexOf('e') < 0 ? null : '含 E 的词对它无效，换个不含 E 的词。' },
  short4: { label: '只吃短词', desc: '只有 3–4 字母的词能造成伤害。',
    gate: w => w.length <= 4 ? null : '它只吃 3–4 字母的短词，长词会滑开。' },
  rareArmor: { label: '稀有护甲', desc: '只有含 J Q X Z 的词才能穿透护甲。', gate: () => null },
  regen: { label: '再生', desc: '每次被击中后回复 4 点血。', gate: () => null }
};

/* 8 只词灵 */
const ROSTER = [
  { name: '词灵·蚁',   sigil: '蚁', hp: 45,  armor: 0, trait: 'open' },
  { name: '词灵·石像', sigil: '石', hp: 80,  armor: 2, trait: 'long6' },
  { name: '词灵·雾',   sigil: '雾', hp: 120, armor: 2, trait: 'noe' },
  { name: '词灵·双头', sigil: '双', hp: 165, armor: 3, trait: 'short4' },
  { name: '词灵·铁壁', sigil: '壁', hp: 215, armor: 7, trait: 'rareArmor' },
  { name: '词灵·苔',   sigil: '苔', hp: 275, armor: 4, trait: 'regen' },
  { name: '词灵·幽影', sigil: '影', hp: 340, armor: 5, trait: 'long6' },
  { name: '词灵王',    sigil: '王', hp: 420, armor: 8, trait: 'rareArmor', boss: true }
];
const TIER_HP = { starter: 0.85, core: 1, hard: 1.15 };

/* 遗物 */
const RELICS = [
  { id: 'wildE',       name: '万能 E',     desc: '每回合开始送 1 张 E' },
  { id: 'firstDouble', name: '首击双倍',   desc: '每回合第一个词伤害 ×2' },
  { id: 'halfShop',    name: '批发商',     desc: '商店所有字母 -1 金' },
  { id: 'moreHand',    name: '扩充字母区', desc: '字母区上限 +2' },
  { id: 'interest',    name: '银行家',     desc: '利息上限 +2' },
  { id: 'freeRoll',    name: '免费刷新',   desc: '每回合 1 次免费刷新' },
  { id: 'keepStar',    name: '星辉',       desc: '开局送 1 颗随机金星' },
  { id: 'comboKeep',   name: '惯性',       desc: '扇空时连击只掉 1 层，不清零' },
  { id: 'pierce',      name: '破甲锥',     desc: '所有攻击无视 3 点护甲' },
  { id: 'fourth',      name: '追加一击',   desc: '每回合攻击次数 +1' },
  { id: 'golden',      name: '点金手',     desc: '每回合额外 +3 金' },
  { id: 'wildcard',    name: '词根库',     desc: '每回合 2 次免费换字母' }
];

/* 城邦：每局开局随机，全局生效 */
const CITIES = [
  { id: 'market',  name: '词灵市集',   desc: '开局 +5 金，每回合收入 +1 金', fx: { gold: 5, income: 1 } },
  { id: 'forge',   name: '字母熔炉',   desc: '商店所有字母 -1 金，但词灵血量 +10%', fx: { shopMinus: 1, hpMul: 0.10 } },
  { id: 'storm',   name: '风暴竞技场', desc: '每回合攻击次数 +1，但词灵血量 +25%', fx: { hits: 1, hpMul: 0.25 } },
  { id: 'scholar', name: '学者回廊',   desc: '学会一个新词 +4 金，但词灵血量 +10%', fx: { codexGold: 4, hpMul: 0.10 } },
  { id: 'long',    name: '长词荒野',   desc: '6 字母以上的词伤害 +30%', fx: { longMul: 0.30 } },
  { id: 'nest',    name: '词灵巢穴',   desc: '每回合开始随机送 1 张字母', fx: { freeTile: 1 } },
  { id: 'calm',    name: '静默之湖',   desc: '连击上限提到 3.0，连击步进 +0.05', fx: { comboCap: 0.8, comboStep: 0.05 } }
];

/* 海克斯：第 1、4、7 回合各三选一，银 / 金 / 彩三档 */
const HEXES = [
  { id: 'golden',      tier: 1, name: '点金手',   desc: '每回合额外 +3 金' },
  { id: 'firstDouble', tier: 1, name: '先手',     desc: '每回合第一个词伤害 ×2' },
  { id: 'wildE',       tier: 1, name: '万能 E',   desc: '每回合开始送 1 张 E' },
  { id: 'flat',        tier: 2, name: '锋刃',     desc: '每次攻击额外 +6 真实伤害' },
  { id: 'star',        tier: 2, name: '星辉',     desc: '金星字母面值额外 +5' },
  { id: 'moreHand',    tier: 2, name: '备席',     desc: '字母区上限 +2' },
  { id: 'pct',         tier: 3, name: '词力共鸣', desc: '所有词伤害 +25%' },
  { id: 'pierce',      tier: 3, name: '破甲',     desc: '所有攻击无视 3 点护甲' },
  { id: 'fourth',      tier: 3, name: '狂风',     desc: '每回合攻击次数 +1' }
];
const HEX_TIER = { 1: '银', 2: '金', 3: '彩' };

let uid = 0;
function rnd(n){ return Math.floor(Math.random() * n); }

/* ========================= 状态 ========================= */
const CODEX = (() => {
  const s = new Set();
  try{
    let arr = storageGet('wordSpiritCodex');
    if (typeof arr === 'string') arr = JSON.parse(arr);
    if (Array.isArray(arr)) arr.forEach(w => DICT.has(w) && s.add(w));
  }catch(e){}
  return s;
})();
function saveCodex(){
  storageSet('wordSpiritCodex', [...CODEX]);
}

const state = {
  phase: 'prep', round: 1, gold: START_GOLD, hearts: MAX_HEARTS,
  hand: [], shop: [], locked: false, freeRolls: 0, freeSwaps: 0,
  enemy: null, hits: 0, combo: 0, battleDmg: 0, battleLog: [], usedWords: [],
  selected: [], relics: [], hexes: [], city: null, last: null, over: false, won: false,
  msg: '', msgType: '', shopMsg: '', shopWarn: false, newWords: [], hintIdx: 0,
  log: [], rollCost: 2, totalDmg: 0, syn: null,
  hintIds: [], shake: false,
  modal: { open: false, rules: false, title: '', sub: '', lead: '', rows: [], newWords: [], picks: [], actions: [] }
};

function tierCfg(){ return TIERS[settings.tier]; }
function cityFx(){ return state.city ? state.city.fx : {}; }
function owned(id){ return state.relics.indexOf(id) >= 0 || state.hexes.indexOf(id) >= 0; }
function hasRelic(id){ return state.relics.indexOf(id) >= 0; }
function cap(){ return tierCfg().hand + (owned('moreHand') ? 2 : 0); }
function hitsPerRound(){ return 4 + (owned('fourth') ? 1 : 0) + (cityFx().hits || 0); }
function shopSlots(){ return tierCfg().slots; }
function interestCap(){ return 3 + (hasRelic('interest') ? 2 : 0); }
function shopPrice(ch){
  let p = priceOf(ch) - (hasRelic('halfShop') ? 1 : 0) - (cityFx().shopMinus || 0);
  if (synLv('a') >= 3) p -= 1;
  return Math.max(1, p);
}
/* ---------- 羁绊统计 ---------- */
function synTable(tiles){
  const ts = tiles || state.hand;
  const words = formableWords(ts);
  const marks = { n: new Set(), v: new Set(), a: new Set(), l: new Set(), r: new Set() };
  for (const w of words){
    const tags = tagsOf(w);
    if (!tags.length) continue;
    const used = new Set();
    for (const c of w){
      const t = ts.find(x => x.ch === c && !used.has(x.id));
      if (t) used.add(t.id);
    }
    tags.forEach(tag => { if (marks[tag]) used.forEach(id => marks[tag].add(id)); });
  }
  const out = {};
  SYN_KEYS.forEach(k => out[k] = marks[k].size);
  return out;
}
function refreshSyn(){ state.syn = synTable(state.hand); return state.syn; }
function synCount(k){ return (state.syn || refreshSyn())[k] || 0; }
function synLv(k){
  const n = synCount(k), th = SYN[k].th;
  let lv = 0;
  th.forEach((t, i) => { if (n >= t) lv = i + 1; });
  return lv;
}

/* ---------- 词灵 ---------- */
function makeEnemy(round){
  const b = ROSTER[round - 1];
  const scale = (TIER_HP[settings.tier] || 1) * (1 + (cityFx().hpMul || 0));
  const hp = Math.round(b.hp * scale);
  return { name: b.name, sigil: b.sigil, max: hp, hp: hp, armor: b.armor, trait: b.trait, boss: !!b.boss };
}
function randomTile(){
  const keys = Object.keys(COUNTS);
  const total = keys.reduce((a, k) => a + COUNTS[k], 0);
  let r = rnd(total);
  for (const ch of keys){
    r -= COUNTS[ch];
    if (r < 0) return { id: uid++, ch, star: 1 };
  }
  return { id: uid++, ch: 'e', star: 1 };
}
function pushLog(t){
  state.log.unshift('R' + state.round + ' · ' + t);
  if (state.log.length > 50) state.log.pop();
}
function note(text, warn){
  if (state.phase === 'battle'){ state.msg = text; state.msgType = warn ? 'warn' : ''; }
  else { state.shopMsg = text; state.shopWarn = !!warn; }
  render();
}

/* ---------- 三合升星 ---------- */
function mergeTray(){
  const stars = [];
  for (let guard = 0; guard < 20; guard++){
    const groups = {};
    state.hand.forEach(t => {
      const k = t.ch + '|' + (t.star || 1);
      (groups[k] = groups[k] || []).push(t);
    });
    let hit = null;
    for (const k in groups){
      if (groups[k].length >= 3 && groups[k][0].star < 9){ hit = groups[k]; break; }
    }
    if (!hit) break;
    const ch = hit[0].ch, st = hit[0].star;
    const ids = hit.slice(0, 3).map(t => t.id);
    state.hand = state.hand.filter(t => ids.indexOf(t.id) < 0);
    state.hand.push({ id: uid++, ch, star: st * 3, fresh: true });
    stars.push({ ch, star: st * 3 });
  }
  if (stars.length){
    state.hand.sort((a, b) => a.ch < b.ch ? -1 : a.ch > b.ch ? 1 : (a.star - b.star));
    stars.forEach(s => pushLog('合出 <b>' + wordText(s.ch) + '</b> 金星（面值 ' + s.star + ' 倍）'));
  }
  refreshSyn();
  return stars;
}

/* ---------- 商店 ---------- */
function rollShop(force){
  const keep = state.locked && !force;
  const next = [];
  for (let i = 0; i < shopSlots(); i++){
    const old = keep ? state.shop[i] : null;
    if (old && !old.sold){ next.push({ ch: old.ch, cost: old.cost, sold: false }); continue; }
    const t = randomTile();
    next.push({ ch: t.ch, cost: shopPrice(t.ch), sold: false });
  }
  state.shop = next;
}
function reroll(){
  if (state.phase !== 'prep' || state.over) return;
  if (state.freeRolls > 0){ state.freeRolls--; rollShop(true); note('免费刷新一次。'); return; }
  if (state.gold < 2){ note('刷新要 2 金。', true); return; }
  state.gold -= 2;
  rollShop(true);
  note('刷新完成。');
}
function buyTile(i){
  if (state.phase !== 'prep' || state.over) return;
  const s = state.shop[i];
  if (!s || s.sold) return;
  if (state.hand.length >= cap()){ note('字母区已满（' + cap() + ' 张），先拼词腾位置。', true); return; }
  if (state.gold < s.cost){ note('金币不够，「' + wordText(s.ch) + '」要 ' + s.cost + ' 金。', true); return; }
  state.gold -= s.cost;
  s.sold = true;
  state.hand.push({ id: uid++, ch: s.ch, star: 1 });
  refreshSyn();
  const stars = mergeTray();
  if (stars.length) note('买下 <b>' + wordText(s.ch) + '</b>，并合成了 ' + stars.length + ' 颗金星。');
  else note('买下 <b>' + wordText(s.ch) + '</b>（-' + s.cost + ' 金）。');
  render();
}

/* ---------- 伤害 ---------- */
function usedTiles(word, tiles){
  const pool = (tiles || state.hand).slice().sort((a, b) => tileValue(b) - tileValue(a));
  const used = [];
  for (const c of word){
    const i = pool.findIndex(t => t.ch === c);
    if (i < 0) return null;
    used.push(pool[i]); pool.splice(i, 1);
  }
  return used;
}
function comboStep(){ return 0.10 + (cityFx().comboStep || 0) + [0, 0.10, 0.20, 0.35][synLv('v')]; }
function comboMult(){ return Math.min(2.2 + (cityFx().comboCap || 0), 1 + comboStep() * state.combo); }
function damageOf(w, tiles){
  if (!w || !DICT.has(w)) return 0;
  const u = usedTiles(w, tiles);
  const sum = u ? u.reduce((a, t) => a + tileValue(t), 0) : letterSum(w);
  const flat = synLv('l') >= 2 ? 18 : synLv('l') >= 1 ? 8 : 0;
  const base = sum + Math.max(0, w.length - 3) * 3 + flat;
  let mult = comboMult() * (1 + [0, 0.15, 0.30, 0.50][synLv('n')]);
  if (synLv('r') >= 2) mult *= 1.5;
  if (owned('firstDouble') && state.hits === 0) mult *= 2;
  if (cityFx().longMul && w.length >= 6) mult *= 1 + cityFx().longMul;
  if (owned('pct')) mult *= 1.25;
  return Math.max(1, Math.round(base * mult));
}

/* ---------- 回合流程 ---------- */
function startRun(){
  uid = 0;
  _fSig = null; _fList = [];
  state.phase = 'prep'; state.round = 1; state.gold = START_GOLD; state.hearts = MAX_HEARTS;
  state.hand = []; state.relics = []; state.hexes = []; state.selected = []; state.locked = false;
  state.over = false; state.won = false; state.battleLog = []; state.log = [];
  state.msg = ''; state.msgType = ''; state.shopMsg = ''; state.shopWarn = false;
  state.hintIdx = 0; state.last = null; state.newWords = []; state.combo = 0; state.hits = 0;
  state.usedWords = []; state.totalDmg = 0; state.hintIds = []; state.shake = false;
  state.city = CITIES[rnd(CITIES.length)];
  state.gold += cityFx().gold || 0;
  const start = Math.max(7, tierCfg().hand - 4);
  for (let i = 0; i < start; i++) state.hand.push(randomTile());
  mergeTray();
  state.enemy = makeEnemy(1);
  state.freeRolls = owned('freeRoll') ? 1 : 0;
  state.freeSwaps = owned('wildcard') ? 2 : 0;
  rollShop(true);
  pushLog('牌局开始：' + tierCfg().label + '档 · 城邦「' + state.city.name + '」，' + state.gold + ' 金、' + state.hand.length + ' 张字母。');
  render();
  showHexPick();
}
function beginRound(){
  state.phase = 'prep';
  state.selected = []; state.combo = 0; state.hits = 0; state.battleDmg = 0;
  state.battleLog = []; state.hintIdx = 0; state.msg = ''; state.msgType = '';
  state.shopMsg = ''; state.shopWarn = false; state.newWords = []; state.usedWords = [];
  state.hintIds = []; state.shake = false;
  state.enemy = makeEnemy(state.round);
  state.freeRolls = owned('freeRoll') ? 1 : 0;
  state.freeSwaps = owned('wildcard') ? 2 : 0;

  const inc = 5 + (cityFx().income || 0) + Math.min(interestCap(), Math.floor(state.gold / 10)) + (owned('golden') ? 3 : 0);
  state.gold += inc;

  if (owned('wildE')) state.hand.push({ id: uid++, ch: 'e', star: 1 });
  for (let i = 0; i < (cityFx().freeTile || 0); i++) state.hand.push(randomTile());
  while (state.hand.length < 3) state.hand.push(randomTile());
  _fSig = null;
  mergeTray();
  rollShop(false);
  pushLog('第 ' + state.round + ' 回合备战：收入 +' + inc + ' 金。');
  render();
  if (state.round === 4 || state.round === 7) showHexPick();
}
function startBattle(){
  if (state.phase !== 'prep' || state.over) return;
  if (state.hand.length < 3){ note('字母太少，先买几张。', true); return; }
  if (!formableWords(state.hand).length){ note('这手字母拼不出词，先买几张或换个字母。', true); return; }
  state.phase = 'battle';
  state.hits = 0; state.combo = 0; state.battleDmg = 0; state.usedWords = [];
  state.battleLog = []; state.selected = []; state.msg = ''; state.msgType = '';
  state.hintIds = [];
  refreshSyn();
  pushLog('开战：' + state.enemy.name + '（' + TRAITS[state.enemy.trait].desc + '）。');
  render();
}

/* ---------- 战斗操作 ---------- */
function currentWord(){
  return state.selected
    .map(id => state.hand.find(t => t.id === id))
    .filter(Boolean).map(t => t.ch).join('');
}
function toggleSelect(id){
  if (state.over || state.phase !== 'battle') return;
  const i = state.selected.indexOf(id);
  if (i >= 0) state.selected.splice(i, 1); else state.selected.push(id);
  state.msg = ''; state.hintIdx = 0; state.hintIds = [];
  render();
}
function unselectAt(i){
  if (state.over || state.phase !== 'battle') return;
  if (i >= 0 && i < state.selected.length){
    state.selected.splice(i, 1);
    state.msg = '';
    state.hintIds = [];
    render();
  }
}
function clearSel(){ state.selected = []; state.msg = ''; state.hintIds = []; render(); }
let shakeTimer = null;
function shakeSel(){
  state.shake = true;
  notify();
  if (shakeTimer) clearTimeout(shakeTimer);
  shakeTimer = setTimeout(() => {
    state.shake = false;
    shakeTimer = null;
    notify();
  }, 320);
}
function breakCombo(){
  state.combo = hasRelic('comboKeep') ? Math.max(0, state.combo - 1) : 0;
}
function attack(){
  if (state.over || state.phase !== 'battle') return;
  const w = currentWord();
  if (w.length < 3){ note('至少拼 3 个字母。', true); return; }
  if (!DICT.has(w)){ note('「' + wordText(w) + '」不在词库，换个拼法。', true); shakeSel(); breakCombo(); render(); return; }
  if (state.usedWords.indexOf(w) >= 0){ note('「' + wordText(w) + '」本回合已经打过了，换个词。', true); shakeSel(); return; }
  const gate = TRAITS[state.enemy.trait].gate(w);
  if (gate){ note(gate, true); shakeSel(); breakCombo(); render(); return; }

  let fresh = false;
  if (!CODEX.has(w)){
    CODEX.add(w); saveCodex();
    const bonus = cityFx().codexGold || 1;
    state.gold += bonus; state.newWords.push(w); fresh = true;
    pushLog('学会新词 <b>' + wordText(w) + '</b>（+' + bonus + ' 金）');
  }

  const selTiles = state.selected.map(id => state.hand.find(t => t.id === id)).filter(Boolean);
  const dmg = damageOf(w, selTiles);
  const pierce = synLv('r') >= 1 || owned('pierce') ||
    (state.enemy.trait === 'rareArmor' && /[jqxz]/.test(w));
  const armor = Math.max(0, state.enemy.armor - (owned('pierce') ? 3 : 0));
  const eff = pierce ? 0 : armor;
  const loss = Math.max(1, dmg - eff) + (owned('flat') ? 6 : 0);

  state.hits += 1;
  state.combo += 1;
  state.usedWords.push(w);
  state.enemy.hp = Math.max(0, state.enemy.hp - loss);
  state.battleDmg += loss;
  state.totalDmg = (state.totalDmg || 0) + loss;
  state.last = { word: w, dmg: loss };
  state.battleLog.unshift({ word: w, dmg: loss, raw: dmg, armor: eff, fresh, pierce });

  state.selected = []; state.hintIdx = 0; state.hintIds = [];

  pushLog('攻击 <b>' + wordText(w) + '</b>：' + dmg + ' 伤害' +
    (eff ? ' − ' + eff + ' 护甲' : (pierce ? '（破甲）' : '')) + ' → 扣血 ' + loss + '。');

  if (state.enemy.trait === 'regen' && state.enemy.hp > 0){
    state.enemy.hp = Math.min(state.enemy.max, state.enemy.hp + 4);
    pushLog('苔灵再生，回复 4 血。');
  }
  refreshSyn();
  state.msg = ''; state.msgType = '';

  if (state.enemy.hp <= 0){ render(); return winRound(); }
  if (state.hits >= hitsPerRound()){ render(); return loseRound(); }
  render();
  checkStuck();
}
function checkStuck(){
  if (state.phase !== 'battle' || state.over) return;
  if (state.hand.length >= 3) return;
  pushLog('字母区只剩 ' + state.hand.length + ' 张，拼不出词，本回合结束。');
  loseRound();
}

function swapOne(){
  if (state.over || state.phase !== 'battle') return;
  if (state.selected.length !== 1){ note('选中 1 张字母再换。', true); return; }
  const freeUse = state.freeSwaps > 0;
  const rescue = !formableWords(state.hand).filter(w => state.usedWords.indexOf(w) < 0).length;
  if (!freeUse && !rescue && state.gold < 1){ note('换字母要 1 金。', true); return; }
  const id = state.selected[0];
  const i = state.hand.findIndex(t => t.id === id);
  if (i < 0) return;
  if (freeUse) state.freeSwaps -= 1;
  else if (!rescue) state.gold -= 1;
  state.hand[i] = randomTile();
  state.selected = []; state.hintIdx = 0; state.hintIds = [];
  breakCombo();
  mergeTray();
  note('换掉一张字母' + (freeUse ? '（免费次数）' : (rescue ? '（拼不出词，免费用）' : '（-1 金）')) + '。');
}

function hint(){
  if (state.over || state.phase !== 'battle') return;
  const gate = TRAITS[state.enemy.trait].gate;
  const list = formableWords(state.hand)
    .filter(w => !gate(w) && state.usedWords.indexOf(w) < 0)
    .map(w => ({ w, dmg: damageOf(w) }))
    .sort((a, b) => b.dmg - a.dmg || b.w.length - a.w.length || (a.w < b.w ? -1 : 1));
  if (!list.length){ note('这手字母拼不出能打它的词，换几张试试。', true); return; }
  const extra = Math.min(synLv('a') >= 2 ? 2 : 1, list.length);
  const start = state.hintIdx % list.length;
  const shown = [];
  for (let k = 0; k < extra; k++) shown.push(list[(start + k) % list.length]);
  state.msg = '可打：' + shown.map(s => '<b>' + wordText(s.w) + '</b>（' + s.dmg + ' 伤害）').join('、') +
    ' · 第 ' + (start + 1) + '/' + list.length + ' 个' + (list.length > 1 ? '，再点「提示」换下一批' : '');
  state.msgType = '';
  state.hintIdx = (start + extra) % list.length;
  render();
  highlightWord(shown[0].w);
}
function highlightWord(w){
  const used = new Set(), ids = [];
  for (const c of w){
    const t = state.hand.find(x => x.ch === c && !used.has(x.id));
    if (!t) continue;
    used.add(t.id); ids.push(t.id);
  }
  state.hintIds = ids;
  notify();
}

/* ---------- 结算 / 弹窗 ---------- */
function emptyModal(){
  return { open: false, rules: false, title: '', sub: '', lead: '', rows: [], newWords: [], picks: [], actions: [] };
}
function openModal(m){
  state.modal = Object.assign(emptyModal(), { open: true }, m || {});
  notify();
}
function closeModal(){
  state.modal = emptyModal();
  notify();
}
function openRules(){
  state.modal = Object.assign(emptyModal(), { open: true, rules: true });
  notify();
}
function modalRows(st){
  return [
    { k: '本回合伤害', v: String(st.dmg) },
    { k: '出手次数', v: st.hits + ' / ' + hitsPerRound() },
    { k: st.fail ? '词灵剩余血量' : '通关奖励', v: st.fail ? Math.max(0, state.enemy.hp) + ' / ' + state.enemy.max : '+' + st.gold + ' 金' },
    { k: '当前金币 / 生命', v: state.gold + ' 金 · ' + state.hearts + ' 心' }
  ];
}
function newWordList(){
  return state.newWords.map(w => ({ w: wordText(w), g: glossOf(w) || '' }));
}
function showSettle(st){
  const nxt = ROSTER[state.round - 1];
  const next = nxt ? '下一场：' + nxt.name + '（' + nxt.hp + ' 血 · 护甲 ' + nxt.armor + '）' : '';
  openModal({
    title: st.fail ? '第 ' + st.round + ' 回合没打穿' : '第 ' + st.round + ' 回合通过',
    sub: (st.fail ? '扣 1 颗心，还剩 ' + state.hearts + ' 颗。' : '对手被拼碎了。') + (next ? ' ' + next : ''),
    rows: modalRows(st),
    newWords: newWordList(),
    actions: [{ id: 'continue', label: '继续', primary: true }]
  });
}
function winRound(){
  state.phase = 'settle';
  pushLog('打穿 ' + state.enemy.name + '。');
  if (state.enemy.boss){ state.over = true; state.won = true; return runWin(); }
  const gold = 3;
  state.gold += gold;
  const st = { dmg: state.battleDmg, hits: state.hits, gold, round: state.round };
  const relicRound = state.round === 3 || state.round === 6;
  state.round += 1;
  if (relicRound) return showRelicPick(st);
  render();
  showSettle(st);
}
function loseRound(){
  state.hearts -= 1;
  state.phase = 'settle';
  const st = { dmg: state.battleDmg, hits: state.hits, gold: 0, round: state.round, fail: true };
  pushLog('第 ' + state.round + ' 回合失败，剩余 ' + state.hearts + ' 心。');
  if (state.hearts <= 0 || state.enemy.boss){
    state.over = true; state.phase = 'over'; render(); return runOver();
  }
  state.round += 1;
  render();
  showSettle(st);
}
function showRelicPick(st){
  const pool = RELICS.filter(r => !owned(r.id));
  shuffle(pool);
  const picks = pool.slice(0, 3).map(r => ({ id: r.id, kind: 'relic', name: r.name, desc: r.desc }));
  openModal({
    title: '第 ' + st.round + ' 回合通过 · 遗物三选一',
    rows: modalRows(st),
    newWords: newWordList(),
    lead: '选一件遗物，永久生效：',
    picks,
    actions: []
  });
}
function showHexPick(){
  const pool = HEXES.filter(h => !owned(h.id));
  if (!pool.length) return;
  /* 银 / 金 / 彩 加权 */
  const weight = { 1: 6, 2: 3, 3: 1 };
  const picks = [];
  const bag = pool.slice();
  while (picks.length < 3 && bag.length){
    let total = bag.reduce((a, h) => a + weight[h.tier], 0);
    let r = Math.random() * total, idx = 0;
    for (let i = 0; i < bag.length; i++){ r -= weight[bag[i].tier]; if (r <= 0){ idx = i; break; } }
    picks.push(bag.splice(idx, 1)[0]);
  }
  openModal({
    title: '海克斯 · 三选一',
    lead: '第 ' + state.round + ' 回合 · 海克斯强化，选一个本局永久生效：',
    picks: picks.map(h => ({ id: h.id, kind: 'hex', name: h.name, desc: h.desc, tier: h.tier, tierLabel: HEX_TIER[h.tier] })),
    actions: []
  });
}
function choosePick(kind, id){
  if (kind === 'relic'){
    const r = RELICS.find(x => x.id === id);
    if (!r) return;
    state.relics.push(r.id);
    pushLog('获得遗物 <b>' + r.name + '</b>：' + r.desc);
    if (r.id === 'keepStar'){
      const ch = Object.keys(COUNTS)[rnd(26)];
      state.hand.push({ id: uid++, ch, star: 3 });
    }
    state.modal = emptyModal();
    beginRound();
  } else if (kind === 'hex'){
    const h = HEXES.find(x => x.id === id);
    if (!h) return;
    state.hexes.push(h.id);
    pushLog('海克斯 <b>' + h.name + '</b>（' + HEX_TIER[h.tier] + '）：' + h.desc);
    state.modal = emptyModal();
    state.freeRolls = owned('freeRoll') ? 1 : 0;
    state.freeSwaps = owned('wildcard') ? 2 : 0;
    mergeTray();
    render();
  }
}
function modalAction(id){
  closeModal();
  if (id === 'continue') beginRound();
  else if (id === 'restart') startRun();
}
function runWin(){
  state.phase = 'over';
  render();
  openModal({
    title: '词灵王碎了',
    sub: '八回合通关：' + (state.totalDmg || 0) + ' 点总伤害，' + CODEX.size + ' 个词入库。',
    rows: [
      { k: '剩余生命', v: '♥'.repeat(Math.max(0, state.hearts)) },
      { k: '获得遗物', v: state.relics.length + ' 件' },
      { k: '剩余金币', v: String(state.gold) }
    ],
    newWords: newWordList(),
    actions: [{ id: 'restart', label: '再来一局', primary: true }]
  });
}
function runOver(){
  state.phase = 'over';
  render();
  openModal({
    title: '牌局结束',
    sub: '你走到第 ' + state.round + ' 回合，' + CODEX.size + ' 个词入库。',
    rows: [
      { k: '总伤害', v: String(state.totalDmg || 0) },
      { k: '获得遗物', v: state.relics.length + ' 件' }
    ],
    newWords: newWordList(),
    actions: [{ id: 'restart', label: '再开一局', primary: true }]
  });
}

/* ========================= 视图模型 ========================= */
/* 把带 <b> 的文案拆成片段，供 TTML 用 <text> 渲染 */
function parseRich(s){
  const out = [];
  if (!s) return out;
  const re = /<\/?b>/g;
  let last = 0, bold = false, m;
  while ((m = re.exec(s))){
    if (m.index > last) out.push({ i: out.length, v: s.slice(last, m.index), b: bold });
    bold = m[0] === '<b>';
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ i: out.length, v: s.slice(last), b: bold });
  return out;
}
function msgBlock(text, warn){
  return { show: !!text, warn: !!warn, segs: parseRich(text) };
}

function buildVM(){
  const battle = state.phase === 'battle';
  const prep = state.phase === 'prep';
  const e = state.enemy;
  const w = currentWord();
  const valid = w.length >= 3 && DICT.has(w);
  const selTiles = state.selected.map(id => state.hand.find(t => t.id === id)).filter(Boolean);
  const preview = valid ? damageOf(w, selTiles) : 0;
  const gate = (valid && e) ? TRAITS[e.trait].gate(w) : null;

  /* 拼写台 */
  const slots = state.selected.map((id, i) => ({ i, ch: wordText(w[i] || '') }));

  /* 词义提示条 */
  let gloss = { on: false, tag: '', word: '', text: '', dmg: '', gate: '' };
  if (valid && e){
    gloss = {
      on: true, tag: '', word: wordText(w),
      text: glossOf(w) || '暂无释义',
      dmg: preview + ' 伤害',
      gate: gate || ''
    };
  } else if (state.last){
    gloss = {
      on: true, tag: '刚打出', word: wordText(state.last.word),
      text: glossOf(state.last.word) || '暂无释义',
      dmg: state.last.dmg + ' 伤害', gate: ''
    };
  }

  /* 字母区 */
  const hintIds = state.hintIds || [];
  const hand = state.hand.map(t => {
    const ord = state.selected.indexOf(t.id);
    const sel = ord >= 0;
    return {
      id: t.id,
      ch: wordText(t.ch),
      val: tileValue(t),
      sel,
      ord: ord + 1,
      star: t.star > 1 ? (t.star >= 9 ? '★★★' : '★') : '',
      cls: 'ltile' + (sel ? ' sel' : '') + (t.star > 1 ? ' gold' : '') +
        (sel && state.shake ? ' shake' : '') + (hintIds.indexOf(t.id) >= 0 ? ' hint' : '')
    };
  });

  /* 商店 */
  const shop = state.shop.map((s, i) => ({
    i,
    ch: wordText(s.ch),
    pt: (VAL[s.ch] || 1) + ' 分',
    price: s.sold ? '已售' : s.cost + ' 金',
    sold: s.sold,
    cls: 'scard' + (s.sold ? ' sold' : '') + (state.gold < s.cost ? ' poor' : '') + (i % 3 === 2 ? ' mr0' : '')
  }));

  /* 赛程 */
  const schedule = [0, 1, 2].map((k) => {
    const r = state.round + k;
    if (r > MAX_ROUND) return { i: k, title: '—', meta: '已无后续对手', trait: '' };
    const x = ROSTER[r - 1];
    return {
      i: k,
      title: (r === MAX_ROUND ? 'Boss · ' : '') + x.name,
      meta: x.hp + ' 血 · 护甲 ' + x.armor,
      trait: TRAITS[x.trait].label
    };
  });

  /* 战报 */
  const battleLog = state.battleLog.map((p, k) => ({
    i: k,
    word: wordText(p.word),
    dmg: '-' + p.dmg,
    note: (glossOf(p.word) || '') + (p.armor ? ' · 护甲挡 ' + p.armor : (p.pierce ? ' · 破甲' : '')) + (p.fresh ? ' · 新词 +1金' : '')
  }));

  /* 羁绊 */
  const syn = SYN_KEYS.map(k => {
    const v = synCount(k), lv = synLv(k), th = SYN[k].th, mx = th[th.length - 1];
    const pips = [];
    for (let i = 0; i < mx; i++) pips.push({ i, cls: i < v ? (lv > 0 ? 'act' : 'on') : '' });
    return {
      label: SYN[k].label,
      pips,
      lvText: v + (lv ? ' · ' + SYN[k].fx[lv - 1] : ''),
      on: lv > 0
    };
  });

  /* 文案区 */
  const msgText = state.msg || (battle && state.combo >= 2 ? '连击 ×' + comboMult().toFixed(1) + '，别断。' : '');
  const battleMsg = msgBlock(msgText, state.msg ? state.msgType === 'warn' : false);
  const sideMsg = battle
    ? battleMsg
    : (state.shopMsg ? msgBlock(state.shopMsg, state.shopWarn) : msgBlock('', false));

  return {
    hud: {
      gold: state.gold,
      round: Math.min(state.round, MAX_ROUND) + ' / ' + MAX_ROUND,
      hearts: '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, MAX_HEARTS - state.hearts)),
      syn: SYN_KEYS.filter(k => synLv(k) > 0).length,
      codex: CODEX.size
    },
    city: state.city ? { name: state.city.name, desc: state.city.desc } : { name: '—', desc: '' },
    phase: state.phase,
    phaseTag: { prep: '备战', battle: '战斗', settle: '结算', over: '结束' }[state.phase] || '',
    isPrep: prep,
    isBattle: battle,
    enemy: e ? {
      boss: !!e.boss,
      sigil: e.sigil,
      name: e.name + (e.boss ? ' · Boss' : ''),
      tag: TRAITS[e.trait].label + ' · ' + TRAITS[e.trait].desc,
      armor: '护甲 ' + e.armor,
      hpPct: Math.round(Math.max(0, Math.min(100, e.hp / e.max * 100)) * 100) / 100,
      hpText: Math.max(0, e.hp) + ' / ' + e.max,
      rule: battle
        ? hitsPerRound() + ' 次攻击内把血量清空'
        : '第 ' + Math.min(state.round, MAX_ROUND) + ' 回合对手 · 开战前先看清特性',
      hits: battle
        ? '●'.repeat(Math.max(0, hitsPerRound() - state.hits)) + '○'.repeat(Math.min(hitsPerRound(), state.hits))
        : ''
    } : null,
    shop,
    shopNote: parseRich('字母区 <b>' + state.hand.length + ' / ' + cap() + '</b> · 商店 ' + shopSlots() +
      ' 格 · 3 张同字母自动合成金星（面值 ×3）'),
    rerollLabel: state.freeRolls > 0 ? '免费刷新 · ' + state.freeRolls : '刷新 2g',
    lockLabel: state.locked ? '已锁定' : '锁定',
    schedule,
    slots,
    slotEmpty: state.selected.length === 0,
    word: wordText(w),
    wordValid: valid,
    hasWord: !!w,
    preview,
    gloss,
    hand,
    handHint: state.hand.length + ' / ' + cap() + ' 张' +
      (prep ? ' · 同字母 3 张自动合成金星' : ' · 字母不消耗，但同一个词每回合只能打一次'),
    battleLog,
    battleLogEmpty: state.battleLog.length === 0,
    battleLogEmptyText: battle ? '拼出单词点「攻击」，伤害会记在这里。' : '还没开战。',
    side: {
      dmg: state.battleDmg,
      hits: battle ? (hitsPerRound() - state.hits) + ' / ' + hitsPerRound() : '—',
      combo: '×' + comboMult().toFixed(1),
      last: state.last ? wordText(state.last.word) + ' ' + state.last.dmg : '—',
      codex: CODEX.size + ' / ' + ALL_WORDS.length
    },
    msg: battleMsg,
    msg2: sideMsg,
    syn,
    relicList: state.relics.map(id => {
      const r = RELICS.find(x => x.id === id);
      return { name: r.name, desc: r.desc };
    }).filter(Boolean),
    hexList: state.hexes.map(id => {
      const h = HEXES.find(x => x.id === id);
      return h ? { name: h.name, desc: h.desc, tier: h.tier, tierLabel: HEX_TIER[h.tier] } : null;
    }).filter(Boolean),
    relicNote: (state.relics.length + state.hexes.length) + ' 件',
    tier: settings.tier,
    caseMode: settings.case,
    poolInfo: ALL_WORDS.length + ' 词',
    log: state.log.map((t, k) => ({ i: k, segs: parseRich(t) })),
    btn: {
      play: state.over || !battle || state.selected.length < 3,
      clear: state.over || !battle || state.selected.length === 0,
      swap: state.over || !battle || state.selected.length !== 1,
      hint: state.over || !battle,
      start: state.over || !prep,
      reroll: state.over || !prep,
      lock: state.over || !prep
    },
    modal: state.modal
  };
}

/* ---------- 通知页面 ---------- */
let onChange = function(){};
function setOnChange(fn){ onChange = fn || function(){}; }
function notify(){ onChange(buildVM()); }
function render(){
  state.hintIds = [];
  notify();
}

/* ---------- 设置 ---------- */
function setTier(v){
  if (!TIERS[v]) return;
  settings.tier = v;
  saveSettings();
  startRun();
}
function setCase(v){
  if (v !== 'upper' && v !== 'lower') return;
  settings.case = v;
  saveSettings();
  render();
}
function toggleLock(){
  if (state.phase !== 'prep' || state.over) return;
  state.locked = !state.locked;
  note(state.locked ? '商店已锁定，下次刷新不变。' : '已解除锁定。');
}

module.exports = {
  TIERS, MAX_ROUND, MAX_HEARTS, START_GOLD,
  ALL_WORDS, DICT, settings,
  setOnChange, render, getVM: buildVM,
  startRun, beginRound, startBattle, attack, clearSel, unselectAt,
  toggleSelect, swapOne, hint, reroll, buyTile, toggleLock,
  setTier, setCase,
  openRules, closeModal, modalAction, choosePick,
  state, CODEX, glossOf, wordText, TRAITS, RELICS, HEXES, CITIES, ROSTER, SYN
};
