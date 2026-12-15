/* 词灵牌局 · 页面逻辑（只做事件转发，玩法全部在 utils/game.js） */
const game = require('../../utils/game.js');

Page({
  data: {
    vm: null
  },

  onLoad() {
    game.setOnChange(vm => {
      this.setData({ vm });
    });
    game.startRun();
  },

  onUnload() {
    game.setOnChange(null);
  },

  /* ---------- 备战 ---------- */
  onTapShop(e) {
    game.buyTile(Number(e.currentTarget.dataset.i));
  },
  onReroll() {
    game.reroll();
  },
  onLock() {
    game.toggleLock();
  },
  onStart() {
    game.startBattle();
  },
  onNew() {
    tt.showModal({
      title: '重开牌局',
      content: '重开牌局？当前进度会清空（词库记录保留）。',
      confirmText: '重开',
      cancelText: '取消',
      success: res => {
        if (res.confirm) game.startRun();
      }
    });
  },

  /* ---------- 战斗 ---------- */
  onTapTile(e) {
    game.toggleSelect(Number(e.currentTarget.dataset.id));
  },
  onTapSlot(e) {
    game.unselectAt(Number(e.currentTarget.dataset.ord));
  },
  onPlay() {
    game.attack();
  },
  onClear() {
    game.clearSel();
  },
  onSwap() {
    game.swapOne();
  },
  onHint() {
    game.hint();
  },

  /* ---------- 设置 ---------- */
  onTier(e) {
    game.setTier(e.currentTarget.dataset.v);
  },
  onCase(e) {
    game.setCase(e.currentTarget.dataset.v);
  },

  /* ---------- 弹窗 ---------- */
  onRules() {
    game.openRules();
  },
  onCloseRules() {
    game.closeModal();
  },
  onPick(e) {
    const d = e.currentTarget.dataset;
    game.choosePick(d.kind, d.id);
  },
  onModalAction(e) {
    game.modalAction(e.currentTarget.dataset.id);
  },
  noop() {}
});
