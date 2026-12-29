/* 词灵牌局 · 游戏引擎（无 DOM 依赖，供抖音小程序页面调用） */
const { WORDS, GLOSS_RAW, BIG_WORDS } = require('./words.js');

const DICT = new Set(WORDS.trim().split(/\s+/));
const ALL_WORDS = [...DICT]; // 核心词库（带中文释义）：释义/羁绊/词库进度按它算
const BIG_DICT = new Set(BIG_WORDS.trim().split(/\s+/)); // 大词库：真词能不能打按它算，乱拼字母串不算词
const DICT_SIZE = BIG_DICT.size;

const GLOSS = {};
GLOSS_RAW.trim().split('\n').forEach(line => {
  const i = line.indexOf('\t');
  if (i > 0) GLOSS[line.slice(0, i)] = line.slice(i + 1);
});
function glossOf(w){ if(GLOSS[w]) return GLOSS[w]; const b = INFLECT[w]; return b && GLOSS[b] ? GLOSS[b] + '（变形）' : ''; }
/* 词形变化：复数/过去式/进行时/比较级/副词等变形也可打，释义继承原词 */
const INFLECT = {};
(function(){
  const irregular = {go:1, child:1, man:1, woman:1, foot:1, tooth:1, sheep:1, fish:1, mouse:1, person:1, life:1, knife:1, wife:1, wolf:1, leaf:1};
  // 功能词不生成变形，避免 THATER 这类假词
  const stop = {that:1, this:1, these:1, those:1, there:1, here:1, what:1, which:1, who:1, whom:1, whose:1, when:1, where:1, why:1, how:1,
    all:1, any:1, some:1, none:1, each:1, every:1, other:1, another:1, same:1, own:1, more:1, most:1, much:1, many:1, few:1, less:1, least:1,
    than:1, then:1, them:1, they:1, their:1, with:1, from:1, into:1, over:1, under:1, about:1, after:1, before:1, between:1, through:1,
    very:1, just:1, only:1, also:1, even:1, still:1, already:1, always:1, never:1, often:1, once:1, twice:1, both:1, either:1, neither:1};
  const add = (f, b) => { if(f.length >= 3 && f.length <= 10 && !DICT.has(f) && !INFLECT[f]) INFLECT[f] = b; };
  for(const b of ALL_WORDS){
    if(irregular[b] || stop[b]) continue;
    const m = /^([a-z\/]+)\./.exec(GLOSS[b] || '');
    const ps = m ? m[1].split('/') : [];
    const isN = ps.indexOf('n') >= 0;
    const isV = ps.some(p => p.charAt(0) === 'v');
    const isA = ps.indexOf('a') >= 0;
    const yStem = /[^aeiou]y$/.test(b) ? b.slice(0, -1) : null;
    const dbl = /[^aeiou][aeiou][^aeiouwxy]$/.test(b) ? b + b[b.length - 1] : null;
    if(isN || isV){
      add(b + 's', b);
      if(/(s|x|z|ch|sh)$/.test(b)) add(b + 'es', b);
      if(yStem) add(yStem + 'ies', b);
    }
    if(isV){
      if(yStem) add(yStem + 'ied', b);
      add(b + 'ed', b); add(b + 'ing', b); add(b + 'er', b);
      if(/e$/.test(b)){ add(b + 'd', b); add(b.slice(0, -1) + 'ing', b); }
      if(dbl){ add(dbl + 'ed', b); add(dbl + 'ing', b); }
    }
    if(isA){
      add(b + 'er', b); add(b + 'est', b); add(b + 'ly', b);
      if(yStem){ add(yStem + 'ier', b); add(yStem + 'iest', b); add(yStem + 'ily', b); }
      if(/e$/.test(b)){ add(b + 'r', b); add(b + 'st', b); }
      if(dbl){ add(dbl + 'er', b); add(dbl + 'est', b); }
    }
  }
})();
const FORM_WORDS = [...BIG_DICT].concat(Object.keys(INFLECT).filter(w => !BIG_DICT.has(w)));
const CORE_FORM_WORDS = ALL_WORDS.concat(Object.keys(INFLECT));
// 每个词的字母计数预计算，拼词扫描快一些
function wordPairs(w){
  const m = {};
  for(const c of w) m[c] = (m[c] || 0) + 1;
  return Object.keys(m).map(c => [c.charCodeAt(0) - 97, m[c]]);
}
const FORM_PAIRS = FORM_WORDS.map(wordPairs);
const CORE_PAIRS = CORE_FORM_WORDS.map(wordPairs);
// 核心词原形：只有核心词（及其变形）记词库、给新词金币；大词库生僻词能打但不刷金
function baseForm(w){ return DICT.has(w) ? w : (INFLECT[w] || null); }
function isWord(w){ return BIG_DICT.has(w) || !!INFLECT[w]; }
function nearWord(w){
  for(const c of ALL_WORDS){
    if(Math.abs(c.length - w.length) > 1) continue;
    let i = 0, j = 0, diff = 0;
    while(i < w.length && j < c.length){
      if(w[i] === c[j]){ i++; j++; }
      else if(++diff > 1) break;
      else if(w.length > c.length) i++;
      else if(c.length > w.length) j++;
      else { i++; j++; }
    }
    if(diff + (w.length - i) + (c.length - j) <= 1) return c;
  }
  return null;
}


const VAL = {a:1,b:3,c:3,d:2,e:1,f:4,g:2,h:4,i:1,j:8,k:5,l:1,m:3,n:1,o:1,p:3,q:10,r:1,s:1,t:1,u:1,v:4,w:4,x:8,y:4,z:10};
const COUNTS = {a:9,b:2,c:2,d:4,e:12,f:2,g:3,h:2,i:9,j:1,k:1,l:4,m:2,n:6,o:8,p:2,q:1,r:6,s:4,t:6,u:4,v:2,w:2,x:1,y:2,z:1};

/* 单一模式（无难度档）：字母区 14 张、商店 5 格、词灵血量 ×0.95 */
const HAND_CAP = 14;
const SHOP_SLOTS = 5;
const HP_SCALE = 0.95;
const LETTER_MAX = 3; // 每种字母在字母区最多 3 张（不分星级）
const MAX_ROUND = 8;
const START_GOLD = 8;
const MAX_HEARTS = 3;

/* ---------- 本地存储 ---------- */
function storeGet(k){
  try{
    if (typeof tt !== 'undefined' && tt.getStorageSync) return tt.getStorageSync(k);
    if (typeof localStorage !== 'undefined') return localStorage.getItem(k);
  }catch(e){}
  return '';
}
function storeSet(k, v){
  try{
    if (typeof tt !== 'undefined' && tt.setStorageSync){ tt.setStorageSync(k, v); return; }
    if (typeof localStorage !== 'undefined') localStorage.setItem(k, v);
  }catch(e){}
}

/* ---------- 设置 ---------- */
function loadSettings(){
  const s = {case:'upper'};
  try{
    const raw = storeGet('wordTilesSettings');
    const o = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw;
    // 旧存档里的 tier（难度）直接忽略
    if(o && (o.case === 'upper' || o.case === 'lower')) s.case = o.case;
  }catch(e){}
  return s;
}
const settings = loadSettings();
function saveSettings(){ storeSet('wordTilesSettings', JSON.stringify(settings)); }
function wordText(w){ return settings.case === 'lower' ? w : w.toUpperCase(); }

/* ---------- 纯函数 ---------- */
function shuffle(a){
  for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); const t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function letterSum(w){
  let s = 0;
  for(const c of w) s += VAL[c] || 0;
  return s;
}
function tileValue(t){
  const base = (VAL[t.ch] || 0) * (t.star || 1);
  return base + ((t.star || 1) > 1 && owned('star') ? 5 : 0);
}
function canForm(tiles, w){
  const cnt = new Uint8Array(26);
  for(const t of tiles) cnt[t.ch.charCodeAt(0) - 97]++;
  for(const c of w){
    const i = c.charCodeAt(0) - 97;
    if(--cnt[i] < 0) return false;
  }
  return true;
}
let _fSig = null, _fList = [], _cSig = null, _cList = [];
function tileCounts(tiles){
  const cnt = new Uint8Array(26);
  for(const t of tiles) cnt[t.ch.charCodeAt(0) - 97]++;
  return cnt;
}
function scanWords(words, pairs, tiles){
  const cnt = tileCounts(tiles), out = [];
  for(let i = 0; i < words.length; i++){
    const w = words[i];
    if(w.length > tiles.length) continue;
    let ok = true;
    for(const p of pairs[i]){ if(cnt[p[0]] < p[1]){ ok = false; break; } }
    if(ok) out.push(w);
  }
  return out;
}
function formableWords(tiles){
  const sig = tiles.map(t => t.ch).sort().join('');
  if(tiles === state.hand && sig === _fSig) return _fList;
  const out = scanWords(FORM_WORDS, FORM_PAIRS, tiles);
  if(tiles === state.hand){ _fSig = sig; _fList = out; }
  return out;
}
// 羁绊只按核心词计，避免大词库把计数撑爆
function coreFormableWords(tiles){
  const sig = tiles.map(t => t.ch).sort().join('');
  if(tiles === state.hand && sig === _cSig) return _cList;
  const out = scanWords(CORE_FORM_WORDS, CORE_PAIRS, tiles);
  if(tiles === state.hand){ _cSig = sig; _cList = out; }
  return out;
}
function priceOf(ch){
  const v = VAL[ch] || 1;
  return v <= 1 ? 1 : v <= 3 ? 2 : 3;
}

/* ---------- 词性标签 ---------- */
const TAG_CACHE = {};
function tagsOf(w){
  if(TAG_CACHE[w]) return TAG_CACHE[w];
  const t = [];
  const g = glossOf(w);
  const m = /^([a-z\/]+)\./.exec(g);
  if(m){
    const ps = m[1].split('/');
    if(ps.indexOf('n') >= 0) t.push('n');
    if(ps.some(p => p.charAt(0) === 'v')) t.push('v');
    if(ps.some(p => p === 'a')) t.push('a');
  }
  if(w.length >= 7) t.push('l');
  if(/[jqxz]/.test(w)) t.push('r');
  TAG_CACHE[w] = t;
  return t;
}

const SYN = {
  n:{label:'名词', th:[10,25,50], fx:['伤害 +15%','伤害 +30%','伤害 +50%']},
  v:{label:'动词', th:[2,5,10], fx:['连击步进 +0.10','连击步进 +0.20','连击步进 +0.35']},
  a:{label:'形容词', th:[2,5,10], fx:['每回合首词 +1 金','提示多给 1 个词','商店字母 -1 金']},
  l:{label:'长词 ≥7', th:[1,4], fx:['伤害 +8','伤害 +18']},
  r:{label:'稀有 JQ XZ', th:[2,3], fx:['无视护甲','伤害 ×1.5']}
};
const SYN_KEYS = ['n','v','a','l','r'];

/* ---------- 词灵特性 ---------- */
const TRAITS = {
  open:{label:'无特性', desc:'来者不拒，什么词都吃。', gate:()=>null},
  long6:{label:'只吃长词', desc:'只有 6 字母以上的词能造成伤害。',
    gate:w => w.length >= 6 ? null : '它只吃 6 字母以上的长词，这个词太短。'},
  noe:{label:'免疫 E', desc:'含字母 E 的词完全无效。',
    gate:w => w.indexOf('e') < 0 ? null : '含 E 的词对它无效，换个不含 E 的词。'},
  short4:{label:'只吃短词', desc:'只有 3–4 字母的词能造成伤害。',
    gate:w => w.length <= 4 ? null : '它只吃 3–4 字母的短词，长词会滑开。'},
  rareArmor:{label:'稀有护甲', desc:'只有含 J Q X Z 的词才能穿透护甲。',
    gate:()=>null},
  regen:{label:'再生', desc:'每次被击中后回复 4 点血。', gate:()=>null}
};

/* ---------- 8 只词灵 ---------- */
const ROSTER = [
  {name:'词灵·蚁',  sigil:'蚁', hp:45,  armor:0, trait:'open'},
  {name:'词灵·石像', sigil:'石', hp:80,  armor:2, trait:'long6'},
  {name:'词灵·雾',  sigil:'雾', hp:120, armor:2, trait:'noe'},
  {name:'词灵·双头', sigil:'双', hp:165, armor:3, trait:'short4'},
  {name:'词灵·铁壁', sigil:'壁', hp:215, armor:7, trait:'rareArmor'},
  {name:'词灵·苔',  sigil:'苔', hp:275, armor:4, trait:'regen'},
  {name:'词灵·幽影', sigil:'影', hp:340, armor:5, trait:'long6'},
  {name:'词灵王',   sigil:'王', hp:420, armor:8, trait:'rareArmor', boss:true}
];

/* ---------- 遗物 ---------- */
const RELICS = [
  {id:'wildE',        name:'万能 E',   desc:'每回合开始送 1 张 E'},
  {id:'firstDouble',  name:'首击双倍', desc:'每回合第一个词伤害 ×2'},
  {id:'halfShop',     name:'批发商',   desc:'商店所有字母 -1 金'},
  {id:'moreHand',     name:'扩充字母区', desc:'字母区上限 +2'},
  {id:'interest',     name:'银行家',   desc:'利息上限 +2'},
  {id:'freeRoll',     name:'免费刷新', desc:'每回合 1 次免费刷新'},
  {id:'keepStar',     name:'星辉',     desc:'开局送 1 颗随机金星'},
  {id:'comboKeep',    name:'惯性',     desc:'扇空时连击只掉 1 层，不清零'},
  {id:'pierce',       name:'破甲锥',   desc:'所有攻击无视 3 点护甲'},
  {id:'fourth',       name:'追加一击', desc:'每回合攻击次数 +1'},
  {id:'golden',       name:'点金手',   desc:'每回合额外 +3 金'},
  {id:'wildcard',     name:'词根库',   desc:'每回合 2 次免费换字母'}
];

/* ---------- 城邦：每局开局随机 ---------- */
const CITIES = [
  {id:'market', name:'词灵市集', desc:'开局 +5 金，每回合收入 +1 金', fx:{gold:5, income:1}},
  {id:'forge',  name:'字母熔炉', desc:'商店所有字母 -1 金，但词灵血量 +10%', fx:{shopMinus:1, hpMul:0.10}},
  {id:'storm',  name:'风暴竞技场', desc:'每回合攻击次数 +1，但词灵血量 +25%', fx:{hits:1, hpMul:0.25}},
  {id:'scholar',name:'学者回廊', desc:'学会一个新词 +4 金，但词灵血量 +10%', fx:{codexGold:4, hpMul:0.10}},
  {id:'long',   name:'长词荒野', desc:'6 字母以上的词伤害 +30%', fx:{longMul:0.30}},
  {id:'nest',   name:'词灵巢穴', desc:'每回合开始随机送 1 张字母', fx:{freeTile:1}},
  {id:'calm',   name:'静默之湖', desc:'连击上限提到 3.0，连击步进 +0.05', fx:{comboCap:0.8, comboStep:0.05}}
];

/* ---------- 海克斯：第 1、4、7 回合三选一 ---------- */
const HEXES = [
  {id:'golden',      tier:1, name:'点金手',   desc:'每回合额外 +3 金'},
  {id:'firstDouble', tier:1, name:'先手',     desc:'每回合第一个词伤害 ×2'},
  {id:'wildE',       tier:1, name:'万能 E',   desc:'每回合开始送 1 张 E'},
  {id:'flat',        tier:2, name:'锋刃',     desc:'每次攻击额外 +6 真实伤害'},
  {id:'star',        tier:2, name:'星辉',     desc:'金星字母面值额外 +5'},
  {id:'moreHand',    tier:2, name:'备席',     desc:'字母区上限 +2'},
  {id:'pct',         tier:3, name:'词力共鸣', desc:'所有词伤害 +25%'},
  {id:'pierce',      tier:3, name:'破甲',     desc:'所有攻击无视 3 点护甲'},
  {id:'fourth',      tier:3, name:'狂风',     desc:'每回合攻击次数 +1'}
];
const HEX_TIER = {1:'银', 2:'金', 3:'彩'};

let uid = 0;
function rnd(n){ return Math.floor(Math.random() * n); }

/* ---------- 词库 ---------- */
const CODEX = (() => {
  const s = new Set();
  try{
    const raw = storeGet('wordSpiritCodex');
    const arr = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw;
    if(Array.isArray(arr)) arr.forEach(w => { const b = baseForm(w); if(b) s.add(b); });
  }catch(e){}
  return s;
})();
function saveCodex(){ storeSet('wordSpiritCodex', JSON.stringify([...CODEX])); }

/* ========================= 状态 ========================= */
const state = {
  phase:'prep', round:1, gold:START_GOLD, hearts:MAX_HEARTS,
  hand:[], shop:[], locked:false, freeRolls:0, freeSwaps:0,
  enemy:null, hits:0, combo:0, battleDmg:0, battleLog:[],
  selected:[], relics:[], hexes:[], city:null, last:null, over:false, won:false,
  msg:'', msgType:'', shopMsg:'', shopWarn:false, newWords:[], hintIdx:0, hintUsed:0, hintIds:[],
  modal:null, log:[], totalDmg:0, syn:null
};

let changeCb = null;
function onChange(cb){ changeCb = cb; }
function emit(){ if(changeCb) changeCb(); }

function cityFx(){ return state.city ? state.city.fx : {}; }
function owned(id){ return state.relics.indexOf(id) >= 0 || state.hexes.indexOf(id) >= 0; }
function hasRelic(id){ return state.relics.indexOf(id) >= 0; }
function cap(){ return HAND_CAP + (owned('moreHand') ? 2 : 0); }
function hitsPerRound(){ return 4 + (owned('fourth') ? 1 : 0) + (cityFx().hits || 0); }
function shopSlots(){ return SHOP_SLOTS; }
function interestCap(){ return 2 + (hasRelic('interest') ? 2 : 0); }
function shopPrice(ch){
  let p = priceOf(ch) - (hasRelic('halfShop') ? 1 : 0) - (cityFx().shopMinus || 0);
  if(synLv('a') >= 3) p -= 1;
  return Math.max(1, p);
}

/* ---------- 羁绊统计 ---------- */
function synTable(tiles){
  // 名词/动词/形容词/长词：按字母区能拼出的该类核心词数量计（大词库不计）；
  // 稀有：按字母区里 J Q X Z 字母的张数计。
  const ts = tiles || state.hand;
  const out = {n:0, v:0, a:0, l:0, r:0};
  for(const w of coreFormableWords(ts)){
    for(const tag of tagsOf(w)){
      if(tag !== 'r' && out[tag] != null) out[tag]++;
    }
  }
  out.r = ts.filter(t => 'jqxz'.indexOf(t.ch) >= 0).length;
  return out;
}
function refreshSyn(){ state.syn = synTable(state.hand); return state.syn; }
function synCount(k){ return (state.syn || refreshSyn())[k] || 0; }
function synLv(k){
  const n = synCount(k), th = SYN[k].th;
  let lv = 0;
  th.forEach((t, i) => { if(n >= t) lv = i + 1; });
  return lv;
}

/* ---------- 词灵 ---------- */
function makeEnemy(round){
  const b = ROSTER[round - 1];
  const scale = HP_SCALE * (1 + (cityFx().hpMul || 0));
  const hp = Math.round(b.hp * scale);
  return {name:b.name, sigil:b.sigil, max:hp, hp:hp, armor:b.armor, trait:b.trait, boss:!!b.boss};
}
function letterCount(ch, tiles){
  return (tiles || state.hand).filter(t => t.ch === ch).length;
}
function letterCapped(ch, tiles){ return letterCount(ch, tiles) >= LETTER_MAX; }
function sortHand(){
  state.hand.sort((a, b) => a.ch < b.ch ? -1 : a.ch > b.ch ? 1 : ((b.star || 1) - (a.star || 1)));
}
// 随机字母避开已满 3 张的字母；excludeId 为换牌时被换掉的那张（不计入上限）
function randomTile(excludeId){
  const pool = excludeId == null ? state.hand : state.hand.filter(t => t.id !== excludeId);
  const keys = Object.keys(COUNTS).filter(ch => !letterCapped(ch, pool));
  const total = keys.reduce((a, k) => a + COUNTS[k], 0);
  let r = rnd(total);
  for(const ch of keys){
    r -= COUNTS[ch];
    if(r < 0) return {id: uid++, ch, star:1};
  }
  return {id: uid++, ch: keys[0] || 'e', star:1};
}
function pushLog(t){
  state.log.unshift('R' + state.round + ' · ' + t);
  if(state.log.length > 50) state.log.pop();
}
function note(text, warn){
  if(state.phase === 'battle'){ state.msg = text; state.msgType = warn ? 'warn' : ''; }
  else { state.shopMsg = text; state.shopWarn = !!warn; }
  emit();
}

/* ---------- 三合升星 ---------- */
function mergeTray(){
  const stars = [];
  for(let guard = 0; guard < 20; guard++){
    const groups = {};
    state.hand.forEach(t => {
      const k = t.ch + '|' + (t.star || 1);
      (groups[k] = groups[k] || []).push(t);
    });
    let hit = null;
    for(const k in groups){
      if(groups[k].length >= 3 && groups[k][0].star < 9){ hit = groups[k]; break; }
    }
    if(!hit) break;
    const ch = hit[0].ch, st = hit[0].star;
    const ids = hit.slice(0, 3).map(t => t.id);
    state.hand = state.hand.filter(t => ids.indexOf(t.id) < 0);
    state.hand.push({id: uid++, ch, star: st * 3, fresh: true});
    stars.push({ch, star: st * 3});
  }
  sortHand();
  if(stars.length){
    stars.forEach(s => pushLog('合出 ' + wordText(s.ch) + ' 金星（面值 ' + s.star + ' 倍）'));
  }
  refreshSyn();
  return stars;
}

/* ---------- 商店 ---------- */
function rollShop(force){
  const keep = state.locked && !force;
  const next = [];
  for(let i = 0; i < shopSlots(); i++){
    const old = keep ? state.shop[i] : null;
    if(old && !old.sold && !letterCapped(old.ch)){ next.push({ch: old.ch, cost: old.cost, sold: false}); continue; }
    const t = randomTile();
    next.push({ch: t.ch, cost: shopPrice(t.ch), sold: false});
  }
  state.shop = next;
}
function reroll(){
  if(state.phase !== 'prep') return;
  if(state.freeRolls > 0){ state.freeRolls--; rollShop(true); note('免费刷新一次。'); return; }
  if(state.gold < 2){ note('刷新要 2 金。', true); return; }
  state.gold -= 2;
  rollShop(true);
  note('刷新完成。');
}
function buyTile(i){
  if(state.phase !== 'prep' || state.over) return;
  const s = state.shop[i];
  if(!s || s.sold) return;
  if(state.hand.length >= cap()){ note('字母区已满（' + cap() + ' 张）。点选 1 张不想要的字母，点「换一张」换掉它，或等三合升星腾位置。', true); return; }
  if(letterCapped(s.ch)){ note('「' + wordText(s.ch) + '」已经有 ' + LETTER_MAX + ' 张了，每种字母最多 ' + LETTER_MAX + ' 张。卖掉或换掉一张再买。', true); return; }
  if(state.gold < s.cost){ note('金币不够，「' + wordText(s.ch) + '」要 ' + s.cost + ' 金。', true); return; }
  state.gold -= s.cost;
  s.sold = true;
  state.hand.push({id: uid++, ch: s.ch, star: 1});
  refreshSyn();
  const stars = mergeTray();
  if(stars.length) note('买下 ' + wordText(s.ch) + '，并合成了 ' + stars.length + ' 颗金星。');
  else note('买下 ' + wordText(s.ch) + '（-' + s.cost + ' 金）。');
}
function toggleLock(){
  if(state.phase !== 'prep') return;
  state.locked = !state.locked;
  note(state.locked ? '商店已锁定，下次刷新不变。' : '已解除锁定。');
}

/* ---------- 伤害 ---------- */
let _tvKey = null, _tvMap = null;
function tileValueSums(tiles){
  const ts = tiles || state.hand;
  const key = ts.map(t => t.id + ':' + t.ch + (t.star || 1)).join('|') + (owned('star') ? '|S' : '');
  if(key === _tvKey) return _tvMap;
  const m = {};
  for(const t of ts) (m[t.ch] = m[t.ch] || []).push(tileValue(t));
  for(const ch in m){
    m[ch].sort((a, b) => b - a);
    for(let i = 1; i < m[ch].length; i++) m[ch][i] += m[ch][i - 1]; // 前缀和：用 k 张该字母的面值和
  }
  _tvKey = key; _tvMap = m;
  return m;
}
function usedTileSum(word, tiles){
  const m = tileValueSums(tiles), need = {};
  for(const c of word) need[c] = (need[c] || 0) + 1;
  let sum = 0;
  for(const c in need){
    const arr = m[c];
    if(!arr || arr.length < need[c]) return null;
    sum += arr[need[c] - 1];
  }
  return sum;
}
function comboStep(){ return 0.10 + (cityFx().comboStep || 0) + [0, 0.10, 0.20, 0.35][synLv('v')]; }
function comboMult(){ return Math.min(2.2 + (cityFx().comboCap || 0), 1 + comboStep() * state.combo); }
function damageParts(w, tiles){
  if(!w || !isWord(w)) return null;
  const u = usedTileSum(w, tiles);
  const sum = u == null ? letterSum(w) : u;
  const lenBonus = Math.max(0, Math.min(w.length, 9) - 3) * 3; // 长度加成封顶 9 字母
  const flat = synLv('l') >= 2 ? 18 : synLv('l') >= 1 ? 8 : 0;
  const base = sum + lenBonus + flat;
  const mults = [];
  const addMult = (label, v) => { if(v > 1) mults.push({label, v}); };
  addMult('连击', comboMult());
  addMult('名词羁绊', 1 + [0, 0.15, 0.30, 0.50][synLv('n')]);
  if(synLv('r') >= 2) addMult('稀有羁绊', 1.5);
  if(owned('firstDouble') && state.hits === 0) addMult('首击双倍', 2);
  if(cityFx().longMul && w.length >= 6) addMult('长词城邦', 1 + cityFx().longMul);
  if(owned('pct')) addMult('词力共鸣', 1.25);
  const mult = mults.reduce((a, m) => a * m.v, 1);
  return {sum, lenBonus, flat, base, mults, total: Math.max(1, Math.round(base * mult))};
}
function damageOf(w, tiles){
  const p = damageParts(w, tiles);
  return p ? p.total : 0;
}
function damageText(w, tiles){
  const p = damageParts(w, tiles);
  if(!p) return '';
  let s = '面值 ' + p.sum;
  if(p.lenBonus) s += ' + 长度 ' + p.lenBonus;
  if(p.flat) s += ' + 长词羁绊 ' + p.flat;
  s += ' = ' + p.base;
  for(const m of p.mults) s += ' ×' + m.label + ' ' + m.v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return s + ' → ' + p.total;
}

/* ========================= 结算弹窗数据 ========================= */
function newWordVm(){
  return state.newWords.map(w => ({word: wordText(w), gloss: glossOf(w)}));
}
function settleRows(st){
  return [
    {label:'本回合伤害', value:String(st.dmg)},
    {label:'出手次数', value:st.hits + ' / ' + hitsPerRound()},
    st.fail
      ? {label:'词灵剩余血量', value: Math.max(0, state.enemy.hp) + ' / ' + state.enemy.max}
      : {label:'通关奖励', value:'+' + st.gold + ' 金'},
    {label:'当前金币 / 生命', value: state.gold + ' 金 · ' + state.hearts + ' 心'}
  ];
}
function makeSettleModal(st){
  const nxt = ROSTER[state.round - 1];
  const next = nxt ? '下一场：' + nxt.name + '（' + makeEnemy(state.round).hp + ' 血 · 护甲 ' + nxt.armor + '）' : '';
  return {
    title: st.fail ? '第 ' + st.round + ' 回合没打穿' : '第 ' + st.round + ' 回合通过',
    sub: (st.fail ? '扣 1 颗心，还剩 ' + state.hearts + ' 颗。' : '对手被拼碎了。') + (next ? ' ' + next : ''),
    settle: settleRows(st),
    newWords: newWordVm(),
    lead: '',
    picks: [],
    actions: [{id:'beginRound', label:'继续', primary:true}]
  };
}
function makeRelicModal(st){
  const pool = RELICS.filter(r => !owned(r.id));
  shuffle(pool);
  const picks = pool.slice(0, 3).map(r => ({kind:'relic', id:r.id, name:r.name, desc:r.desc, tag:'', tier:0}));
  return {
    title: '第 ' + st.round + ' 回合通过 · 遗物三选一',
    sub: '',
    settle: settleRows(st),
    newWords: newWordVm(),
    lead: '选一件遗物，永久生效：',
    picks,
    actions: []
  };
}
function makeHexModal(){
  const pool = HEXES.filter(h => !owned(h.id));
  if(!pool.length) return null;
  const weight = {1:6, 2:3, 3:1};
  const picks = [];
  const bag = pool.slice();
  while(picks.length < 3 && bag.length){
    let total = bag.reduce((a, h) => a + weight[h.tier], 0);
    let r = Math.random() * total, idx = 0;
    for(let i = 0; i < bag.length; i++){ r -= weight[bag[i].tier]; if(r <= 0){ idx = i; break; } }
    picks.push(bag.splice(idx, 1)[0]);
  }
  return {
    title: '海克斯 · 三选一',
    sub: '',
    settle: [],
    newWords: [],
    lead: '第 ' + state.round + ' 回合 · 海克斯强化，选一个本局永久生效：',
    picks: picks.map(h => ({kind:'hex', id:h.id, name:h.name, desc:h.desc, tag:HEX_TIER[h.tier], tier:h.tier})),
    actions: []
  };
}

/* ========================= 回合流程 ========================= */
function startRun(){
  uid = 0;
  state.phase = 'prep'; state.round = 1; state.gold = START_GOLD; state.hearts = MAX_HEARTS;
  state.hand = []; state.relics = []; state.hexes = []; state.selected = []; state.locked = false;
  state.over = false; state.won = false; state.battleLog = []; state.log = [];
  state.msg = ''; state.msgType = ''; state.shopMsg = ''; state.shopWarn = false;
  state.hintIdx = 0; state.hintIds = []; state.last = null; state.newWords = []; state.combo = 0; state.hits = 0;
  state.totalDmg = 0; state.hintUsed = 0; state.modal = null;
  state.city = CITIES[rnd(CITIES.length)];
  state.gold += cityFx().gold || 0;
  const start = HAND_CAP - 4;
  for(let i = 0; i < start; i++) state.hand.push(randomTile());
  mergeTray();
  state.enemy = makeEnemy(1);
  state.freeRolls = owned('freeRoll') ? 1 : 0;
  state.freeSwaps = owned('wildcard') ? 2 : 0;
  rollShop(true);
  pushLog('牌局开始：城邦「' + state.city.name + '」，' + state.gold + ' 金、' + state.hand.length + ' 张字母。');
  const m = makeHexModal();
  if(m) state.modal = m;
  emit();
}
function beginRound(){
  state.phase = 'prep';
  state.selected = []; state.combo = 0; state.hits = 0; state.battleDmg = 0;
  state.battleLog = []; state.hintIdx = 0; state.hintIds = []; state.msg = ''; state.msgType = '';
  state.shopMsg = ''; state.shopWarn = false; state.newWords = [];
  state.enemy = makeEnemy(state.round);
  state.freeRolls = owned('freeRoll') ? 1 : 0;
  state.freeSwaps = owned('wildcard') ? 2 : 0;
  state.hintUsed = 0;

  const inc = 4 + (cityFx().income || 0) + Math.min(interestCap(), Math.floor(state.gold / 10)) + (owned('golden') ? 3 : 0);
  state.gold += inc;

  if(owned('wildE')) grantTile({id: uid++, ch:'e', star:1});
  for(let i = 0; i < (cityFx().freeTile || 0); i++) grantTile(randomTile());
  while(state.hand.length < 3) state.hand.push(randomTile());
  mergeTray();
  rollShop(false);
  pushLog('第 ' + state.round + ' 回合备战：收入 +' + inc + ' 金。');
  if(state.round === 4 || state.round === 7){
    const m = makeHexModal();
    if(m) state.modal = m;
  }
  emit();
}
function startBattle(){
  if(state.phase !== 'prep' || state.over) return;
  if(state.hand.length < 3){ note('字母太少，先买几张。', true); return; }
  if(!formableWords(state.hand).length){ note('这手字母拼不出词，先买几张或换个字母。', true); return; }
  state.phase = 'battle';
  state.hits = 0; state.combo = 0; state.battleDmg = 0;
  state.battleLog = []; state.selected = []; state.msg = ''; state.msgType = ''; state.hintIds = [];
  refreshSyn();
  pushLog('开战：' + state.enemy.name + '（' + TRAITS[state.enemy.trait].desc + '）。');
  emit();
}

/* ---------- 战斗操作 ---------- */
function currentWord(){
  return state.selected
    .map(id => state.hand.find(t => t.id === id))
    .filter(Boolean).map(t => t.ch).join('');
}
function toggleSelect(id){
  if(state.over || (state.phase !== 'battle' && state.phase !== 'prep')) return;
  const i = state.selected.indexOf(id);
  if(state.phase === 'prep'){
    // 备战阶段单选：选中的字母用于「换一张」
    state.selected = i >= 0 ? [] : [id];
  } else if(i >= 0) state.selected.splice(i, 1); else state.selected.push(id);
  state.msg = ''; state.hintIdx = 0; state.hintIds = [];
  emit();
}
function deselectOrd(ord){
  if(state.over || state.phase !== 'battle') return;
  if(ord >= 0 && ord < state.selected.length){
    state.selected.splice(ord, 1);
    state.msg = ''; state.hintIds = [];
    emit();
  }
}
function clearSel(){
  if(state.over || state.phase !== 'battle') return;
  state.selected = []; state.msg = ''; state.hintIds = [];
  emit();
}
function breakCombo(){
  state.combo = hasRelic('comboKeep') ? Math.max(0, state.combo - 1) : 0;
}
function attack(){
  if(state.over || state.phase !== 'battle') return;
  const w = currentWord();
  if(w.length < 3){ note('至少拼 3 个字母。', true); return; }
  if(!isWord(w)){ const near = nearWord(w); note('「' + wordText(w) + '」不在词库' + (near ? '，试试「' + wordText(near) + '」？' : '，换个拼法。'), true); breakCombo(); emit(); return; }
  const gate = TRAITS[state.enemy.trait].gate(w);
  if(gate){ note(gate, true); breakCombo(); emit(); return; }

  let fresh = false;
  const base = baseForm(w);
  if(base && !CODEX.has(base)){
    CODEX.add(base); saveCodex();
    const bonus = cityFx().codexGold || 1;
    state.gold += bonus; state.newWords.push(w); fresh = true;
    pushLog('学会新词 ' + wordText(w) + '（+' + bonus + ' 金）');
  }

  const selTiles = state.selected.map(id => state.hand.find(t => t.id === id)).filter(Boolean);
  const dmg = damageOf(w, selTiles);
  const pierce = synLv('r') >= 1 ||
    (state.enemy.trait === 'rareArmor' && /[jqxz]/.test(w));
  const armor = Math.max(0, state.enemy.armor - (owned('pierce') ? 3 : 0));
  const eff = pierce ? 0 : armor;
  const loss = Math.max(1, dmg - eff) + (owned('flat') ? 6 : 0);

  state.hits += 1;
  state.combo += 1;
  state.enemy.hp = Math.max(0, state.enemy.hp - loss);
  state.battleDmg += loss;
  state.totalDmg = (state.totalDmg || 0) + loss;
  state.last = {word:w, dmg:loss};
  state.battleLog.unshift({word:w, dmg:loss, raw:dmg, armor:eff, fresh, pierce});

  state.selected = []; state.hintIdx = 0; state.hintIds = [];

  // 伤害/扣血已结算，再消耗打出的字母并摸等量新牌（击杀也摸，手牌带进下一回合；不影响本回合结算）
  const drawn = consumeAndDraw(selTiles);
  pushLog('攻击 ' + wordText(w) + '：' + dmg + ' 伤害' +
    (eff ? ' − ' + eff + ' 护甲' : (pierce ? '（破甲）' : '')) + ' → 扣血 ' + loss + '。' +
    '打出的字母消耗，摸到 ' + drawn.map(t => wordText(t.ch)).join(' ') + '。');

  if(state.enemy.trait === 'regen' && state.enemy.hp > 0){
    state.enemy.hp = Math.min(state.enemy.max, state.enemy.hp + 4);
    pushLog('苔灵再生，回复 4 血。');
  }
  refreshSyn();
  state.msg = ''; state.msgType = '';

  if(state.enemy.hp <= 0) return winRound();
  if(state.hits >= hitsPerRound()) return loseRound();
  emit();
  checkStuck();
}
/* ---------- 消耗摸牌 ---------- */
// 成功攻击后：打出的字母移除（金星也消耗），随机摸等量新牌补上。
// 摸牌用 randomTile 的权重并遵守每种最多 3 张；摸到的字母多重集与打出的完全相同时重摸（上限 20 次防死循环，超限接受最后一组保手牌数不变）。
// 摸完走 mergeTray：凑齐 3 张同字母同星级照常自动合成金星（手牌数会因此减少，与买牌/换牌一致）。
function consumeAndDraw(selTiles){
  const played = selTiles.map(t => t.ch).sort().join('');
  const ids = selTiles.map(t => t.id);
  state.hand = state.hand.filter(t => ids.indexOf(t.id) < 0);
  let drawn = [];
  for(let attempt = 0; attempt < 20; attempt++){
    drawn = [];
    for(let i = 0; i < selTiles.length; i++){
      const t = randomTile();
      drawn.push(t); state.hand.push(t);
    }
    if(drawn.map(t => t.ch).sort().join('') !== played) break;
    const dids = drawn.map(t => t.id);
    state.hand = state.hand.filter(t => dids.indexOf(t.id) < 0);
    drawn = [];
  }
  if(!drawn.length){
    for(let i = 0; i < selTiles.length; i++){
      const t = randomTile();
      drawn.push(t); state.hand.push(t);
    }
  }
  mergeTray();
  return drawn;
}
function checkStuck(){
  if(state.phase !== 'battle' || state.over) return;
  if(state.hand.length >= 3) return;
  pushLog('字母区只剩 ' + state.hand.length + ' 张，拼不出词，本回合结束。');
  loseRound();
}

function grantTile(t){
  // 赠送字母不超上限：字母区满格、或该字母已满 3 张时，按出售价折算成金币
  if(state.hand.length < cap() && !letterCapped(t.ch)){ state.hand.push(t); sortHand(); return true; }
  const g = sellPrice(t);
  state.gold += g;
  pushLog((state.hand.length >= cap() ? '字母区已满' : '「' + wordText(t.ch) + '」已满 ' + LETTER_MAX + ' 张') +
    '，赠送的字母折算成 ' + g + ' 金。');
  return false;
}
function sellPrice(t){ return (t.star || 1) >= 9 ? 6 : (t.star || 1) > 1 ? 3 : 1; }
function sellOne(){
  if(state.over || state.phase !== 'prep') return;
  if(state.selected.length !== 1){ note('选中 1 张字母再出售。', true); return; }
  if(state.hand.length <= 3){ note('字母太少，不能再卖了。', true); return; }
  const i = state.hand.findIndex(t => t.id === state.selected[0]);
  if(i < 0) return;
  const t = state.hand[i];
  const price = sellPrice(t);
  state.hand.splice(i, 1);
  state.gold += price;
  state.selected = [];
  refreshSyn();
  note('卖掉 ' + wordText(t.ch) + '，+' + price + ' 金。');
}
function swapOne(){
  if(state.over || (state.phase !== 'battle' && state.phase !== 'prep')) return;
  if(state.selected.length !== 1){ note('选中 1 张字母再换。', true); return; }
  const freeUse = state.freeSwaps > 0;
  const gate = TRAITS[state.enemy.trait].gate;
  const rescue = !formableWords(state.hand).filter(w => !gate(w)).length;
  if(!freeUse && !rescue && state.gold < 1){ note('换字母要 1 金。', true); return; }
  const id = state.selected[0];
  const i = state.hand.findIndex(t => t.id === id);
  if(i < 0) return;
  if(freeUse) state.freeSwaps -= 1;
  else if(!rescue) state.gold -= 1;
  state.hand[i] = randomTile(id);
  state.selected = []; state.hintIdx = 0; state.hintIds = [];
  breakCombo();
  mergeTray();
  note('换掉一张字母' + (freeUse ? '（免费次数）' : (rescue ? '（拼不出词，免费用）' : '（-1 金）')) + '。');
}

function hint(){
  if(state.over || state.phase !== 'battle') return;
  const gate = TRAITS[state.enemy.trait].gate;
  const list = formableWords(state.hand)
    .filter(w => !gate(w))
    .map(w => ({w, dmg: damageOf(w)}))
    .sort((a, b) => b.dmg - a.dmg || b.w.length - a.w.length || (a.w < b.w ? -1 : 1));
  if(!list.length){ note('这手字母拼不出能打它的词，换几张试试。', true); return; }
  if(state.hintUsed > 0 && state.gold < 2){ note('本回合免费提示已用完，再提示要 2 金，金币不够。', true); return; }
  if(state.hintUsed > 0) state.gold -= 2;
  state.hintUsed++;
  const extra = Math.min(synLv('a') >= 2 ? 2 : 1, list.length);
  const start = state.hintIdx % list.length;
  const shown = [];
  for(let k = 0; k < extra; k++) shown.push(list[(start + k) % list.length]);
  state.msg = '可打：' + shown.map(s => wordText(s.w) + '（' + s.dmg + ' 伤害）').join('、') +
    ' · 第 ' + (start + 1) + '/' + list.length + ' 个' + (list.length > 1 ? '，再点「提示」换下一批' : '');
  state.msgType = '';
  state.hintIdx = (start + extra) % list.length;
  const used = new Set(), ids = [];
  for(const c of shown[0].w){
    const t = state.hand.find(x => x.ch === c && !used.has(x.id));
    if(!t) continue;
    used.add(t.id); ids.push(t.id);
  }
  state.hintIds = ids;
  emit();
}

/* ---------- 结算 ---------- */
function winRound(){
  state.phase = 'settle';
  pushLog('打穿 ' + state.enemy.name + '。');
  if(state.enemy.boss){ state.over = true; state.won = true; return runWin(); }
  const gold = 3;
  state.gold += gold;
  const st = {dmg: state.battleDmg, hits: state.hits, gold, round: state.round};
  const relicRound = state.round === 3 || state.round === 6;
  state.round += 1;
  state.modal = relicRound ? makeRelicModal(st) : makeSettleModal(st);
  emit();
}
function loseRound(){
  state.hearts -= 1;
  state.phase = 'settle';
  const st = {dmg: state.battleDmg, hits: state.hits, gold: 0, round: state.round, fail: true};
  pushLog('第 ' + state.round + ' 回合失败，剩余 ' + state.hearts + ' 心。');
  if(state.hearts <= 0 || state.enemy.boss){
    state.over = true; state.phase = 'over'; return runOver();
  }
  state.round += 1;
  state.modal = makeSettleModal(st);
  emit();
}
function runWin(){
  state.phase = 'over';
  state.modal = {
    title: '词灵王碎了',
    sub: '八回合通关：' + (state.totalDmg || 0) + ' 点总伤害，' + CODEX.size + ' 个词入库。',
    settle: [
      {label:'剩余生命', value: '♥'.repeat(Math.max(0, state.hearts))},
      {label:'遗物 / 海克斯', value: state.relics.length + ' 件 / ' + state.hexes.length + ' 件'},
      {label:'剩余金币', value: String(state.gold)}
    ],
    newWords: newWordVm(),
    lead: '',
    picks: [],
    actions: [{id:'restart', label:'再来一局', primary:true}]
  };
  emit();
}
function runOver(){
  state.phase = 'over';
  state.modal = {
    title: '牌局结束',
    sub: '你走到第 ' + state.round + ' 回合，' + CODEX.size + ' 个词入库。',
    settle: [
      {label:'总伤害', value: String(state.totalDmg || 0)},
      {label:'遗物 / 海克斯', value: state.relics.length + ' 件 / ' + state.hexes.length + ' 件'}
    ],
    newWords: newWordVm(),
    lead: '',
    picks: [],
    actions: [{id:'restart', label:'再开一局', primary:true}]
  };
  emit();
}

/* ---------- 弹窗操作 ---------- */
function modalAction(id){
  if(id === 'beginRound'){
    state.modal = null;
    beginRound();
  } else if(id === 'restart'){
    state.modal = null;
    startRun();
  }
}
function pick(kind, id){
  if(kind === 'relic'){
    const r = RELICS.find(x => x.id === id);
    if(!r || owned(id)) return;
    state.relics.push(id);
    pushLog('获得遗物 ' + r.name + '：' + r.desc);
    if(r.id === 'keepStar'){
      const pool = Object.keys(COUNTS).filter(c => !letterCapped(c));
      const ch = pool.length ? pool[rnd(pool.length)] : Object.keys(COUNTS)[rnd(26)];
      grantTile({id: uid++, ch, star: 3});
    }
    state.modal = null;
    beginRound();
  } else if(kind === 'hex'){
    const h = HEXES.find(x => x.id === id);
    if(!h || owned(id)) return;
    state.hexes.push(id);
    pushLog('海克斯 ' + h.name + '（' + HEX_TIER[h.tier] + '）：' + h.desc);
    state.modal = null;
    state.freeRolls = owned('freeRoll') ? 1 : 0;
    state.freeSwaps = owned('wildcard') ? 2 : 0;
    mergeTray();
    emit();
  }
}

/* ---------- 设置 ---------- */
function setCase(c){
  if(c !== 'upper' && c !== 'lower') return;
  settings.case = c;
  saveSettings();
  emit();
}

module.exports = {
  DICT, ALL_WORDS, BIG_DICT, DICT_SIZE, LETTER_MAX, glossOf, isWord, baseForm, VAL, COUNTS, MAX_ROUND, START_GOLD, MAX_HEARTS,
  SYN, SYN_KEYS, TRAITS, ROSTER, RELICS, CITIES, HEXES, HEX_TIER,
  settings, state, CODEX,
  onChange, startRun, beginRound, startBattle, toggleSelect, deselectOrd, clearSel,
  attack, swapOne, sellOne, hint, reroll, buyTile, toggleLock, modalAction, pick,
  setCase, wordText, formableWords, coreFormableWords, damageOf, currentWord, tileValue,
  synLv, synCount, comboMult, hitsPerRound, cap, shopSlots, owned, cityFx,
  damageParts, damageText, makeEnemy, letterCount, letterCapped, grantTile, sortHand
};
