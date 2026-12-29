const engine = require('../../utils/engine.js');
const {
  state, settings, SYN, SYN_KEYS, TRAITS, ROSTER, RELICS, HEXES,
  MAX_ROUND, MAX_HEARTS, ALL_WORDS, DICT_SIZE, VAL, CODEX,
  glossOf, wordText
} = engine;

function plain(s){ return String(s == null ? '' : s).replace(/<\/?b>/g, ''); }

const PAGE_DATA = {
  hud: {gold:'8', round:'1 / 8', hearts:'♥♥♥', syn:'0', codex:'0'},
  city: {name:'', desc:''},
  enemy: null,
  phase: 'prep',
  phaseTag: '备战',
  prep: true,
  battle: false,
  shop: [],
  shopNote: '',
  rerollLabel: '刷新 2g',
  lockLabel: '锁定',
  locked: false,
  shopMsg: '',
  shopWarn: false,
  schedule: [],
  slots: [],
  word: '',
  wordValid: false,
  preview: 0,
  gloss: null,
  handGroups: [],
  handHint: '',
  handEmpty: false,
  battleLog: [],
  battleLogHint: '还没开战。',
  stats: {dmg:0, hits:'—', combo:'×1.0', last:'—', codex:'0 / 2265'},
  msg: '',
  msgWarn: false,
  sideMsg: '',
  sideMsgWarn: false,
  syn: [],
  relics: [],
  hexes: [],
  relicCount: 0,
  log: [],
  btn: {play:true, clear:true, swap:true, sell:true, hint:true, start:false, reroll:false, lock:false},
  hintLabel: '提示',
  caseSel: {upper:true, lower:false},
  poolInfo: DICT_SIZE + ' 词',
  modal: null,
  rulesOpen: false
};

function buildData(){
  engine.synCount('n'); // 确保 syn 已刷新

  const prep = state.phase === 'prep';
  const battle = state.phase === 'battle';
  const e = state.enemy;

  /* 词灵 */
  let enemy = null;
  if(e){
    const hits = engine.hitsPerRound();
    enemy = {
      name: e.name + (e.boss ? ' · Boss' : ''),
      sigil: e.sigil,
      boss: !!e.boss,
      traitText: TRAITS[e.trait].label + ' · ' + TRAITS[e.trait].desc,
      armor: e.armor,
      hp: Math.max(0, e.hp),
      max: e.max,
      pct: Math.max(0, Math.min(100, e.hp / e.max * 100)),
      rule: battle
        ? hits + ' 次攻击内把血量清空'
        : '第 ' + Math.min(state.round, MAX_ROUND) + ' 回合对手 · 开战前先看清特性',
      hits: battle
        ? '●'.repeat(Math.max(0, hits - state.hits)) + '○'.repeat(Math.min(hits, state.hits))
        : ''
    };
  }

  /* 商店 */
  const shop = state.shop.map((s, i) => ({
    k: i,
    i,
    ch: wordText(s.ch),
    pt: (VAL[s.ch] || 1) + ' 分',
    price: s.sold ? '已售' : s.cost + ' 金',
    sold: s.sold,
    poor: !s.sold && state.gold < s.cost
  }));

  /* 赛程 */
  const schedule = [0, 1, 2].map(k => {
    const r = state.round + k;
    if(r > MAX_ROUND) return {k, none:true, boss:false, name:'—', sub:'已无后续对手', trait:''};
    const x = ROSTER[r - 1];
    return {
      k, none:false, boss: r === MAX_ROUND,
      name: (r === MAX_ROUND ? 'Boss · ' : '') + x.name,
      sub: engine.makeEnemy(r).hp + ' 血 · 护甲 ' + x.armor,
      trait: TRAITS[x.trait].label
    };
  });

  /* 拼写台 */
  const w = engine.currentWord();
  const valid = w.length >= 3 && engine.isWord(w);
  const selTiles = state.selected.map(id => state.hand.find(t => t.id === id)).filter(Boolean);
  const preview = valid ? engine.damageOf(w, selTiles) : 0;
  const slots = state.selected.map((id, i) => ({k:i, ord:i, ch: wordText(w[i])}));

  let gloss = null;
  if(valid){
    const gate = TRAITS[state.enemy.trait].gate(w);
    gloss = {
      mode:'valid', tag:'',
      word: wordText(w),
      text: glossOf(w) || '暂无释义',
      dmg: preview + ' 伤害',
      breakdown: engine.damageText(w, selTiles),
      gate: gate || ''
    };
  } else if(state.last){
    gloss = {
      mode:'last', tag:'刚打出',
      word: wordText(state.last.word),
      text: glossOf(state.last.word) || '暂无释义',
      dmg: state.last.dmg + ' 伤害',
      gate:''
    };
  }

  /* 字母区：相同字母放一起，整组框起来 */
  const groupMap = {};
  state.hand.slice()
    .sort((a, b) => a.ch < b.ch ? -1 : a.ch > b.ch ? 1 : ((b.star || 1) - (a.star || 1)))
    .forEach(t => { (groupMap[t.ch] = groupMap[t.ch] || []).push(t); });
  const handGroups = Object.keys(groupMap).sort().map(ch => ({
    k: ch,
    tiles: groupMap[ch].map(t => {
      const ord = state.selected.indexOf(t.id);
      return {
        id: t.id,
        ch: wordText(t.ch),
        pt: engine.tileValue(t),
        sel: ord >= 0,
        ord: ord >= 0 ? ord + 1 : 0,
        gold: (t.star || 1) > 1,
        star: (t.star || 1) > 1 ? (t.star >= 9 ? '★★★' : '★') : '',
        hint: state.hintIds.indexOf(t.id) >= 0
      };
    })
  }));

  /* 战报 */
  const battleLog = state.battleLog.map((p, i) => ({
    k: i,
    word: wordText(p.word),
    dmg: '-' + p.dmg,
    sub: (glossOf(p.word) || '') +
      (p.armor ? ' · 护甲挡 ' + p.armor : (p.pierce ? ' · 破甲' : '')) +
      (p.fresh ? ' · 新词入库' : '')
  }));

  /* 消息 */
  const msgText = plain(state.msg);
  const msg = msgText
    ? msgText
    : (battle && state.combo >= 2 ? '连击 ×' + engine.comboMult().toFixed(1) + '，别断。' : '');
  const shopMsg = plain(state.shopMsg);

  /* 羁绊 */
  const syn = SYN_KEYS.map(k => {
    const v = engine.synCount(k), lv = engine.synLv(k), th = SYN[k].th;
    const pips = th.map((t, i) => ({k: i, cls: i < lv ? 'act' : ''}));
    const prog = lv >= th.length ? v + ' · 满档' : v + '/' + th[lv];
    return {
      key: k,
      label: SYN[k].label,
      pips,
      on: lv > 0,
      text: prog + (lv ? ' · ' + SYN[k].fx[lv - 1] : '')
    };
  });

  /* 遗物 / 海克斯 */
  const relics = state.relics.map(id => {
    const r = RELICS.find(x => x.id === id);
    return {name: r.name, desc: r.desc};
  });
  const hexes = state.hexes.map(id => {
    const h = HEXES.find(x => x.id === id);
    return {name: h.name, desc: h.desc, tier: h.tier, tag: engine.HEX_TIER[h.tier]};
  });

  /* 按钮可用性 */
  const canAct = !state.over;
  const btn = {
    play: !(battle && canAct && state.selected.length >= 3),
    clear: !(battle && canAct && state.selected.length > 0),
    swap: !((prep || battle) && canAct && state.selected.length === 1),
    sell: !(prep && canAct && state.selected.length === 1),
    hint: !(battle && canAct),
    start: !(prep && canAct),
    reroll: !(prep && canAct),
    lock: !(prep && canAct)
  };

  const cap = engine.cap();
  return {
    hud: {
      gold: String(state.gold),
      round: Math.min(state.round, MAX_ROUND) + ' / ' + MAX_ROUND,
      hearts: '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, MAX_HEARTS - state.hearts)),
      syn: String(SYN_KEYS.filter(k => engine.synLv(k) > 0).length),
      codex: String(CODEX.size)
    },
    city: state.city ? {name: state.city.name, desc: state.city.desc} : {name:'', desc:''},
    enemy,
    phase: state.phase,
    phaseTag: {prep:'备战', battle:'战斗', settle:'结算', over:'结束'}[state.phase] || '',
    prep, battle,
    shop,
    shopNote: '字母区 ' + state.hand.length + ' / ' + cap + ' · 商店 ' + engine.shopSlots() + ' 格 · 3 张同字母自动合成金星（面值 ×3）',
    rerollLabel: state.freeRolls > 0 ? '免费刷新 · ' + state.freeRolls : '刷新 2g',
    lockLabel: state.locked ? '已锁定' : '锁定',
    locked: state.locked,
    shopMsg,
    shopWarn: !!state.shopWarn,
    schedule,
    slots,
    word: w ? wordText(w) : '',
    wordValid: valid,
    preview,
    gloss,
    handGroups,
    handHint: state.hand.length + ' / ' + cap + ' 张' +
      (prep ? ' · 同字母框在一起、每种最多 3 张' : ' · 字母不消耗，但同一个词每回合只能打一次'),
    handEmpty: state.hand.length === 0,
    battleLog,
    battleLogHint: battle ? '拼出单词点「攻击」，伤害会记在这里。' : '还没开战。',
    stats: {
      dmg: state.battleDmg,
      hits: battle ? (engine.hitsPerRound() - state.hits) + ' / ' + engine.hitsPerRound() : '—',
      combo: '×' + engine.comboMult().toFixed(1),
      last: state.last ? wordText(state.last.word) + ' ' + state.last.dmg : '—',
      codex: CODEX.size + ' / ' + ALL_WORDS.length
    },
    msg,
    msgWarn: state.msgType === 'warn',
    sideMsg: battle ? msg : shopMsg,
    sideMsgWarn: battle ? state.msgType === 'warn' : !!state.shopWarn,
    syn,
    relics,
    hexes,
    relicCount: relics.length + hexes.length,
    log: state.log.map((t, i) => ({k: i, text: plain(t)})),
    btn,
    hintLabel: state.hintUsed > 0 ? '提示 2g' : '提示',
    caseSel: {
      upper: settings.case === 'upper',
      lower: settings.case === 'lower'
    },
    poolInfo: DICT_SIZE + ' 词',
    modal: state.modal,
    rulesOpen: false
  };
}

Page({
  data: PAGE_DATA,

  onLoad(){
    engine.onChange(() => this.render());
    engine.startRun();
  },

  render(){
    const d = buildData();
    d.rulesOpen = this.data.rulesOpen;
    this.setData(d);
  },

  /* ---------- 商店 ---------- */
  onShop(e){
    engine.buyTile(Number(e.currentTarget.dataset.i));
  },
  onReroll(){ engine.reroll(); },
  onLock(){ engine.toggleLock(); },

  /* ---------- 战斗 ---------- */
  onStart(){ engine.startBattle(); },
  onTile(e){
    engine.toggleSelect(Number(e.currentTarget.dataset.id));
  },
  onSlot(e){
    engine.deselectOrd(Number(e.currentTarget.dataset.ord));
  },
  onPlay(){ engine.attack(); },
  onClear(){ engine.clearSel(); },
  onSwap(){ engine.swapOne(); },
  onSell(){ engine.sellOne(); },
  onHint(){ engine.hint(); },

  /* ---------- 弹窗 ---------- */
  onModalAction(e){
    engine.modalAction(e.currentTarget.dataset.id);
  },
  onPick(e){
    const ds = e.currentTarget.dataset;
    engine.pick(ds.kind, ds.id);
  },

  /* ---------- 设置 ---------- */
  onCase(e){
    engine.setCase(e.currentTarget.dataset.v);
  },

  /* ---------- 规则 / 重开 ---------- */
  onRules(){
    this.setData({rulesOpen: true});
  },
  onCloseRules(){
    this.setData({rulesOpen: false});
  },
  onNew(){
    const that = this;
    if(typeof tt !== 'undefined' && tt.showModal){
      tt.showModal({
        title: '重开牌局',
        content: '当前进度会清空（词库记录保留）',
        confirmText: '重开',
        cancelText: '取消',
        success(res){ if(res.confirm) engine.startRun(); }
      });
    } else {
      engine.startRun();
    }
  },
  noop(){}
});
