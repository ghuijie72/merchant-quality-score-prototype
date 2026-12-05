/* ===== 状态与计分模型 ===== */
const SHOPS = window.__SHOPS__;                       // {key: {shop, items}}，按 BD 名下门店打包
let D, S, IT, CUR, B;
const BY = {};
const ST = {page: 'home', tab: 'all', dim: '全部', item: null, sel: {}, enrolled: {}, flipped: {}, done: {}, more: {}, phase: 0, view: 'm', q: '', bdf: 'all', role: 'm'};
const BDST = {};                                       // BD 工单状态：key -> {item: {st, ck:{}, log:[]}}
const MEM = {};                                        // 每家店商家端的演示状态（切店不丢）
const DEMO_ITEM_COPY = window.__DEMO_ITEM_COPY__ || {};
const DEMO_STORY = {key: window.__DEFAULT__, item: '菜单排序优质率'};
let demoTourActive = false;
function loadShop(k) {
  if (!SHOPS[k]) return;
  if (S) MEM[S.key] = {sel: ST.sel, enrolled: ST.enrolled, flipped: ST.flipped, done: ST.done, more: ST.more};
  D = SHOPS[k]; S = D.shop; IT = D.items; CUR = S.cur; B = S.biz;
  Object.keys(BY).forEach(n => delete BY[n]); IT.forEach(i => BY[i.name] = i);
  const m = MEM[k] || {};
  Object.assign(ST, {sel: m.sel || {}, enrolled: m.enrolled || {}, flipped: m.flipped || {}, done: Object.assign({}, m.done || {}), more: m.more || {}, item: null, key: k});
  Object.entries(BDST[k] || {}).forEach(([n, t]) => { if (t.st === 4) ST.done[n] = true; });   // BD 验收通过 → 商家端同步
  if (typeof mkHead === 'function') mkHead();
}
const RULE = {
  '钩子品': '系统价格池 is_gzp_product=1 + 排除配套品 → 按近30天销量取最高；活动价 = 原价×4折',
  '硬菜秒杀': '原价≥A$15 价格池 + 排除配套品 → 销量最高的招牌正餐；活动价 = 原价×4折',
  '爆品率': 'TOP10 集中度不足 → 销量前3（排除配套品）打招牌角标+带折扣；前排0销量菜下沉',
  '菜单排序优质率': '销量TOP5（含配套品，口径要求）不在前10位的上移；前10位里低销量非套餐菜让位',
  '菜品动销率': 'MID组：前20位优品率需>30% → 优品菜(is_premium_cuisine)按销量调入前20，非优品0销量菜移出',
  '出餐点击率': '服务动作：每单点出餐完成；附 TOP 热销菜备料提醒',
  '高峰营业时长': '服务动作：午11–14/晚17–20 全程在线；附 TOP 热销菜备料提醒',
  '商责不接单': '服务动作：自动接单 + 忙时置休',
  '商责缺货': '服务动作：销量 TOP3 每日备料 + 售罄即时置售罄'
};
const ACC_ALL = {
  '钩子品': '报名特价 40/67,167（0.06%）', '硬菜秒杀': '报名特价 40/67,167（0.06%）',
  '爆品率': '打招牌标 65/31,030（0.2%）· 0销量下沉 —', '菜单排序优质率': '热销上移 584/51,340（1.1%）· 让位下移 3,476/47,337（7.3%）',
  '菜品动销率': '优品菜调入前20 138/14,131（1.0%）· 非优品移出 1,224/37,774（3.2%）',
  '出餐点击率': '服务类按子项得分验收', '高峰营业时长': '服务类按子项得分验收', '商责不接单': '服务类按子项得分验收', '商责缺货': '服务类按子项得分验收'
};
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const sign = v => (v > 0 ? '+' : '') + v;
const money = v => CUR + (Math.round(v * 100) / 100);
const OWN = {APP: ['t-app', 'App 里自己改'], SELF: ['t-self', '店内操作'], BD: ['t-bd', 'BD 帮你改']};
function isDemoPlaceholder(value) { return typeof value === 'string' && /^(演示|示例)/.test(value); }
function itemCopy(it, field, fallback = '') {
  const value = it[field];
  if (value && !isDemoPlaceholder(value)) return value;
  return (DEMO_ITEM_COPY[it.name] || {})[field] || fallback || value || '';
}

/* 每个失分子项的分段达成：P1 今天可完成 / P2 保持7天 / P3 30天滚动生效 / BD 需BD */
const PHASE = {
  '钩子品':        {p1: 5, p2: 0, p3: 5, bd: 0, eta: '报名后先按配置状态核对；后续销量达标后，再按更新快照核验分数变化'},
  '硬菜秒杀':      {p1: 5, p2: 0, p3: 5, bd: 0, eta: '报名后先按配置状态核对；后续销量达标后，再按更新快照核验分数变化'},
  '出餐点击率':    {p1: 5, p2: 0, p3: 0, bd: 0, eta: '从今天起每单出餐后点「出餐完成」，明天就生效'},
  '高峰营业时长':  {p1: 0, p2: 5, p3: 0, bd: 0, eta: '饭点连续 7 天保持在线，第 7 天生效'},
  '商责不接单':    {p1: 0, p2: 0, p3: 5, bd: 0, eta: '打开自动接单；按近 30 天算，旧的不接单记录会随时间逐步清掉'},
  '商责缺货':      {p1: 0, p2: 0, p3: 2, bd: 0, eta: '菜卖完马上点「售罄」；按近 30 天算，旧的缺货记录会逐步清掉'},
  '爆品率':        {p1: 0, p2: 0, p3: 0, bd: 5, eta: 'BD 在后台给招牌菜打标、调整主推菜，处理完后生效'},
  '菜单排序优质率':{p1: 0, p2: 0, p3: 0, bd: 5, eta: 'BD 在后台调整菜单顺序（你也可以自己在「商品管理 → 排序」里调），调完后生效'},
  '菜品动销率':    {p1: 0, p2: 0, p3: 0, bd: 5, eta: 'BD 把优质菜调到菜单前 20 位，处理完后生效'}
};
/* 把口径字段翻译成商家看得懂的话 */
const TGT = {'爆品率': '销量前 10 的菜占全店销量的比例，达到同档门店要求', '门店新客': '新客占比达到同单量档门店要求', '定额招商': '报名当期定额招商活动', '商责出餐超时': '出餐超时率低于达标线', '套餐': '至少有 1 个在售套餐且有销量'};
const MLB = {'爆品率': '销量前10占比 ', '门店新客': '新客占比 ', '菜品动销率': '前排菜动销率 ', '出餐点击率': '出餐点击率 ', '商责出餐超时': '出餐超时率 ', '高峰营业时长': '高峰在线 ', '定额招商': '当前 ',
  '商责缺货': '近30天缺货退单 ', '商责错漏洒': '近30天错漏洒 ', '食品安全': '近30天食安问题 ', '商责不接单': '近30天不接单 '};
function tgt(it) {
  const t = it.target || '';
  if (TGT[it.name] && (!t || isDemoPlaceholder(t) || /分层|按单量|^\d+$|^达标$/.test(t))) return TGT[it.name];
  return itemCopy(it, 'target', '以评分规则为准');
}
function met(it) {
  const m = it.metric || ''; if (!m) return '—';
  if (m === '得分 0') return '还没报名';
  if (isDemoPlaceholder(m)) return `${itemCopy(it, 'metric', '当前子项得分')}（${it.got}/${it.max} 分）`;
  if (/^\d+(\.\d+)?%$/.test(m) || /^\d+ 单$/.test(m)) return (MLB[it.name] || '') + m;
  return m;
}
function PREV() { return S.hist.length > 1 ? S.hist[S.hist.length - 2] : S.hist[S.hist.length - 1]; }
function ph(it) {
  if (PHASE[it.name]) {
    const phase = PHASE[it.name];
    let remaining = Math.max(0, it.gap);
    const p1 = Math.min(remaining, phase.p1); remaining -= p1;
    const p2 = Math.min(remaining, phase.p2); remaining -= p2;
    const p3 = Math.min(remaining, phase.p3); remaining -= p3;
    const bd = Math.min(remaining, phase.bd);
    const eta = phase.p1 && phase.p3
      ? '报名后先按配置状态核对；后续销量达标后，再按更新快照核验分数变化'
      : phase.bd
        ? `BD 完成后台调整后，按更新快照核验（本项最多 +${it.gap} 分）`
        : phase.eta;
    return {...phase, p1, p2, p3, bd, eta};
  }
  // 未单列的子项：特价菜类=配置得5分/卖满再得其余；APP 与 SELF 类次日生效；BD 类全部走 BD
  if (it.owner === 'BD') return {p1: 0, p2: 0, p3: 0, bd: it.gap, eta: 'BD 在后台处理，处理完 7 天内复核生效'};
  if (it.max === 10) {
    const p1 = Math.min(5, it.gap), p3 = Math.max(0, it.gap - p1);
    return {p1, p2: 0, p3, bd: 0, eta: `报名后先按配置状态核对；后续达标后，再按更新快照核验${p3 > 0 ? `剩余 ${p3} 分` : ''}`};
  }
  if (it.owner === 'SELF') return {p1: it.gap, p2: 0, p3: 0, bd: 0, eta: '在店里改好后明天生效'};
  return {p1: it.gap, p2: 0, p3: 0, bd: 0, eta: '在 App 里开通后明天生效'};
}

/* 是否已「动手」：P1/P2 类看开关，特价菜看是否勾了菜 */
function activated(it) {
  if (ST.done[it.name] || ST.flipped[it.name]) return true;
  if (ST.enrolled[it.name]) return true;
  return false;
}
function gainNow(it) {                 // 当前（P1）即时得分
  if (ST.done[it.name]) return it.gap;
  if (activated(it)) return ph(it).p1;
  return 0;
}
function gainP2(it) {                  // T+7
  if (ST.done[it.name]) return 0;
  if (!activated(it)) return 0;
  return ph(it).p1 + ph(it).p2;
}
function gainP3(it) {                  // T+30（含 P2）
  if (ST.done[it.name]) return 0;
  if (!activated(it)) return 0;
  const p = ph(it);
  return p.p1 + p.p2 + p.p3;
}
function totalAt(stage) {
  let a = 0;
  IT.forEach(it => a += stage === 0 ? gainNow(it) : stage === 2 ? gainP2(it) : gainP3(it));
  return {tot: Math.min(100, S.score + a), add: a};
}
function dimAt(dim, stage) {
  const base = dim === '营销力' ? S.mkt : dim === '商品力' ? S.prod : S.svc;
  let a = 0;
  IT.filter(i => i.dim === dim).forEach(it => a += stage === 0 ? gainNow(it) : stage === 2 ? gainP2(it) : gainP3(it));
  return Math.min(dim === '营销力' ? 52 : dim === '商品力' ? 20 : 30, base + a);
}
function crownOf(tot, mkt) { return tot >= 70 && mkt >= 25 ? '金冠' : tot >= 60 && mkt >= 25 ? '银冠' : '无冠'; }
function nextMile(tot) {
  if (tot < 60) return {need: 60 - tot, name: '银冠'};
  if (tot < 70) return {need: 70 - tot, name: '金冠'};
  return {need: 0, name: '已达金冠线'};
}
function pickedOps(it) { return it.ops.filter(o => ST.sel[it.name + '|' + o.code + '|' + o.dish]); }
function lost() { return IT.filter(i => i.gap > 0); }
function openCount() { return lost().filter(i => !activated(i)).length; }
function selfLost() { return lost().filter(i => i.owner !== 'BD'); }
function bdLost() { return lost().filter(i => i.owner === 'BD'); }
function statusOf(it) {
  if (ST.done[it.name]) return ['t-done', '已达标 ' + it.max + '/' + it.max];
  if (activated(it)) return ['t-wait', '已提交，等生效'];
  if (it.gap === 0) return ['t-done', '已满分'];
  return ['t-no', '还能提分'];
}

/* ===== 生意视角：先讲钱，再顺带讲分 ===== */
const P0 = v => (v * 100).toFixed(1) + '%';
const P1 = v => Math.round(v * 100) + '%';
const M0 = v => CUR + Math.round(v).toLocaleString();
const short = n => String(n || '').replace(/^\d+\s*/, '').replace(/\s*[\(\[].*$/, '');
const T = i => B.top[i] ? short(B.top[i].n) : '';

/* 做得好的地方：结论 + 具体数 */
function strengths() {
  const a = [];
  if (B.enter_pct > .7) a.push(['进店率高', `进店率 ${P0(B.enter)}，同城同品类里比 ${P1(B.enter_pct)} 的商家都高`]);
  if (B.price_pct > .7) a.push(['客单价高', `笔单价 ${money(S.price)}，同行 ${money(B.price_med)}`]);
  if (B.order_pct > .5) a.push(['单量中上', `近30天 ${S.order} 单，同行中位 ${Math.round(B.order_med)} 单`]);
  return a;
}

/* 机会卡：一句话讲清问题 → 你和同行差多少 → 怎么做 → 同行证据 → 谁来改、怎么算的 */
function oppCard(o) {
  const c = {
    menu: {
      ic: '🧾', t: HEAD.menu[0],
      why: `你有 ${S.n_dish} 道菜，客人翻不到真正想点的。把卖得好的挪到最前面，下单的人就会多。`,
      ev: [['进店后下单', P0(B.conv), P0(B.conv_med)], ['菜单菜品数', S.n_dish, B.n_dish_med], [`${T(0)} 排第`, B.top[0] ? B.top[0].pos : '—', '前 10 位']],
      how: [`把 ${B.top.slice(0, 3).map(x => short(x.n)).join('、')} 挪到菜单前 10 位`, `把 ${S.n_zero} 道近 30 天 0 销量的菜下沉或下架，菜单短一点客人更好选`],
      basis: `把下单率拉到同城前 10% 的水平（${P0(B.conv_p10)}）`, own: '你自己能调，也可以让 BD 帮你调'
    },
    peak: {
      ic: '🕐', t: HEAD.peak[0],
      why: `午饭、晚饭高峰你有一半时间显示「休息中」。客人想点，却点不到你。`,
      ev: [['高峰时段在线', P1(B.peak), P1(B.peak_med)]],
      how: ['午市 11:00–14:00、晚市 17:00–20:00 保持营业状态', '实在忙不过来就开「忙碌模式」，别直接下线'],
      proof: `同国同期对照：补齐高峰的店单量 +${P0(B.coh.peak.g1)}，没补的只 +${P0(B.coh.peak.g0)}`,
      basis: '两组店单量增速的差 × 你的单量', own: '你在商家 App 里设置，不用花钱'
    },
    hook: {
      ic: '🪝', t: HEAD.hook[1],
      why: `第一次进店的人，习惯先点一道便宜的试试。你还没有这样的菜。`,
      ev: [['笔单价', money(S.price), money(B.price_med)], ['引流特价菜', '0 道', '同行大多有']],
      how: lost().filter(i => ['钩子品', '硬菜秒杀', '普通特价菜'].includes(i.name)).map(i => {
        const e = i.ops.find(x => x.code === 'enroll');
        return e ? `把 ${short(e.dish)} 从 ${money(e.price)} 降到 ${money(e.price * .4)}，同时挪到菜单前 3 位` : '';
      }).filter(Boolean),
      proof: `同国同期对照：新上特价菜的店单量 +${P0(B.coh.sp.g1)}，没上的只 +${P0(B.coh.sp.g0)}`,
      basis: '两组店增速差，已扣掉让利成本', own: '在商家 App 里直接报名，2 分钟'
    },
    ret: {
      ic: '🔁', t: '新客回头少',
      why: `点过一次的人很少再回来。出餐慢、体验差是最主要的原因。`,
      ev: [['60 天复购率', P1(B.ret), P1(B.ret_med)], ['出餐超时率', P1(B.tout), P1(B.tout_med)]],
      how: ['每单出餐后马上点「出餐完成」' + (S.click_need ? `（你还差 ${S.click_need} 单到 80%）` : ''), `高峰前把 ${T(0)}、${T(1)} 的料备好，减少超时`],
      basis: `把复购率拉到同行中位（${P1(B.ret_med)}）`, own: '店内操作，让店员养成习惯'
    },
    svc: {
      ic: '📦', t: '有单付了钱又被退',
      why: `缺货、不接单造成的退单，等于钱到手了又退回去，还影响平台对你的评价。`,
      ev: [['缺货退单', B.short + ' 单', '0 单'], ['不接单', B.norecv + ' 单', '0 单']],
      how: ['菜卖完第一时间点「售罄」，别等客人下了单才说没有', '打开自动接单；打烊前记得置休，别挂着营业不接单'],
      basis: '丢掉的单数 × 你的笔单价', own: '店内操作，设置一次长期有效'
    }
  }[o.k];
  if (!c) return '';
  const net = o.rev - (o.cost || 0);
  return `<div class="opp" onclick="openItem('${o.items[0]}')">
    <div class="row"><div class="ico">${c.ic}</div><b style="flex:1;font-size:14px">${c.t}</b><span class="money">+${M0(net)}/月</span></div>
    <div class="op-x">${esc(c.why)}</div>
    <div class="lbl2">你的店 vs 同行</div>
    <table class="mini" style="margin-top:2px"><thead><tr><th style="width:40%">指标</th><th>你的店</th><th>对比参考</th></tr></thead><tbody>
      ${c.ev.map(e => `<tr><td>${esc(String(e[0]))}</td><td><b>${esc(String(e[1]))}</b></td><td class="muted">${esc(String(e[2]))}</td></tr>`).join('')}</tbody></table>
    <div class="lbl2">你可以这样做</div>
    <ol class="how">${c.how.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
    ${c.proof ? `<div class="proof">📊 ${c.proof}</div>` : ''}
    <div class="row" style="margin-top:8px;font-size:11px;gap:6px;flex-wrap:wrap"><span class="muted">谁来做：${c.own}</span>
      <span class="by" style="margin-left:auto">顺带质量分 +${o.pts}</span></div>
    <div class="muted" style="font-size:11px;margin-top:2px">怎么算的：${c.basis}</div>
  </div>`;
}
/* 子项页用的紧凑版 */
function oppMini(o) {
  if (!o) return '';
  const e = oppCard(o);
  return e.replace(/class="opp"/, 'class="opp" style="border:0;background:none;padding:0;margin:0;cursor:default"').replace(/onclick="openItem\('[^']*'\)"/, '');
}
function oppOf(name) { return (B.opps || []).find(o => o.items.includes(name)); }

/* ===== ① 首页 ===== */
function pHome() {
  const t = totalAt(0), m = nextMile(t.tot);
  const sl = selfLost().filter(i => !activated(i)), selfPts = sl.reduce((a, i) => a + ph(i).p1 + ph(i).p2 + ph(i).p3, 0);
  const dd = S.score - PREV().score;
  return `
  <div style="background:linear-gradient(180deg,#FED000 0,#FFE766 120px,var(--bg) 220px);padding:6px 12px 80px">
    <div class="row" style="padding:6px 2px 10px"><b style="font-size:16px">${esc(S.name)}</b><span class="tag" style="background:#fff;color:#16a34a">● 营业中</span><span style="margin-left:auto">🔔</span></div>
    <div class="card" style="padding:12px 14px">
      <div class="h" style="margin-bottom:4px">店铺表现</div>
      <div class="row" style="gap:0">
        <div style="flex:1;cursor:pointer" onclick="go('diag')">
          <div class="muted">店铺质量分 ›</div>
          <div class="row" style="gap:6px;align-items:baseline"><b style="font-size:30px">${t.tot}</b>
            ${t.add ? `<span class="plus">${sign(t.add)}</span>` : `<span class="${dd >= 0 ? 'plus' : 'down'}">比上期 ${sign(dd)}</span>`}</div>
          <div class="muted">在 ${esc(S.city)} 同品类里排前 ${100 - S.beat}%</div>
        </div>
        <div style="width:1px;background:#eee;align-self:stretch;margin:0 12px"></div>
        <div style="flex:1"><div class="muted">店铺评价分 ›</div><b style="font-size:30px">${S.rating || '—'}</b><div class="muted">${S.rating ? '满分 5.0' : '暂未接入'}</div></div>
      </div>
      <div class="hint new" style="margin-top:10px;cursor:pointer" onclick="go('diag')">
        <div class="row"><b>🩺 还有 ${M0(B.total_rev)}/月 没赚到</b><span style="margin-left:auto;font-weight:600">查看怎么赚 ›</span></div>
        <div style="margin-top:4px;line-height:1.6">最主要的一处：${HEAD[B.opps[0] ? B.opps[0].k : 'menu'][0]}。<br>顺手做一下，质量分也能提到 ${m.need + t.tot} 分升${m.name}。</div>
      </div>
      </div>
    </div>
    <div class="card">
      <div class="h">经营概览 <span class="r">经营分析 ›</span></div>
      <div class="chips" style="margin:0 0 8px"><span class="on">近30天</span><span>近7日</span><span>昨日</span></div>
      <div class="kv">
        <div><span class="muted">订单量</span><b>${S.order}</b></div>
        <div><span class="muted">笔单价（上月）</span><b>${money(S.price)}</b><span class="muted">同行 ${money(S.ref_price)}</span></div>
        <div><span class="muted">曝光人数</span><b>${S.expo.toLocaleString()}</b></div>
        <div><span class="muted">进店转化率</span><b>${(S.enter * 100).toFixed(1)}%</b></div>
      </div>
    </div>
    <div class="card"><div class="h">门店推广数据 <span class="r">去推广 ›</span></div><div class="muted">账户余额 ${CUR}— （原型未接入推广数据）</div></div>
  </div>
  <div class="tab"><div class="on"><b>⌂</b>首页</div><div><b>✦</b>营销</div><div><b>▤</b>订单</div><div><b>▦</b>商品</div><div><b>⋯</b>更多</div></div>`;
}

/* ===== ② 经营沙盘（原「质量分诊断」） ===== */
let HEAD = {};
function mkHead() {   // 标题随门店数据变化，避免对别的店说错话
  HEAD = {
    menu: [B.conv < B.conv_med * .6 ? '进店的人一大半没下单' : '进店后下单偏少', S.n_dish > B.n_dish_med * 1.5 ? '菜单太长，招牌菜藏得太深' : '招牌菜位置太靠后'],
    peak: [`饭点有一半时间显示「休息中」`, `客人想点你，却点不到`],
    hook: [B.price_pct > .6 ? '客单价偏高，新客不敢先试' : '缺一道让新客先试的菜', '缺一道让新客先试的菜'],
    ret: ['新客点过一次就不再来了', '出餐体验拖了复购'],
    svc: ['有单付了钱又被退回去', '缺货和不接单，直接丢客']
  };
}
function pDiag() {
  const t0 = totalAt(0), mk0 = dimAt('营销力', 0);
  const R = 34, C = 2 * Math.PI * R, pct = t0.tot / 100;
  const dims = [['营销力', 50], ['商品力', 20], ['服务力', 30]];
  const flt = ST.dim === '全部' ? IT : IT.filter(i => i.dim === ST.dim);
  const showList = ST.tab === 'todo' ? flt.filter(i => i.gap > 0) : flt;
  const sorted = [...showList].sort((a, b) => (b.gap > 0) - (a.gap > 0) || (a.owner === 'BD') - (b.owner === 'BD') || b.gap - a.gap);
  const prev = PREV();
  const ops = B.opps || [], top = ops[0], hd = HEAD[top ? top.k : 'menu'];
  const sg = strengths(), H = B.hist_orders;
  return `
  <div class="nav"><span class="bk" onclick="go('home')">‹</span>经营沙盘<span class="rt">${S.dt.slice(5)}</span></div>
  <div class="pad" style="padding-bottom:30px">
    <div class="card" style="background:linear-gradient(135deg,#FFF9DB,#fff 70%)">
      <div class="muted">近 30 天 · 对比 ${esc(S.city)} 同品类 ${B.peer_q_n} 家同行</div>
      <div class="row" style="margin:4px 0 2px;align-items:baseline;gap:8px">
        <b style="font-size:24px">${M0(B.month_rev)}</b>
        <span class="muted">估算营业额 · 共 ${S.order} 单</span>
      </div>
      <div style="font-size:15px;font-weight:700;margin-top:8px">${hd[0]}</div>
      <div class="op-x" style="color:var(--sub);font-size:12.5px">${hd[1]}。下面 ${ops.length} 件事都做完，每月大约多赚 <span class="money">${M0(B.total_rev)}</span>（已按保守口径估算）。</div>
    </div>

    ${sg.length ? `<div class="card"><div class="h">👍 你做得好的地方</div>
      ${sg.map(s => `<div style="padding:6px 0;font-size:12.5px;border-top:1px solid #f4f4f4"><b>${s[0]}</b> <span class="muted">— ${s[1]}</span></div>`).join('')}
    </div>` : ''}

    <div class="card">
      <div class="h">💰 钱漏在哪，怎么补</div>
      <div class="muted" style="margin:-4px 0 2px">按每月能多赚多少排序，点任意一条看具体改哪道菜。</div>
      ${ops.map(oppCard).join('')}
    </div>

    <div class="pf pfbox"><b>平台视角 · 诊断依据</b><br>对标池：${esc(S.city)}·${esc(S.type)} 近30天 ≥30 单的 ${B.peer_q_n} 家（全量 ${S.peer_n} 家，中位分 ${S.peer_med}，银冠以上 ${S.peer_silver}%）。<br>
    收益 = 同国两期「做了 vs 没做」单量增速差 × 本店单量 × 笔单价，汇总 ×0.7；特价让利按现有销量×6 折差价扣除。<br>
    分档曝光中位：${Object.entries(B.expo_by).map(([k, v]) => k + ' 分 ' + v.toLocaleString()).join(' / ')}（相关性，非因果）。BD：${esc(S.bd)}。</div>

    <div class="card">
      <div class="h">🏅 平台质量分 <span class="r" onclick="go('track')">看变化 ›</span></div>
      <div class="op-x" style="color:var(--sub);font-size:12.5px;margin-bottom:10px">分数越高，平台给的曝光位和活动资源越多。${B.expo_by && B.expo_by['60-69'] && B.expo_by['40-59'] ? `60–69 分的店拿到的曝光，是 40–59 分店的 <b>${(B.expo_by['60-69'] / B.expo_by['40-59']).toFixed(1)} 倍</b>。` : ''}</div>
      <div class="row" style="gap:14px">
        <div class="ring" style="width:80px;height:80px"><svg width="80" height="80"><circle cx="40" cy="40" r="${R}" fill="none" stroke="#f0f0f0" stroke-width="8"/>
          <circle cx="40" cy="40" r="${R}" fill="none" stroke="#FED000" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C * pct} ${C}" transform="rotate(-90 40 40)"/></svg>
          <b style="font-size:20px">${t0.tot}<small>${crownOf(t0.tot, mk0)}</small></b></div>
        <div style="flex:1">${dims.map(([d, mx]) => { const v = dimAt(d, 0); return `<div style="margin-bottom:6px"><div class="row" style="font-size:12px"><span>${d}</span><span style="margin-left:auto"><b>${v}</b><span class="muted">/${mx}</span></span></div><div class="bar"><i style="width:${Math.min(100, v / mx * 100)}%"></i></div></div>`; }).join('')}</div>
      </div>
      <div class="row" style="margin-top:6px;font-size:12px;gap:10px;flex-wrap:wrap">
        <span>比上期 <b style="color:${S.score - prev.score >= 0 ? 'var(--red)' : 'var(--grn)'}">${sign(S.score - prev.score)}</b> 分</span>
        <span>${esc(S.city)} 第 <b>${S.rank}</b> / ${B.city_n.toLocaleString()} 名</span><span>超过 <b>${S.beat}%</b> 同行</span></div>
      <div class="road">
        <div class="cur"><span class="muted">现在</span><b>${t0.tot}</b><span class="muted">${crownOf(t0.tot, mk0)}</span></div>
        <div><span class="muted">今天做完</span><b>${allIn(0)}</b><span class="tag t-app">${crownOf(allIn(0), mk0 + 10)}</span></div>
        <div><span class="muted">7 天后</span><b>${allIn(2)}</b><span class="tag t-wait">${crownOf(allIn(2), mk0 + 15)}</span></div>
        <div><span class="muted">30 天后</span><b>${allIn(3)}</b><span class="muted">含 BD 帮你做的</span></div>
      </div>
      <div class="muted" style="margin-top:6px">* 拿冠级还需店铺评分 ≥ 4${S.rating ? `（当前 ${S.rating}）` : '（这项原型暂未接入）'}</div>
      <button class="btn blk" style="margin-top:10px" onclick="go('plan')">看看今天能做完哪 ${selfLost().filter(i => ph(i).p1 || ph(i).p2).length} 件 ›</button>
    </div>

    <div class="card" style="padding:0 0 4px">
      <div class="h" style="padding:12px 14px 0">16 项得分明细</div>
      <div class="tabs" style="position:static">${['全部', '营销力', '商品力', '服务力'].map(d => `<div class="${ST.dim === d ? 'on' : ''}" onclick="ST.dim='${d}';render()">${d}</div>`).join('')}</div>
      <div style="padding:0 14px">
        <div class="chips"><span class="${ST.tab === 'all' ? 'on' : ''}" onclick="ST.tab='all';render()">全部 ${flt.length} 项</span><span class="${ST.tab === 'todo' ? 'on' : ''}" onclick="ST.tab='todo';render()">还能提分 ${flt.filter(i => i.gap > 0).length} 项</span></div>
        ${sorted.map(itemRow).join('')}
      </div>
    </div>
  </div>`;
}

function allIn(stage) {   // 假设全部失分项（含BD）都落地
  let a = 0;
  IT.forEach(it => { if (it.gap <= 0) return; const p = ph(it);
    a += stage === 0 ? p.p1 : stage === 2 ? p.p1 + p.p2 : p.p1 + p.p2 + p.p3 + p.bd; });
  return Math.min(100, S.score + a);
}
function allSelf3() {
  return Math.min(100, S.score + selfLost().reduce((a, i) => { const p = ph(i); return a + p.p1 + p.p2 + p.p3; }, 0));
}
function selfPts1() {   // 今天就能涨的分（商家自助项 P1）
  return selfLost().reduce((a, i) => a + ph(i).p1, 0);
}
const ICON = {'钩子品': '🪝', '普通特价菜': '🏷', '硬菜秒杀': '⚡', '套餐': '🍱', '定额招商': '🤝', '爆品率': '🔥', '菜单排序优质率': '📑', '菜品动销率': '🍽', '门店新客': '🙋', '商责缺货': '📦', '商责错漏洒': '🥡', '食品安全': '🛡', '商责不接单': '📵', '出餐点击率': '✅', '商责出餐超时': '⏱', '高峰营业时长': '🕐'};

/* 子项一行：状态在前，动作在后，商家一眼知道「现在什么情况、要做什么」 */
function itemRow(it) {
  const [oc, on] = OWN[it.owner], st = statusOf(it), p = ph(it);
  const gain = p.p1 + p.p2 + p.p3 + p.bd;
  const o = oppOf(it.name);
  const cta = it.gap === 0 ? `<button class="btn ghost" style="padding:4px 10px;font-size:12px">看规则</button>` :
    activated(it) ? `<span class="tag ${st[0]}">${st[1]}</span>` :
      `<button class="btn" style="padding:4px 12px;font-size:12px">${it.owner === 'BD' ? '找 BD' : '去提分'}</button>`;
  const when = p.p1 ? `现在改，明天就能涨 ${p.p1} 分` : p.p2 ? `改完保持 7 天，涨 ${p.p2} 分` : p.p3 ? `改完 30 天内逐步涨 ${p.p3} 分` : '由 BD 后台处理';
  return `<div class="it" onclick="openItem('${it.name}')">
    <div class="ico" style="${it.gap === 0 ? 'background:#F0FDF4' : ''}">${ICON[it.name] || '•'}</div>
    <div class="m"><div class="n">${it.name}${it.gap ? `<span class="tag ${oc}">${on}</span>` : ''}</div>
      ${it.gap ? `<div class="d">你现在：<b style="color:var(--ink)">${esc(met(it))}</b> · 要求：${esc(tgt(it))}</div>` : '<div class="d">这一项已经拿满，保持就好</div>'}
      ${it.gap && o ? `<div class="d" style="color:#92400e">💰 补上这项，每月约多赚 ${M0(o.rev - (o.cost || 0))}</div>` : ''}
      ${it.gap ? `<div class="d" style="color:var(--red)">${when}${gain > p.p1 ? `（共 +${gain} 分）` : ''}</div>` : ''}
    </div>
    <div class="sc"><div><b>${it.got + gainNow(it)}</b><span class="muted">/${it.max} 分</span></div><div style="margin-top:4px">${cta}</div></div>
  </div>`;
}

/* ===== ③ 子项详情：为什么没拿满 → 改哪道菜 → 谁来改 → 多久涨分 ===== */
function pItem() {
  const it = BY[ST.item]; if (!it) return pDiag();
  const [oc, on] = OWN[it.owner], p = ph(it), st = statusOf(it);
  const ticket = BDST[S.key] && BDST[S.key][it.name];
  const ticketLabel = ticket && ticket.st > 0 ? STG[ticket.st] : '';
  const scoreBefore = totalAt(0).tot;
  const completionGain = ST.done[it.name] ? 0 : Math.max(0, it.gap - gainNow(it));
  const scoreAfter = Math.min(100, scoreBefore + completionGain);
  const can = it.owner !== 'BD';
  const ops = it.ops;
  const enrollOps = ops.filter(o => o.code === 'enroll' || o.code === 'sign' || o.code === 'moveup' || o.code === 'prem_up');
  const act = ops.filter(o => ['combo_build','combo_kw','combo_price','combo_sell','combo_part','boost','switch','newdish','top','newband','verify','traffic'].includes(o.code));
  const bad = ops.filter(o => ['sink','movedown','prem_down','poor','delist'].includes(o.code));
  const svc = ops.filter(o => ['hotstock','pack','prep','safe','peak','generic','stock'].includes(o.code));
  const groups = [
    ['需要你做的', enrollOps.concat(act)],
    ['给热销菜腾位置', bad],
    ['店里要注意的', svc]
  ].filter(g => g[1].length);
  const win = ['钩子品', '普通特价菜', '硬菜秒杀', '套餐', '定额招商', '爆品率', '菜单排序优质率', '菜品动销率', '门店新客', '商责缺货', '商责错漏洒', '食品安全', '商责不接单'].includes(it.name) ? '近 30 天' : '近 7 天';
  const tot = p.p1 + p.p2 + p.p3 + p.bd;

  return `
  <div class="nav"><span class="bk" onclick="go('diag')">‹</span>${it.name}<span class="rt">评分规则</span></div>
  <div class="pad" style="padding-bottom:90px">
    <div class="card">
      <div class="row"><div class="ico" style="width:44px;height:44px;font-size:22px">${ICON[it.name]}</div>
        <div style="flex:1"><div class="row"><b style="font-size:16px">${it.name}</b><span class="tag ${oc}">${on}</span></div>
          <div class="muted">属于${it.dim} · 这一项满分 ${it.max} 分</div></div>
        <div style="text-align:right"><b style="font-size:26px">${it.got + gainNow(it)}</b><span class="muted">/${it.max}</span></div></div>
      <div class="bar" style="margin-top:10px;height:8px"><i style="width:${(it.got / it.max) * 100}%"></i></div>
      <div class="row" style="margin-top:6px;font-size:12px"><span class="muted">${it.gap ? `现在得 ${it.got} 分，还差 ${it.gap} 分拿满` : '已经拿满，保持就好'}</span>${it.gap ? `<span style="margin-left:auto" class="plus">最多可提 +${it.gap} 分</span>` : ''}</div>
    </div>

    ${oppOf(it.name) ? `<div class="card" style="border:1.5px solid #FDE68A"><div class="h">💰 这一项和你的生意有什么关系</div>${oppMini(oppOf(it.name))}</div>` : ''}
    <div class="card">
      <div class="h">① 为什么没拿满</div>
      <table class="mini"><tbody>
        <tr><th style="width:30%">你现在</th><td><b style="color:var(--red)">${esc(met(it))}</b></td></tr>
        <tr><th>平台要求</th><td><b>${esc(tgt(it))}</b></td></tr>
        <tr><th>同城同品类</th><td>${it.peer_got}% 的店拿到了这项分，${it.peer_full}% 拿满</td></tr>
      </tbody></table>
      ${it.cause || isDemoPlaceholder(it.cause) ? `<div class="warn" style="margin-top:8px">原因：${esc(itemCopy(it, 'cause'))}</div>` : ''}
      ${it.name === '出餐点击率' && S.click_need ? `<div class="hint" style="margin-top:8px">你近 30 天共 <b>${S.click_total}</b> 单，其中 <b>${S.click_cnt}</b> 单点了「出餐完成」——<b>再多点 ${S.click_need} 单</b>就能到 80%。</div>` : ''}
      ${it.name === '高峰营业时长' ? `<div class="hint" style="margin-top:8px">近 7 天的饭点（午 11–14 点、晚 17–20 点），你只有 <b>${P1(B.peak)}</b> 的时间在营业；同城同品类的店一般是 <b>${P1(B.peak_med)}</b>。<br>提醒：整天休息<b>不扣分</b>，营业半天反而会扣分。</div>` : ''}
    </div>

    <div class="pf pfbox"><b>平台视角 · 引擎口径</b><br>
      责任方：<b>${({APP: '商家App自助（菜品维度活动报名）', SELF: '商家经营动作 · BD督导', BD: 'BD牵引（后台配置/菜单结构）'})[it.owner]}</b><br>
      选菜规则：${esc(RULE[it.name] || '按子项口径')}<br>
      全盘同类建议落地率：${esc(ACC_ALL[it.name] || '—')}</div>
    <div class="card">
      <div class="h">② 具体改哪几道菜 <span class="r">共 ${ops.length} 条</span></div>
      ${ops.length ? `<div class="muted" style="margin:-4px 0 4px">系统已按你店的销量和菜单位置挑好，照着做就行。每条下面的绿色小字，是系统下次自动检查的标准。</div>` : ''}
      ${groups.map(([t, arr]) => `
        <div class="lbl2" style="margin:10px 0 0">${t}（${arr.length}）</div>
        ${arr.slice(0, ST.more[it.name + t] ? 99 : 4).map(o => opCard(it, o, can)).join('')}
        ${arr.length > 4 && !ST.more[it.name + t] ? `<div class="muted" style="text-align:center;padding:8px;cursor:pointer" onclick="ST.more['${it.name + t}']=1;render()">还有 ${arr.length - 4} 条，展开 ⌄</div>` : ''}`).join('') || '<div class="muted">这一项不涉及具体菜品，按下方「谁来做」处理即可。</div>'}
      ${ops.length && it.owner === 'APP' ? `<button class="btn blk" style="margin-top:12px" onclick="go('exec')">去勾选菜品，一键报名 ›</button>` : ''}
    </div>

    <div class="card">
      <div class="h">③ 谁来做</div>
      ${can ? `<div class="row" style="padding:8px 0"><span class="tag t-${it.owner === 'APP' ? 'app' : 'self'}">${on}</span>
        <div style="flex:1;margin-left:8px;font-size:12px">${it.owner === 'APP' ? '在商家 App 里就能完成，不用等 BD。' : '在店里调整一下操作习惯即可，App 里可一键开启相关设置。'}</div>
        ${it.owner === 'APP' ? `<button class="btn" style="font-size:12px" onclick="go('exec')">现在去报名</button>` : `<button class="btn" style="font-size:12px" onclick="toggleSwitch('${it.name}')">${ST.flipped[it.name] ? '已开启' : '立即开启'}</button>`}</div>` :
        `<div class="row" style="padding:8px 0"><span class="tag t-bd">需BD协助</span>
          <div style="flex:1;margin-left:8px;font-size:12px">这项要在平台后台调整，已经自动派给你的 BD，你不用操作。</div>
          ${ticketLabel ? `<span class="tag t-wait">工单：${ticketLabel}</span>` : `<button class="btn" style="font-size:12px" onclick="msgBD('${it.name}')">发起 BD 协助</button>`}</div>
        <div style="background:#fafafa;border-radius:10px;padding:10px;margin-top:4px;font-size:12px">
          <div class="row"><b>${esc(S.bd)}</b><span class="tag t-bd" style="margin-left:6px">你的 BD</span><span style="margin-left:auto">${bdTag(it.name)}</span></div>
          <div class="muted" style="margin-top:4px">${ticketLabel ? `演示工单状态：${ticketLabel}。BD 完成后会提交快照核对，验收结果会同步到商家端。` : '点击下方按钮会创建一条本地演示工单；BD 完成后提交快照核对，验收结果会同步到商家端。'}</div>
        </div>`}
    </div>

    <div class="card">
      <div class="h">④ 预计影响与生效时间</div>
      <div class="demo-impact"><b>演示总分</b><span>${scoreBefore}</span><span>→</span><b>${scoreAfter}</b><span class="plus">本项完成后 +${completionGain} 分</span>
        <small>模拟估算，不代表真实评分承诺；实际以规则、快照和评分周期为准。</small></div>
      <div style="font-size:12.5px;line-height:1.7">${esc(p.eta)}。<br><span class="muted">${p.bd ? '本项以 BD 处理后的演示快照验收；实际得分以更新规则快照为准。' : `这一项按${win}的数据算，分数可能分阶段到账。`}</span></div>
      <div class="tl" style="margin-top:10px">
        <div class="${activated(it) ? 'ok' : 'now'}"><b>现在</b> — ${activated(it) ? '已提交，等待生效' : '还没开始'}</div>
        ${p.bd ? `<div class="${ST.done[it.name] ? 'ok' : ''}"><b>BD 处理后</b> — 更新演示快照，最多核验 +${p.bd} 分</div>` : `<div class="${ST.done[it.name] ? 'ok' : ''}"><b>明天</b> — ${p.p1 ? `预计 +${p.p1} 分` : '系统检查设置是否生效'}</div>`}
        ${!p.bd && p.p2 ? `<div><b>7 天后</b> — 再 +${p.p2} 分</div>` : ''}
        <div><b>${p.bd ? '验收后' : '30 天内'}</b> — 累计 +${tot} 分</div>
      </div>
      ${it.owner === 'BD' ? '' : `<button class="btn ghost blk" style="margin-top:10px;font-size:13px" onclick="simulateCompletion('${it.name}')">仅演示：模拟该项达标</button>`}
    </div>
  </div>`;
}
function opCard(it, o, can) {
  const k = it.name + '|' + o.code + '|' + o.dish;
  const on = !!ST.sel[k];
  const live = ['enroll', 'sign', 'combo_build', 'prem_up', 'moveup'].includes(o.code);
  return `<div class="op">
    <div class="row" style="align-items:flex-start">
      ${live && can ? `<div class="chk ${on ? 'on' : ''}" onclick="event.stopPropagation();ST.sel['${k}']=!ST.sel['${k}'];render()">${on ? '✓' : ''}</div>` : `<div style="width:20px;text-align:center;color:#ccc">•</div>`}
      <div style="flex:1;min-width:0">
        <div class="t">${esc(o.dish || it.name)}</div>
        <div class="x">${esc(isDemoPlaceholder(o.todo) ? itemCopy(it, 'action') : o.todo)}</div>
        ${o.price ? `<div class="price" style="margin-top:4px">${o.code === 'enroll' ? `<s>${money(o.price)}</s> → <b>${money(o.price * (parseFloat(o.a) / 10 || 0.4))}</b> · ` : `<span class="muted">${money(o.price)} · </span>`}<span class="muted">近30天卖了 ${o.sale ?? 0} 单 · 现在排菜单第 ${o.pos} 位</span></div>` : ''}
        ${o.note ? `<div class="x" style="color:#92400e">${esc(o.note)}</div>` : ''}
        <div class="ck">✓ 检查标准：${esc(isDemoPlaceholder(o.check) ? itemCopy(it, 'check') : o.check)}</div>
      </div>
    </div></div>`;
}
function toggleSwitch(name) {
  ST.flipped[name] = !ST.flipped[name];
  toast(ST.flipped[name] ? '已开启，明天生效' : '已关闭');
  render();
}
function msgBD(name) {
  const items = name === '全部' ? bdLost().map(it => it.name) : [name];
  const created = [];
  items.forEach(item => {
    ST.sent = ST.sent || {};
    ST.sent[item] = true;
    if (!bdDo(S.key, item).st) {
      bdSet(S.key, item, 1, '商家发起演示协助');
      created.push(item);
    }
  });
  toast(created.length ? `已创建 ${created.length} 条本地演示工单，切换到 BD 视角可查看` : '该事项已有演示工单，可切换到 BD 视角查看进度');
  notifyDemoState();
  render();
}
function simulateCompletion(name) {
  const it = BY[name];
  if (!it) return;
  const before = totalAt(0).tot;
  ST.done[name] = true;
  const after = totalAt(0).tot;
  toast(`仅演示：${name} 已模拟达标，总分 ${before} → ${after}`);
  notifyDemoState();
  render();
}

/* ===== ④ 提分计划（一键提分工作台） ===== */
/* 计划页一句话「具体做什么」：站在商家角度写动作，不复述评分规则 */
const DO = {
  '钩子品': '挑 1 道 A$3–15 的菜，在 App 里报名 4 折以下的引流价',
  '硬菜秒杀': '挑 1 道 A$15 以上的招牌菜，在 App 里报名 4 折以下的秒杀',
  '普通特价菜': '在 App 里给 1 道常点的菜设个特价',
  '套餐': '在 App 里上架 1 个套餐，比如主食 + 饮品',
  '门店新客': '报名新客立减，让第一次来的客人更愿意下单',
  '商责缺货': '开店前查一遍库存，卖完的菜马上在 App 里点「售罄」',
  '商责不接单': '打开自动接单；忙不过来或打烊时，在 App 里点「暂停营业」',
  '出餐点击率': '每单做好后，在 App 或商米机上点一下「出餐完成」',
  '商责出餐超时': '高峰前把半成品备好；出餐慢的菜，可以把备餐时间调长一点',
  '高峰营业时长': '午市 11–14 点、晚市 17–20 点保持营业；要休息就整天休，别只开半天',
  '商责错漏洒': '打包时对一遍小票，汤水类加封口贴',
  '食品安全': '确认食安资质在有效期内，及时处理食安相关的差评'
};
function pPlan() {
  const self = selfLost(), bd = bdLost();
  const p1 = self.reduce((a, i) => a + ph(i).p1, 0), p2 = self.reduce((a, i) => a + ph(i).p2, 0), p3 = self.reduce((a, i) => a + ph(i).p3, 0);
  const bdp = bd.reduce((a, i) => a + i.gap, 0);
  const t0 = totalAt(0).tot;
  const selfNow = self.filter(i => !activated(i)).length;
  return `
  <div class="nav"><span class="bk" onclick="go('diag')">‹</span>提分计划<span class="rt">${S.dt}</span></div>
  <div class="pad" style="padding-bottom:90px">
    <div class="card" style="background:linear-gradient(135deg,#FFF9DB,#FFFDF5);border:1px solid #FDE68A">
      <div class="h">全部做完，每月多赚 <span class="money">${M0(B.total_rev)}</span></div>
      <div class="muted" style="margin:-4px 0 8px">质量分是顺带的结果，大致会这样变：</div>
      <div class="road" style="margin-top:0">
        <div class="cur"><span class="muted">现在</span><b>${t0}</b><span class="muted">${crownOf(t0, dimAt('营销力',0))}</span></div>
        <div><span class="muted">今天做完</span><b>${Math.min(100, t0 + p1)}</b><span class="tag ${t0 + p1 >= 60 ? 't-app' : 't-no'}">${t0 + p1 >= 60 ? '达到银冠线' : '还差 ' + (60 - t0 - p1) + ' 分'}</span></div>
        <div><span class="muted">7 天后</span><b>${Math.min(100, t0 + p1 + p2)}</b></div>
        <div><span class="muted">30 天内</span><b>${Math.min(100, t0 + p1 + p2 + p3)}</b></div>
      </div>
      <div class="muted" style="margin-top:6px">另有 ${bd.length} 项（共 +${bdp} 分）由 BD 负责，你不用动手。</div>
    </div>

    <div class="card">
      <div class="h">你自己能做的 <span class="r">${self.length} 项 · 共 +${p1 + p2 + p3} 分</span></div>
      <div class="muted" style="margin:-4px 0 4px">${selfNow ? `还有 ${selfNow} 项没开始，做完最快明天就能看到分涨。` : '全部已提交，等系统核对就好。'}</div>
      ${self.map(it => {
        const p = ph(it), act = activated(it), o = oppOf(it.name);
        return `<div class="it" style="align-items:flex-start" onclick="openItem('${it.name}')">
          <div class="ico" style="${act ? 'background:#F0FDF4' : ''}">${act ? '✓' : ICON[it.name]}</div>
          <div class="m"><div class="n">${it.name}<span class="tag ${OWN[it.owner][0]}">${OWN[it.owner][1]}</span></div>
            ${o ? `<div class="d" style="color:#92400e">💰 补上这项，每月约多赚 ${M0(o.rev - (o.cost || 0))}</div>` : ''}
            <div class="d">${esc(DO[it.name] || tgt(it))}</div>
            <div class="d" style="color:var(--red)">${[p.p1 ? `今天改，明天 +${p.p1} 分` : '', p.p2 ? `保持 7 天再 +${p.p2} 分` : '', p.p3 ? `30 天内再 +${p.p3} 分` : ''].filter(Boolean).join(' · ')}</div>
          </div>
          <div class="sc">${act ? `<span class="tag t-wait">已提交</span>` : it.owner === 'APP' ? `<button class="btn" style="padding:4px 10px;font-size:12px" onclick="event.stopPropagation();go('exec')">去报名</button>` : `<button class="btn" style="padding:4px 10px;font-size:12px" onclick="event.stopPropagation();toggleSwitch('${it.name}')">一键开启</button>`}</div>
        </div>`;
      }).join('')}
      ${self.length ? `<button class="btn blk dark" style="margin-top:10px" onclick="doAllSelf()">一键开启全部店内设置（${self.filter(i => i.owner === 'SELF' && !activated(i)).length} 项）</button>` : '<div class="muted">自助项已全部提交 ✅</div>'}
    </div>

    <div class="pf pfbox"><b>平台视角 · BD 工单</b><br>
      BD：<b>${esc(S.bd)}</b> · 自动派单 ${bdLost().length} 项（+${bdLost().reduce((a, i) => a + i.gap, 0)} 分）<br>
      SLA 2 个工作日；T+7 复核，未完成升级城市经理；商家自助项 7 天未提交转 BD 电话触达</div>
    <div class="card">
      <div class="h">BD 帮你做的 <span class="r">${bd.length} 项 · +${bdp} 分</span></div>
      <div class="row" style="background:#EFF6FF;border-radius:10px;padding:10px;margin-bottom:8px;font-size:12.5px;line-height:1.6">
        <div style="flex:1">这几项要在平台后台调，已经派给 <b>${esc(S.bd)}</b>，1–2 个工作日处理。<br><span class="muted">等不及也可以自己调：商品管理 → 菜品排序。</span></div>
      </div>
      ${bd.map(it => `<div class="it" onclick="openItem('${it.name}')">
        <div class="ico" style="background:#EFF6FF">${ICON[it.name]}</div>
        <div class="m"><div class="n">${it.name}${bdTag(it.name)}</div>
          <div class="d">你现在：${esc(met(it))} · 要求：${esc(tgt(it))}</div>
          <div class="d" style="color:var(--blu)">处理完 +${it.gap} 分</div></div>
        <div class="sc"><button class="btn ghost" style="padding:4px 10px;font-size:12px" onclick="event.stopPropagation();openItem('${it.name}')">看怎么改</button></div></div>`).join('')}
      <button class="btn ghost blk" style="margin-top:10px" onclick="msgBD('全部')">把清单发给 BD ›</button>
    </div>
  </div>`;
}
function doAllSelf() {
  selfLost().forEach(it => { if (it.owner === 'SELF') ST.flipped[it.name] = true; });
  toast('已开启 ' + selfLost().filter(i => i.owner === 'SELF').length + ' 项店内设置，明天生效');
  render();
}

/* 商家端读取 BD 工单状态（BD 视角里的动作会同步到这里） */
function bdTag(n) {
  const t = (BDST[S.key] || {})[n];
  if (!t || !t.st) return '<span class="tag t-bd">BD 还没接单</span>';
  const map = {1: 'BD 已派单', 2: 'BD 处理中', 3: 'BD 已提交，待系统核对', 4: 'BD 已验收通过', 5: 'BD 已驳回，待重做'};
  return `<span class="tag ${t.st === 4 ? 't-done' : t.st === 5 ? 't-red' : 't-wait'}">${map[t.st] || STG[t.st]}</span>`;
}

/* ===== ⑤ 一键报名（升级「推荐报名钩子菜品」页） ===== */
function pExec() {
  const sp = ['钩子品', '硬菜秒杀', '普通特价菜'].map(n => BY[n]).filter(it => it && it.gap > 0);
  let cnt = 0, gain = 0;
  sp.forEach(it => { const n = pickedOps(it).filter(o => o.code === 'enroll').length; cnt += n; if (n && !ST.enrolled[it.name]) gain += ph(it).p1; });
  return `
  <div class="nav"><span class="bk" onclick="go(ST.back||'plan')">‹</span>一键报名特价菜</div>
  <div class="pad" style="padding-bottom:110px">
    <div class="hint" style="line-height:1.7">第一次来的客人，往往先点一道便宜的试试。<br>下面这几道菜是按合成销量挑选的示例，<b>折扣已经填好，勾选后点底部按钮即可体验报名流程</b>。<br><span class="muted">配套品已按演示规则排除。</span></div>
    ${sp.map(it => {
      const ops = it.ops.filter(o => o.code === 'enroll');
      const top = it.ops.find(o => o.code === 'top');
      return `<div class="card" style="margin-top:10px">
        <div class="h">${ICON[it.name]} ${it.name}<span class="tag t-app">商家可自助</span>${ST.enrolled[it.name] ? '<span class="tag t-done">已报名</span>' : ''}<span class="r plus">+${it.gap}</span></div>
        <div class="muted" style="margin-bottom:6px">${it.name === '钩子品' ? `适合原价 ${CUR}3–${CUR}15 的小份菜` : `适合原价 ${CUR}15 以上的招牌菜`} · 打 4 折 · 报名明天 +5 分，30 天内卖满 3 单再 +5 分</div>
        ${ops.map(o => {
          const k = it.name + '|' + o.code + '|' + o.dish, on = !!ST.sel[k];
          const np = o.price * (parseFloat(o.a) / 10 || 0.4);
          return `<div class="row" style="padding:10px 0;border-top:1px solid #f2f2f2">
            <div class="chk ${on ? 'on' : ''}" onclick="ST.sel['${k}']=!ST.sel['${k}'];render()">${on ? '✓' : ''}</div>
            <div style="width:52px;height:52px;border-radius:8px;background:#f3f3f3;display:flex;align-items:center;justify-content:center;font-size:22px">🍽</div>
            <div style="flex:1;min-width:0"><div style="font-weight:600">${esc(o.dish)}</div>
              <div class="muted">近30天卖了 ${o.sale} 单（全店第 ${B.rk[o.dish] || '—'}）· 现在排菜单第 ${o.pos} 位</div>
              <div class="price"><s>${money(o.price)}</s> → <b>${money(np)}</b> <span class="tag t-red">${o.a}</span></div></div>
          </div>
          <div style="font-size:11px;background:#FFFBEA;border-radius:8px;padding:6px 8px;margin-bottom:4px">
            ☑ 报名时同时挪到菜单前 3 位——现在排第 ${o.pos} 位，客人很难翻到
          </div>`;
        }).join('')}
      </div>`;
    }).join('')}
    <div class="card"><div class="muted" style="font-size:11px;line-height:1.7">
      <b style="color:var(--ink);font-size:12px">为什么推荐这几道？</b><br>
      ${sp.map(it => { const e = it.ops.find(o => o.code === 'enroll'); return e ? `· ${esc(short(e.dish))}：${money(e.price)}，销量第 ${B.rk[e.dish] || '—'}${it.name === '钩子品' ? '，价格低、适合加购，新客愿意先试' : '，是店里的招牌，打折后最能吸引人'}<br>` : ''; }).join('')}
      · 它们现在排在菜单第 ${sp.map(it => (it.ops.find(o => o.code === 'enroll') || {}).pos).filter(Boolean).join(' / ')} 位，客人翻不到，所以报名时要一起挪到前面<br>
      · 要让利多少：按现在的销量算，每月大约 ${M0((B.opps.find(c => c.k === 'hook') || {}).cost || 0)}<br>· 值不值：同国上了特价菜的店，单量平均涨了 ${P0(B.coh.sp.g1)}</div></div>
  </div>
  <div style="position:absolute;left:0;right:0;bottom:0;background:#fff;padding:10px 14px 22px;border-top:1px solid #eee;z-index:5">
    <div class="row" style="margin-bottom:8px;font-size:12px"><span>已选 <b>${cnt}</b> 道菜</span><span style="margin-left:auto">${cnt ? `报名后明天 <b class="plus">+${gain}</b> 分，卖满 3 单再 <b class="plus">+${gain}</b> 分` : '先勾选上面的菜品'}</span></div>
    <button class="btn blk" ${cnt ? '' : 'disabled'} onclick="submitEnroll()">确认报名（折扣明天 0 点生效）</button>
  </div>`;
}
function submitEnroll() {
  const names = [];
  ['钩子品', '硬菜秒杀', '普通特价菜'].forEach(n => { const it = BY[n]; if (it && pickedOps(it).some(o => o.code === 'enroll')) { ST.enrolled[n] = true; names.push(n); } });
  const g = names.reduce((a, n) => a + ph(BY[n]).p1, 0);
  showSheet(`<div style="text-align:center;padding:10px 0">
    <div style="font-size:42px">🎉</div><b style="font-size:17px">报名成功</b>
    <div class="muted" style="margin:6px 0 12px">${names.join('、')} 已提交，折扣明天 0 点上线</div>
    <div class="road" style="text-align:left">
      <div><span class="muted">报名前</span><b>${S.score}</b></div>
      <div class="cur"><span class="muted">明天预计</span><b>${totalAt(0).tot}</b><span class="plus">+${g}</span></div>
      <div><span class="muted">卖满 3 单后</span><b>${totalAt(0).tot + g}</b></div>
    </div>
    <div class="hint" style="margin-top:12px;text-align:left">接下来系统会帮你盯着：<br>· 每天告诉你活动菜卖了几单、还差几单到 3 单<br>· 如果 7 天还没卖出 1 单，会提醒你换一道菜或加个推广位</div>
    <button class="btn blk" style="margin-top:12px" onclick="hideSheet();go('track')">去看效果追踪</button>
    <button class="btn ghost blk" style="margin-top:8px" onclick="hideSheet();go('plan')">继续做下一件事</button></div>`);
}

/* ===== ⑥ 分数变化追踪 ===== */
function pTrack() {
  const H = S.hist, t0 = totalAt(0), t3 = totalAt(3);
  const pts = H.map(h => h.score).concat([t0.tot]);
  const labels = H.map(h => h.dt.slice(5)).concat(['明天预计']);
  const W = 320, Hh = 110, mx = Math.max(80, ...pts), mn = Math.min(30, ...pts);
  const X = i => 20 + i * (W - 40) / (pts.length - 1), Y = v => Hh - 18 - (v - mn) / (mx - mn) * (Hh - 34);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' ');
  const acc = S.acc, done = acc.filter(a => a.st === 1), part = acc.filter(a => a.st === 2), none = acc.filter(a => a.st === 0);
  const prev = PREV(), cur = H[H.length - 1];
  const chg = IT.map(it => ({it, d: cur.items[it.name] - prev.items[it.name]})).filter(x => x.d !== 0);
  return `
  <div class="nav"><span class="bk" onclick="go('diag')">‹</span>效果追踪</div>
  <div class="pad" style="padding-bottom:40px">
    <div class="card">
      <div class="h">近 30 天单量 <span class="r">每周更新</span></div><div class="muted" style="margin:-4px 0 6px">先看生意有没有变好，再看分。</div>
      <div class="row" style="gap:6px">${B.hist_orders.map((v, i) => `<div style="flex:1;background:#fafafa;border-radius:8px;padding:8px;text-align:center"><b style="font-size:16px">${v}</b><div class="muted">截至 ${H[i] ? H[i].dt.slice(5) : ''}</div></div>`).join('')}</div>
    </div>
    <div class="card">
      <div class="h">质量分走势</div>
      <svg width="${W}" height="${Hh}" style="display:block">
        <line x1="20" x2="${W - 20}" y1="${Y(60)}" y2="${Y(60)}" stroke="#d4d4d4" stroke-dasharray="3 3"/><text x="${W - 20}" y="${Y(60) - 3}" font-size="9" fill="#999" text-anchor="end">银冠 60</text>
        <line x1="20" x2="${W - 20}" y1="${Y(70)}" y2="${Y(70)}" stroke="#F59E0B" stroke-dasharray="3 3"/><text x="${W - 20}" y="${Y(70) - 3}" font-size="9" fill="#d97706" text-anchor="end">金冠 70</text>
        <path d="${line}" fill="none" stroke="#1a1a1a" stroke-width="2"/>
        ${pts.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="${i === pts.length - 1 ? 5 : 3.5}" fill="${i === pts.length - 1 ? '#FED000' : '#1a1a1a'}" stroke="#1a1a1a"/><text x="${X(i)}" y="${Y(v) - 8}" font-size="11" text-anchor="middle" font-weight="600">${v}</text><text x="${X(i)}" y="${Hh - 2}" font-size="9" fill="#999" text-anchor="middle">${labels[i]}</text>`).join('')}
      </svg>
      ${t0.add ? `<div class="hint" style="margin-top:6px">你刚做的改动，预计明天 <b class="plus">+${t0.add}</b> 分；30 天后能到 <b>${t3.tot}</b> 分。</div>` : `<div class="muted" style="margin-top:6px">${prev.dt.slice(5)} 到 ${cur.dt.slice(5)}，质量分 ${cur.score - prev.score > 0 ? '涨了 ' + (cur.score - prev.score) : cur.score - prev.score < 0 ? '降了 ' + (prev.score - cur.score) : '没变，'} 分</div>`}
    </div>

    <div class="card">
      <div class="h">这一期哪些项变了</div>
      ${chg.length ? chg.map(x => `<div class="row" style="padding:6px 0;border-top:1px solid #f4f4f4;font-size:13px"><span>${ICON[x.it.name]} ${x.it.name}</span>
        <span style="margin-left:auto" class="muted">${prev.items[x.it.name]} → ${cur.items[x.it.name]}</span>
        <b style="width:36px;text-align:right;color:${x.d > 0 ? 'var(--red)' : 'var(--grn)'}">${sign(x.d)}</b></div>`).join('') : '<div class="muted">各项得分和上期一样。</div>'}
    </div>

    <div class="card">
      <div class="h">上次给你的建议，做了吗？ <span class="r">共 ${acc.length} 条</span></div><div class="muted" style="margin:-4px 0 8px">系统对比了前后两次的菜单，自动判断每条建议有没有落实，不用你手动打卡。</div>
      <div class="row" style="gap:6px;margin-bottom:8px">
        <div style="flex:1;background:#F0FDF4;border-radius:8px;padding:8px;text-align:center"><b style="font-size:18px;color:var(--grn)">${done.length}</b><div class="muted">已完成</div></div>
        <div style="flex:1;background:#FFFBEB;border-radius:8px;padding:8px;text-align:center"><b style="font-size:18px;color:#b45309">${part.length}</b><div class="muted">做了一部分</div></div>
        <div style="flex:1;background:#f6f6f6;border-radius:8px;padding:8px;text-align:center"><b style="font-size:18px">${none.length}</b><div class="muted">还没做</div></div>
      </div>
      ${(() => { const nd = [...new Set(none.map(a => a.item))].map(n => BY[n]).filter(i => i && i.gap > 0 && !activated(i)).sort((a, b) => b.gap - a.gap).slice(0, 2); return nd.length ? `<div class="warn" style="margin-bottom:8px;line-height:1.6">最值得先补的：<b>${nd.map(i => i.name).join('、')}</b>${oppOf(nd[0].name) ? `，做完每月约多赚 ${M0(oppOf(nd[0].name).rev - (oppOf(nd[0].name).cost || 0))}` : ''}。<span style="text-decoration:underline;cursor:pointer" onclick="go('plan')">去做 ›</span></div>` : ''; })()}
      <table class="mini"><thead><tr><th>建议</th><th>菜品</th><th>核对结果</th></tr></thead><tbody>
      ${[...done, ...part, ...none.slice(0, 6)].map(a => `<tr><td style="white-space:nowrap">${esc(a.cn)}</td><td style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.dish)}</td>
        <td><span class="tag ${a.st === 1 ? 't-done' : a.st === 2 ? 't-wait' : 't-no'}">${a.st === 1 ? '已完成' : a.st === 2 ? '部分' : '没做'}</span> <span class="muted" style="font-size:11px">${esc(a.msg)}</span></td></tr>`).join('')}
      </tbody></table>
      <div class="muted" style="margin-top:6px;font-size:11px">建议于 ${PREV().dt.slice(5)} 给出，${S.psnap.slice(5)} 系统自动核对${none.length > 6 ? `；还有 ${none.length - 6} 条没做的未列出` : ''}</div>
    </div>

    <div class="pf pfbox"><b>平台视角 · 建议落地率</b>：报名特价 0.06% · 热销上移 1.1% · 下架0销量 6.4%<br>App 内报名几乎不转化，是本次改版的核心验证指标</div>
  </div>`;
}

/* ===== ⑦ BD 视角：门店池 → 单店整改 → 验收闭环 ===== */
const BP = window.__BD__;
const BST = {k: 'all', q: '', sort: 'rev'};   // BD 页筛选状态
const STG = ['待派单', '已派单', '处理中', '待验收', '已通过', '已驳回'];
const WHO = {APP: '商家自助', SELF: '店内动作', BD: 'BD 牵引'};
const NEAR = s => s.score < 60 && 60 - s.score <= 10 && s.score + s.app_gap + s.bd_gap >= 60;

function bdDo(key, item) {                       // 取工单状态
  const s = BDST[key] || (BDST[key] = {});
  return s[item] || (s[item] = {st: 0, ck: {}, log: []});
}
function bdSet(key, item, st, note) {
  const t = bdDo(key, item);
  t.st = st; t.log.push({st, ts: '今天', note: note || ''});
  if (st === 4 && MEM[key]) MEM[key].done = Object.assign({}, MEM[key].done, {[item]: true});
  return t;
}
/* 按快照核对该子项上期建议是否都落地 */
function bdVerify(sh, item) {
  const acc = (sh.acc && sh.acc.undone) ? sh.acc : {n: 0, done: 0, undone: []};
  const ticket = BDST[sh.key] && BDST[sh.key][item];
  if (ticket && ticket.log.some(entry => entry.note === '演示整改快照已更新')) {
    return {ok: true, left: [], done: acc.done, simulated: true};
  }
  const own = acc.undone.filter(u => u.item === item);
  return {ok: own.length === 0, left: own, done: acc.done};
}
function bdCount(st) {                            // 全池某状态工单数
  let n = 0;
  BP.shops.forEach(s => Object.values(BDST[s.key] || {}).forEach(t => { if (t.st === st) n++; }));
  return n;
}
function bdShops() {
  let a = BP.shops.filter(s => !BST.q || (s.name + s.city + s.cat).toLowerCase().includes(BST.q.toLowerCase()));
  if (BST.k === 'risk') a = a.filter(s => s.score < 45);
  if (BST.k === 'near') a = a.filter(NEAR);
  if (BST.k === 'gap') a = a.filter(s => s.bd_gap > 0);
  if (BST.k === 'stuck') a = a.filter(s => s.acc.done === 0 && s.acc.n >= 2);
  if (BST.sort === 'rev') a.sort((x, y) => y.rev - x.rev);
  if (BST.sort === 'score') a.sort((x, y) => x.score - y.score);
  if (BST.sort === 'order') a.sort((x, y) => y.order - x.order);
  if (BST.sort === 'cm3') { const G = window.__BDDIAG__, c = k => ((G && G.fin.shops[k] || {})[G && G.fin.full] || [0, 0])[1]; a.sort((x, y) => c(y.key) - c(x.key)); }
  return a;
}

/* ---------- BD 考核指标条：订单 · CM3（最近完整月，对比上月与同城） ---------- */
function bdKpiStrip() {
  if (!window.__BDDIAG__) return '';
  const G = window.__BDDIAG__, F = G.fin, a = F.months.find(x => x.m === F.full), p = F.months.find(x => x.m === F.prev);
  const ch = (x, y) => { const r = x / y - 1; return `<span style="color:${r >= 0 ? 'var(--red)' : 'var(--grn)'}">${r >= 0 ? '▲' : '▼'}${Math.abs(r * 100).toFixed(1)}%</span>`; };
  const pp = (a.rate - F.bench.city) * 100;
  return `<div style="margin-top:10px;border-top:1px dashed #c7d2fe;padding-top:8px">
    <div class="muted" style="font-size:11px;margin-bottom:4px">📊 我的考核 · ${F.full}（${F.mtd} 残期不比）</div>
    <div class="kv">
      <div><span class="muted">订单</span><b>${a.ord.toLocaleString()}</b><span class="muted">环比 ${ch(a.ord, p.ord)}</span></div>
      <div><span class="muted">CM3</span><b>${G.cur}${Math.round(a.cm3).toLocaleString()}</b><span class="muted">环比 ${ch(a.cm3, p.cm3)}</span></div>
      <div><span class="muted">CM3 率</span><b>${(a.rate * 100).toFixed(2)}%</b><span class="muted">比同城 <span style="color:${pp >= 0 ? 'var(--red)' : 'var(--grn)'}">${pp >= 0 ? '+' : ''}${pp.toFixed(1)}pp</span></span></div>
      <div><span class="muted">CM3 为负的店</span><b style="color:var(--grn)">${F.neg} 家</b><span class="muted">合计 ${G.cur}${F.neg_cm3.toLocaleString()}</span></div>
    </div></div>`;
}
/* ---------- BD 首页：我的门店池 ---------- */
function pBdHome() {
  const t = BP.total, list = bdShops().slice(0, 8);
  const near = BP.shops.filter(NEAR).length;
  const stuck = BP.shops.filter(s => s.acc.done === 0 && s.acc.n >= 2).length;
  const cur = BP.shops[0].cur;
  const k = v => cur + (v / 1000).toFixed(1) + 'k';
  return `
  <div class="nav"><span class="bk" style="visibility:hidden">‹</span>BD 工作台<span class="rt">${BP.dt}</span></div>
  <div class="pad" style="padding-bottom:80px">
    <div class="card" style="background:linear-gradient(135deg,#EEF2FF,#fff 70%)">
      <div class="row"><b style="font-size:15px">${esc(BP.bd)}</b><span class="tag t-bd" style="margin-left:6px">BD</span><span style="margin-left:auto" class="muted">负责 ${t.n} 家门店</span></div>
      <div class="kv" style="margin-top:8px">
        <div><span class="muted">已到银冠及以上</span><b>${t.silver} 家</b><span class="muted">其中金冠 ${t.gold} 家</span></div>
        <div><span class="muted">需要整改的失分项</span><b>${t.issues} 个</b><span class="muted">平均 ${(t.issues / t.n).toFixed(1)} 个/店</span></div>
        <div><span class="muted">整改后每月可增流水</span><b>${k(t.rev)}</b><span class="muted">保守估算</span></div>
        <div><span class="muted">上期建议落地率</span><b>${(t.acc_done / t.acc_n * 100).toFixed(1)}%</b><span class="muted">${t.acc_done}/${t.acc_n} 条</span></div>
      </div>
      ${bdKpiStrip()}
      <div class="op-x" style="margin-top:8px;color:#3730a3">质量分卡片只看 ${t.n} 家近 30 天 ≥30 单的门店；订单 / CM3 按名下全部 ${BG ? BG.kpi.n : t.n} 家统计。右侧「BD 维度整体诊断」看完整分析。</div>
    </div>

    <div class="card">
      <div class="h">🎯 今天先抓这三件</div>
      <div class="muted" style="margin:-4px 0 2px">按「升冠的确定性」和「能多赚的钱」自动排好。</div>
      ${bdTodo().map((x, i) => `<div class="row" style="padding:10px 0;border-top:${i ? '1px solid #f4f4f4' : '0'};align-items:flex-start;cursor:pointer" onclick="${x.go}">
        <b style="width:18px;color:#4f46e5;font-size:14px">${i + 1}</b>
        <div style="flex:1;min-width:0"><div style="font-weight:600;font-size:13px">${x.t}</div><div class="op-x" style="margin-top:2px">${x.d}</div></div>
        <span class="btn ghost" style="padding:4px 10px;font-size:12px;flex:none">去处理</span></div>`).join('')}
    </div>

    <div class="card">
      <div class="h">失分项 × 责任方 <span class="r">全池合计</span></div>
      <div class="muted" style="margin:-4px 0 6px">哪些分只能靠你拿，哪些该让商家自己动手。</div>
      <table class="mini"><thead><tr><th>子项</th><th>责任</th><th>涉及店</th><th>丢分</th></tr></thead><tbody>
        ${BP.by_item.slice(0, 8).map(b => `<tr><td>${ICON[b.item] || ''} ${b.item}</td>
          <td><span class="tag ${b.owner === 'APP' ? 't-app' : b.owner === 'SELF' ? 't-self' : 't-bd'}">${b.owner_cn}</span></td>
          <td>${b.shops} 家</td><td><b>${Math.round(b.gap)}</b></td></tr>`).join('')}
      </tbody></table>
      <div class="warn" style="margin-top:8px;background:#EEF2FF;color:#3730a3">商家自己就能做的有 <b>${BP.by_item.filter(b => b.owner !== 'BD').reduce((a, b) => a + b.shops, 0)} 店次</b>，这些交给商家端自助；你只需要盯「BD 牵引」那 ${BP.by_item.filter(b => b.owner === 'BD').length} 项。</div>
    </div>

    <div class="card">
      <div class="h">门店池 <span class="r" onclick="BST.k='all';BST.q='';BST.sort='rev';go('bdshop')">全部 ${t.n} 家 ›</span></div>
      <div class="muted" style="margin:-4px 0 0">默认按「整改后能多赚多少」排序，钱最多的排最前。</div>
      <div class="chips"><span class="${BST.k === 'all' ? 'on' : ''}" onclick="BST.k='all';render()">全部</span>
        <span class="${BST.k === 'near' ? 'on' : ''}" onclick="BST.k='near';render()">差 ≤10 分升银冠 ${near}</span>
        <span class="${BST.k === 'risk' ? 'on' : ''}" onclick="BST.k='risk';render()">45 分以下</span>
        <span class="${BST.k === 'stuck' ? 'on' : ''}" onclick="BST.k='stuck';render()">商家一直没动 ${stuck}</span></div>
      ${list.map(bdRow).join('')}
      <button class="btn ghost blk" style="margin-top:8px" onclick="go('bdshop')">看全部门店和工单 ›</button>
    </div>
  </div>
  ${bdTab('bhome')}`;
}
function bdTodo() {                               // 动态生成 BD 待办
  const near = BP.shops.filter(NEAR).sort((a, b) => (60 - a.score) - (60 - b.score));
  const stuck = BP.shops.filter(s => s.acc.done === 0 && s.acc.n >= 2).sort((a, b) => b.rev - a.rev);
  const big = [...BP.shops].sort((a, b) => b.rev - a.rev)[0];
  const o = [];
  if (near.length) o.push({t: `${near.length} 家只差一点就能升银冠`, d: `最接近的是「${near[0].name.slice(0, 12)}」，现在 ${near[0].score} 分，补 ${60 - near[0].score} 分就达标；其中 ${near[0].bd_gap} 分要你来拿。`, go: `BST.k='near';go('bdshop')`});
  if (big) o.push({t: `流水最大的一家：${big.name.slice(0, 12)}`, d: `整改后每月可增 ${big.cur}${big.rev.toLocaleString()}，近30天 ${big.order} 单。建议优先排一次上门。`, go: `openBd('${big.key}')`});
  if (stuck.length) o.push({t: `${stuck.length} 家的建议一直没落地`, d: `这些店上期的建议一条都没做。全池 ${BP.total.acc_n} 条也才完成 ${BP.total.acc_done} 条，建议先电话催一轮。`, go: `BST.k='stuck';go('bdshop')`});
  return o.slice(0, 3);
}
function bdRow(s) {
  const d = s.hist.length > 1 ? s.score - s.hist[s.hist.length - 2].score : 0;
  const todo = (BDST[s.key] || {});
  const open = Object.values(todo).filter(t => t.st > 0 && t.st < 4).length;
  const near = NEAR(s);
  return `<div class="it" onclick="openBd('${s.key}')">
    <div class="ico" style="background:${s.score >= 60 ? '#F0FDF4' : s.score < 45 ? '#FEF2F2' : '#FFF6CC'}">${s.score}</div>
    <div class="m"><div class="n" style="font-size:13px">${esc(s.name.slice(0, 16))}</div>
      <div class="d">${esc(s.city)} · ${esc(s.cat)} · 近30天 ${s.order} 单 · ${s.crown}</div>${bdFinLine(s.key, s.cur)}
      <div class="d" style="color:${s.rev > 0 ? '#92400e' : 'var(--mute)'}">${s.rev > 0 ? `💰 整改后每月多赚 ${s.cur}${s.rev.toLocaleString()}` : '暂无测算得的增项'} · 差 ${s.n_issue} 项达标</div>
      ${near ? `<div class="d" style="color:#4f46e5">再补 ${60 - s.score} 分即可升银冠</div>` : ''}</div>
    <div class="sc">${d ? `<b style="color:${d > 0 ? 'var(--red)' : 'var(--grn)'}">${d > 0 ? '+' : ''}${d} 分</b>
      <div class="muted" style="font-size:10px">较上期</div>` : '<div class="muted" style="font-size:11px">与上期持平</div>'}
      ${open ? `<div><span class="tag t-wait">${open} 单在办</span></div>` : ''}</div>
  </div>`;
}
function bdFinLine(k, cur) {
  const G = window.__BDDIAG__; if (!G) return '';
  const r = (G.fin.shops[k] || {})[G.fin.full]; if (!r) return '';
  return `<div class="d">${G.fin.full.slice(5)}月 ${r[0]} 单 · CM3 <b style="color:${r[1] < 0 ? 'var(--grn)' : 'var(--ink)'}">${cur}${Math.round(r[1]).toLocaleString()}</b>${r[2] ? ` · CM3率 ${(r[1] / r[2] * 100).toFixed(1)}%` : ''}</div>`;
}
function bdTab(on) {
  return `<div class="tab"><div class="${on === 'bhome' ? 'on' : ''}" onclick="go('bhome')"><b>▤</b>门店池</div>
    <div class="${on === 'bdshop' ? 'on' : ''}" onclick="go('bdshop')"><b>☑</b>工单</div>
    <div onclick="toMerchant()"><b>👁</b>商家端</div></div>`;
}

/* ===== BD · 门店池与工单列表 ===== */
function pBdShop() {
  const list = bdShops();
  const cnt = [0, 1, 2, 3, 4, 5].map(bdCount);
  const SLA = ['派单后 2 个工作日内处理', '处理完点「提交验收」，系统自动核对', 'T+7 用新快照复评分数，没涨就退回重做'];
  return `
  <div class="nav"><span class="bk" onclick="go('bhome')">‹</span>门店池<span class="rt">当前 ${list.length} 家</span></div>
  <div class="pad" style="padding-bottom:80px">
    <div class="card" style="padding:10px 12px">
      <input placeholder="搜店名 / 城市 / 品类" value="${esc(BST.q)}" oninput="BST.q=this.value;render()"
        style="width:100%;border:1px solid #e5e5e5;border-radius:8px;padding:7px 10px;font-size:13px">
      <div class="muted" style="margin-top:8px;font-size:11px">按情况筛：</div>
      <div class="chips" style="margin:2px 0 0;flex-wrap:wrap">
        <span class="${BST.k === 'all' ? 'on' : ''}" onclick="BST.k='all';render()">全部 ${BP.total.n}</span>
        <span class="${BST.k === 'near' ? 'on' : ''}" onclick="BST.k='near';render()">差 ≤10 分升银冠</span>
        <span class="${BST.k === 'risk' ? 'on' : ''}" onclick="BST.k='risk';render()">45 分以下</span>
        <span class="${BST.k === 'gap' ? 'on' : ''}" onclick="BST.k='gap';render()">有 BD 要做的项</span>
        <span class="${BST.k === 'stuck' ? 'on' : ''}" onclick="BST.k='stuck';render()">商家一直没动</span>
      </div>
      <div class="muted" style="margin-top:8px;font-size:11px">排序：</div>
      <div class="chips" style="margin:2px 0 0">
        <span class="${BST.sort === 'rev' ? 'on' : ''}" onclick="BST.sort='rev';render()">能多赚的钱</span>
        <span class="${BST.sort === 'score' ? 'on' : ''}" onclick="BST.sort='score';render()">分数从低到高</span>
        <span class="${BST.sort === 'order' ? 'on' : ''}" onclick="BST.sort='order';render()">单量从高到低</span>
        <span class="${BST.sort === 'cm3' ? 'on' : ''}" onclick="BST.sort='cm3';render()">CM3 从高到低</span>
      </div>
    </div>
    <div class="card">
      <div class="h">工单进度</div>
      <div class="muted" style="margin:-4px 0 6px">派单之后每一步都会留痕，商家端也能看到进度。</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${STG.map((n, i) => `<div style="flex:1;min-width:58px;background:${i === 4 ? '#F0FDF4' : i === 3 ? '#FFFBEB' : '#fafafa'};border-radius:8px;padding:8px;text-align:center">
          <b style="font-size:16px">${cnt[i]}</b><div class="muted" style="font-size:10.5px">${n}</div></div>`).join('')}
      </div>
      <div class="pf pfbox" style="margin:10px 0 0"><b>平台视角 · SLA</b><br>${SLA.map(x => '· ' + x).join('<br>')}</div>
    </div>
    <div class="card">${list.map(bdRow).join('') || '<div class="muted">没有符合条件的门店，换个筛选条件试试。</div>'}</div>
  </div>
  ${bdTab('bdshop')}`;
}

/* ===== BD · 单店整改与验收 ===== */
/* 单店订单 · CM3 走势（BD 考核口径，近 5 个月，残期标注） */
function bdShopFin(s) {
  const G = window.__BDDIAG__; if (!G) return '';
  const m = G.fin.shops[s.key]; if (!m) return '';
  const ks = Object.keys(m).sort(), full = G.fin.full, a = m[full], p = m[G.fin.prev];
  const mx = Math.max(...ks.map(k => Math.abs(m[k][1])), 1);
  const rate = a && a[2] ? a[1] / a[2] : null, bc = G.fin.bench.city;
  const ch = (x, y) => { if (!y) return ''; const r = x / y - 1; return `<span style="color:${r >= 0 ? 'var(--red)' : 'var(--grn)'}">${r >= 0 ? '▲' : '▼'}${Math.abs(r * 100).toFixed(0)}%</span>`; };
  let tip = '';
  if (a && a[1] < 0) tip = `这家店 ${full.slice(5)} 月 CM3 为负：平台补贴吃掉了利润。整改时优先把平台补贴换成商家出资的特价菜，单量不掉、利润回正。`;
  else if (rate != null && rate < bc - 0.02) tip = `CM3 率比同城低 ${((bc - rate) * 100).toFixed(1)}pp：先查补贴结构和配送费，再推特价菜（商家出资）拉单量。`;
  else if (a && p && a[0] < p[0] * 0.9) tip = `订单环比下降超过 10%：先查营业时长与缺货，再补营销力拿冠级流量。`;
  return `<div style="margin-top:8px;background:#F8FAFF;border-radius:10px;padding:8px 10px">
    <div class="row" style="font-size:12px"><b>📊 订单 · CM3</b><span class="muted" style="margin-left:auto">BD 考核口径 · ${full.slice(5)}月为最近完整月</span></div>
    <div class="row" style="gap:12px;font-size:12px;margin-top:4px;flex-wrap:wrap">
      <span>${full.slice(5)}月 <b>${a ? a[0] : '—'}</b> 单 ${a && p ? ch(a[0], p[0]) : ''}</span>
      <span>CM3 <b style="color:${a && a[1] < 0 ? 'var(--grn)' : 'var(--ink)'}">${a ? s.cur + Math.round(a[1]).toLocaleString() : '—'}</b> ${a && p ? ch(a[1], p[1]) : ''}</span>
      <span>CM3率 <b>${rate == null ? '—' : (rate * 100).toFixed(1) + '%'}</b><span class="muted">（同城 ${(bc * 100).toFixed(1)}%）</span></span></div>
    <div style="display:flex;gap:6px;align-items:flex-end;height:46px;margin-top:6px">${ks.map(k => { const v = m[k][1], h = Math.max(3, Math.abs(v) / mx * 38);
      return `<div style="flex:1;text-align:center;font-size:9px;color:var(--mute)"><div style="height:${h}px;background:${v < 0 ? '#86efac' : k === G.fin.mtd ? '#c7d2fe' : '#6366f1'};border-radius:3px 3px 0 0"></div>${k.slice(5)}${k === G.fin.mtd ? '残' : ''}</div>`; }).join('')}</div>
    ${tip ? `<div class="op-x" style="margin-top:4px;color:#92400e">💡 ${tip}</div>` : ''}</div>`;
}
function pBdDetail() {
  const s = BP.shops.find(x => x.key === ST.key);
  if (!s) return pBdShop();
  const bdItems = s.items.filter(i => i.owner === 'BD'), selfItems = s.items.filter(i => i.owner !== 'BD');
  const t = BDST[s.key] || {};
  const doneN = Object.values(t).filter(x => x.st === 4).length;
  const confirmedGain = bdItems.reduce((sum, i) => sum + (t[i.name] && t[i.name].st === 4 ? i.gap : 0), 0);
  const liveScore = Math.min(100, s.score + confirmedGain);
  const all = s.items.length;
  const inflight = Object.values(t).filter(x => x.st > 0 && x.st < 4).length;
  const full = Math.min(100, s.score + s.app_gap + s.ops_gap + s.bd_gap);
  const selfUndone = selfItems.filter(i => (s.acc.undone || []).some(u => u.item === i.name)).length;
  return `
  <div class="nav"><span class="bk" onclick="go('bdshop')">‹</span>${esc(s.name.slice(0, 12))}<span class="rt" onclick="toMerchant('${s.key}')">看商家端 ›</span></div>
  <div class="pad" style="padding-bottom:80px">
    <div class="card">
      <div class="row"><b style="font-size:22px">${liveScore} 分</b><span class="tag ${crownOf(liveScore, s.mkt) === s.crown ? 't-wait' : 't-done'}">${crownOf(liveScore, s.mkt)}</span>
        <span class="muted">${esc(s.city)} · ${esc(s.cat)} · ${s.grade}</span></div>
      <div class="row" style="margin-top:6px;font-size:12px;gap:12px;flex-wrap:wrap">
        <span>近30天 <b>${s.order}</b> 单</span><span>笔单价 <b>${s.cur}${Math.round(s.price)}</b></span>
        <span>${esc(s.city)} 第 <b>${s.rank}</b>/${s.peer_n}</span><span>超过 <b>${s.beat}%</b> 同行</span>
      </div>
      ${bdShopFin(s)}
      <div class="row" style="margin-top:8px;font-size:12px;gap:6px;flex-wrap:wrap">
        <span class="tag t-app">商家自助 +${s.app_gap}</span><span class="tag t-self">店内动作 +${s.ops_gap}</span><span class="tag t-bd">你要做的 +${s.bd_gap}</span>
      </div>
      <div class="hint" style="margin-top:8px">${liveScore < 60 ? `再补 <b>${60 - liveScore} 分</b> 就能到银冠线；` : '已达到银冠分数线；'}本次 BD 验收模拟已确认 <b>+${confirmedGain} 分</b>。全店失分项都补完可到 <b>${full} 分</b>，每月多赚 <b>${s.cur}${s.rev.toLocaleString()}</b>。</div>
      <div class="road">
        ${s.hist.map((h, i) => `<div class="${i === s.hist.length - 1 ? 'cur' : ''}"><span class="muted">${h.dt.slice(5)}</span><b>${h.score}</b></div>`).join('')}
        <div><span class="muted">全补完</span><b>${full}</b><span class="muted">${full >= 60 ? '可进银冠' : '仍不够'}</span></div>
      </div>
    </div>

    <div class="card">
      <div class="h">🔧 要你处理的 ${bdItems.length} 项 <span class="r">在办 ${inflight} 单</span></div>
      <div class="muted" style="margin:-4px 0 0">${bdItems.length ? '这些要在平台后台改。点「派单」开始，改完点「提交验收」，系统会用最新快照自动核对。' : '这家店没有需要你处理的项。'}</div>
      ${bdItems.map(i => bdItemCard(s, i)).join('')}
    </div>

    <div class="card">
      <div class="h">👤 商家自己做的 ${selfItems.length} 项 <span class="r">你只督导</span></div>
      <div class="muted" style="margin:-4px 0 0">${selfUndone ? `其中 <b>${selfUndone} 项</b>上期建议没落地，值得催一下。` : '上期建议商家基本都做了。'}</div>
      ${selfItems.map(i => {
        const acc = (s.acc.undone || []).filter(u => u.item === i.name);
        const by = (s.acc.by || {})[i.name] || {n: 0, done: 0};
        return `<div class="it" style="cursor:default">
          <div class="ico" style="background:#F0FDF4">${ICON[i.name] || '•'}</div>
          <div class="m"><div class="n" style="font-size:13px">${i.name}<span class="tag ${i.owner === 'APP' ? 't-app' : 't-self'}">${WHO[i.owner]}</span></div>
            <div class="d">现在：${esc(met(i))} · 要求：${esc(tgt(i))} · 补上 +${i.gap} 分</div>
            ${acc.length ? `<div class="d" style="color:#b45309">上期 ${acc.length} 条没做：${esc(acc[0].cn)}${acc[0].dish ? ' · ' + esc(short(acc[0].dish)) : ''}</div>`
              : by.n ? `<div class="d" style="color:var(--grn)">上期 ${by.n} 条建议已全部做完</div>`
              : `<div class="d" style="color:var(--mute)">上期没有这一项的建议</div>`}</div>
        </div>`;
      }).join('')}
      ${selfUndone ? `<button class="btn blk ghost" style="margin-top:8px" onclick="bdUrge('${s.key}')">生成催办话术（带具体菜名）›</button>` : ''}
    </div>

    <div class="card">
      <div class="h">✅ 验收闭环 <span class="r">${doneN}/${all} 项已通过</span></div>
      <div class="tl">
        <div class="ok"><b>① 系统给出建议</b> · ${s.dt} 的快照，共 ${all} 条失分项，已按责任方分好</div>
        <div class="${doneN ? 'ok' : 'now'}"><b>② BD 处理 / 商家执行</b> · ${inflight} 单在办，${doneN} 单已通过</div>
        <div><b>③ 系统自动核对</b> · ${s.psnap} 的菜品快照，逐条看菜是否真上移、报名、带标</div>
        <div><b>④ T+7 复评</b> · 看子项得分是否真涨；没涨就退回重做</div>
      </div>
      <div class="pf pfbox" style="margin:8px 0 0">
        <b>平台视角 · 该店上期建议落地</b>：共 ${s.acc.n} 条，已落地 ${s.acc.done} 条（${s.acc.n ? (s.acc.done / s.acc.n * 100).toFixed(0) : 0}%），没动 ${s.acc.none} 条。<br>
        全池对照：${BP.total.acc_done}/${BP.total.acc_n}（${(BP.total.acc_done / BP.total.acc_n * 100).toFixed(1)}%）。
      </div>
    </div>
  </div>
  ${bdTab('bdshop')}`;
}
function bdItemCard(s, i) {
  const t = bdDo(s.key, i.name), ver = bdVerify(s, i.name);
  const st = t.st;
  const dishes = Array.isArray(i.dish) ? i.dish : [];
  return `<div class="op" style="border-color:${st === 4 ? '#BBF7D0' : st ? '#FDE68A' : '#f0f0f0'}">
    <div class="row"><b class="t" style="flex:1">${ICON[i.name] || ''} ${i.name}</b>
      <span class="tag ${st === 4 ? 't-done' : st ? 't-wait' : 't-no'}">${STG[st]}</span>
      <span class="plus">+${i.gap} 分</span></div>
    <div class="x">现在：<b>${esc(met(i))}</b> → 要求：${esc(tgt(i))}<br>同城同品类 ${i.peer_got}% 的店拿到这项分。</div>
    ${dishes.length ? `<div class="x">要动的菜：<b>${esc(dishes.slice(0, 3).join(' / '))}</b></div>` : ''}
    <div class="ck" style="color:#92400e">建议做法：${esc(itemCopy(i, 'action'))}</div>
    ${st === 3 ? `<div class="warn" style="margin-top:6px">系统核对结果：${ver.left.length ? `还有 ${ver.left.length} 条上期建议没落地（${ver.left.slice(0, 2).map(u => esc(u.cn)).join('、')}），确认通过吗？` : ver.simulated ? '本地演示快照已更新，核对通过。' : '菜品快照显示已经改了，可以点通过。'}</div>
      <div class="row" style="margin-top:6px">
        <button class="btn" style="padding:5px 12px;font-size:12px" onclick="bdAct('${s.key}','${i.name}',4)">验收通过</button>
        <button class="btn ghost" style="padding:5px 12px;font-size:12px" onclick="bdAct('${s.key}','${i.name}',5)">驳回重做</button></div>` :
      st === 4 ? `<div class="ck" style="margin-top:6px">✓ 已通过验收，这 ${i.gap} 分已确认，商家端同步显示「已达标」</div>` :
        st === 5 ? `<div class="row" style="margin-top:6px"><span class="tag t-red">已驳回</span><span class="muted" style="font-size:11px">商家端会收到重做提醒</span>
          <button class="btn ghost" style="padding:5px 12px;font-size:12px;margin-left:auto" onclick="bdAct('${s.key}','${i.name}',1)">重新派单</button></div>` :
          `<div class="row" style="margin-top:6px;gap:6px">
            <button class="btn" style="padding:5px 12px;font-size:12px" onclick="bdAct('${s.key}','${i.name}',1)">${st ? '改完了，下一步' : '派单开始处理'}</button>
            ${st ? `<button class="btn ghost" style="padding:5px 12px;font-size:12px" onclick="bdAct('${s.key}','${i.name}',3)">提交验收</button>` : ''}</div>`}
  </div>`;
}

/* ===== BD 动作 ===== */
function openBd(k) { ST.key = k; ST.page = 'bdetail'; V().scrollTop = 0; render(); }
function bdAct(k, item, st) {
  const s = BP.shops.find(x => x.key === k);
  if (st === 3) {                                 // 提交验收：先用快照核对
    const v = bdVerify(s, item);
    bdSet(k, item, 3, v.left.length ? `快照核对：${v.left.length} 条未落地` : v.simulated ? '本地演示快照核对通过' : '快照核对通过');
    toast(v.left.length ? `已提交验收，但快照仍有 ${v.left.length} 条未完成` : v.simulated ? '演示整改快照已核对通过，可验收' : '已提交，快照核对通过');
  } else if (st === 4) {
    const itemData = s.items.find(i => i.name === item);
    bdSet(k, item, 4, '验收通过');
    if (S && S.key === k) ST.done[item] = true;
    toast(`演示验收通过：${item} +${itemData ? itemData.gap : 0} 分，商家端状态已同步`);
  } else if (st === 5) {
    bdSet(k, item, 5, '演示驳回重做'); toast('演示工单已驳回，商家端会显示待重做');
  } else {
    const next = bdDo(k, item).st ? 2 : 1;
    bdSet(k, item, next, next === 2 ? '演示整改快照已更新' : 'BD 已接单');
    toast(next === 2 ? '演示整改已完成并更新本地快照，可提交验收' : '演示工单已派单，状态已同步');
  }
  notifyDemoState();
  render();
}
function bdUrge(k) {
  const s = BP.shops.find(x => x.key === k);
  const u = (s.acc.undone || []).slice(0, 3);
  showSheet(`<b style="font-size:16px">催办话术 · ${esc(s.name.slice(0, 14))}</b>
    <div id="bdUrgeText" class="hint" style="margin-top:10px;line-height:1.9">老板好，我是 ${esc(BP.bd)}。<br>
    看了你店近 30 天的数据，一共 ${s.order} 单。${s.rev > 0 ? `我们算下来，把上面这些补一补，每月还能多做约 <b>${s.cur}${s.rev.toLocaleString()}</b>。` : ''}<br>
    上次说的这几件还没动：<br>${u.map(x => `· ${esc(x.cn)}${x.dish ? '「' + esc(short(x.dish)) + '」' : ''}（${esc(x.msg)}）`).join('<br>')}<br>
    这些可以按上面的演示清单逐项处理，完成后再提交验收。</div>
    <button class="btn blk" style="margin-top:12px" onclick="copyTextFromElement('bdUrgeText','催办话术已复制')">复制话术</button>
    <button class="btn ghost blk" style="margin-top:8px" onclick="hideSheet()">关闭</button>`);
}
function toMerchant(k) {
  k = k || ST.key || window.__DEFAULT__;
  if (!SHOPS[k]) { toast('这家店没预载商家端数据'); return; }
  loadShop(k); ST.role = 'm'; ST.page = 'home'; syncRole(); render();
}
function toBd() { ST.role = 'b'; ST.page = 'bhome'; syncRole(); render(); }

/* ===== BD 视角 · 右侧大屏：BD 维度整体诊断（订单 · CM3 · 质量分 · 作战 · 验收） ===== */
const BG = window.__BDDIAG__ || null;
const BGS = {tab: 'fin', sort: 'steps', f: 'all'};
const bgCh = {};
const bN = v => (v == null || v !== v ? '—' : Math.round(v).toLocaleString());
const bP = (v, d = 1) => (v == null || v !== v ? '—' : (v * 100).toFixed(d) + '%');
const bPc = (a, b) => (b ? (a / b * 100).toFixed(1) + '%' : '—');
/* 涨红跌绿 */
const bChg = (a, b) => { if (!b) return '<span class="muted">—</span>'; const r = a / b - 1; return `<b style="color:${r >= 0 ? '#dc2626' : '#16a34a'}">${r >= 0 ? '▲' : '▼'} ${Math.abs(r * 100).toFixed(1)}%</b>`; };
const bPp = (a, b) => { const d = (a - b) * 100; return `<b style="color:${d >= 0 ? '#dc2626' : '#16a34a'}">${d >= 0 ? '+' : ''}${d.toFixed(1)}pp</b>`; };
function bgMonth(m) { return BG.fin.months.find(x => x.m === m) || {}; }
function bgShopFin(k, m) { const r = (BG.fin.shops[k] || {})[m || BG.fin.full]; return r ? {o: r[0], c: r[1], g: r[2]} : null; }
function bgChart(id) { const el = document.getElementById(id); if (!el) return null; if (bgCh[id] && bgCh[id].getDom() === el) return bgCh[id]; bgCh[id] = echarts.init(el); return bgCh[id]; }
const BG_OWN = {APP: '商家App自助', SELF: '店内动作·BD督导', BD: 'BD牵引'};
const BG_OWN_C = {APP: '#16a34a', SELF: '#d97706', BD: '#2563eb'};

function bdBig() {
  if (!BG) return '<div class="pl"><div class="pl-load">未打包 BD 整体诊断数据</div></div>';
  const tabs = [['fin', '① 业绩 · 订单与CM3'], ['qs', '② 质量分整体诊断'], ['war', '③ 作战清单'], ['acc', '④ 验收闭环']];
  const body = {fin: bgFin, qs: bgQs, war: bgWar, acc: bgAcc}[BGS.tab]();
  return `<div class="pl"><div class="pl-head"><div class="t"><h2>🧭 BD 维度整体诊断 · ${esc(BG.bd)}</h2>
      <span class="pl-badge">${esc(BG.city)} · 名下 ${BG.kpi.n} 家门店</span><span class="pl-badge g">质量分 ${BG.dt} · 业绩 ${BG.fin.full}</span></div>
    <div class="sub">BD 的考核是<b>订单</b>和<b>CM3</b>，质量分是手段：先看业绩差在哪，再看哪些分能换成单量和利润，最后落到每家店谁来做、做没做。</div>
    <div class="pl-tabs">${tabs.map(([k, l]) => `<button class="${BGS.tab === k ? 'on' : ''}" onclick="BGS.tab='${k}';renderBig()">${l}</button>`).join('')}</div></div>
    <div class="pl-body">${body}</div></div>`;
}

/* ---------- ① 业绩：订单 · CM3 ---------- */
function bgFin() {
  const F = BG.fin, cur = BG.cur, a = bgMonth(F.full), p = bgMonth(F.prev), t = bgMonth(F.mtd);
  const gapCity = a.rate - F.bench.city, lostCm3 = -gapCity * a.gmv;
  const mtdPace = t.ord / F.mtd_days * F.days_full;
  const bc = F.by_crown;
  return `<div class="pl-grid pl-g4">
    <div class="pl-kpi"><div class="l">${F.full} 订单（最近完整月）</div><div class="v">${bN(a.ord)}</div><div class="s">环比 ${F.prev}：${bChg(a.ord, p.ord)}（${bN(p.ord)} 单）<br>店均 ${bN(a.ord / a.shops)} 单/月 · ${a.shops} 家有单</div></div>
    <div class="pl-kpi"><div class="l">${F.full} CM3</div><div class="v">${cur}${bN(a.cm3)}</div><div class="s">环比 ${F.prev}：${bChg(a.cm3, p.cm3)}（${cur}${bN(p.cm3)}）<br>单均 CM3 ${cur}${(a.cm3 / a.ord).toFixed(2)}</div></div>
    <div class="pl-kpi"><div class="l">CM3 率（CM3 ÷ GMV）</div><div class="v">${bP(a.rate, 2)}</div><div class="s">vs ${esc(BG.city)} ${bP(F.bench.city, 2)}：${bPp(a.rate, F.bench.city)}<br>vs ${BG.ct} 全国 ${bP(F.bench.ct, 2)}：${bPp(a.rate, F.bench.ct)}</div></div>
    <div class="pl-kpi"><div class="l">${F.mtd} 月内累计 <span class="pl-tag part">残期 ${F.mtd_days} 天</span></div><div class="v">${bN(t.ord)} 单</div><div class="s">CM3 ${cur}${bN(t.cm3)} · CM3 率 ${bP(t.rate, 2)}<br>按日折算全月约 ${bN(mtdPace)} 单（残期不做环比）</div></div></div>
  <div class="pl-ins" style="margin-top:11px"><b>业绩结论：</b>${F.full} 名下 ${a.shops} 家门店出单 <b>${bN(a.ord)}</b>、CM3 <b>${cur}${bN(a.cm3)}</b>，CM3 率 <b>${bP(a.rate, 2)}</b>，比${esc(BG.city)}同城低 <b>${(-gapCity * 100).toFixed(1)}pp</b>——按当月 GMV 折算，相当于每月少赚约 <b>${cur}${bN(lostCm3)}</b> CM3。
    <br><b>利润漏在哪：</b>① <b>${F.neg}</b> 家门店当月 CM3 为负，合计 <b class="red">${cur}${bN(F.neg_cm3)}</b>（多为重补贴自取/低价茶饮，见右下表）；② 业绩高度集中，Top10 门店贡献 <b>${bP(F.top10_share)}</b> 的 CM3，头部一家掉量全盘就掉。
    <br><b>质量分 ↔ 业绩：</b>金冠店月均 <b>${bc.金冠.o}</b> 单 / CM3 ${cur}${bN(bc.金冠.c)}，银冠 ${bc.银冠.o} 单 / ${cur}${bN(bc.银冠.c)}，无冠仅 <b>${bc.无冠.o}</b> 单 / ${cur}${bN(bc.无冠.c)}——冠级店单产是无冠店的 2–6 倍（相关性，冠级流量加权是主因之一）。
    <br><b>整改换算：</b>名下 ${BG.pool_n} 家重点店把可执行项全部做完，保守估算每月 <b>+${cur}${bN(F.uplift.rev)}</b> 流水 ≈ <b>+${bN(F.uplift.ord)} 单</b>、<b>+${cur}${bN(F.uplift.cm3)} CM3</b>（按 BD 当前 CM3 率折算）。</div>
  <div class="pl-card"><h3>月度订单 / CM3 / CM3 率走势 <span class="r">CM3 率对标 ${esc(BG.city)} 与 ${BG.ct} 全国（经营诊断月表）· ${F.mtd} 为残期</span></h3><div id="bgFinC" class="pl-chart" style="height:300px"></div></div>
  <div class="pl-grid pl-g2">
    <div class="pl-card"><h3>💰 CM3 贡献 Top 8 <span class="r">${F.full}</span></h3><table><tr><th>门店</th><th>订单</th><th>GMV</th><th>CM3</th><th>CM3率</th></tr>
      ${F.top.map(x => `<tr class="cl" onclick="bgOpen('${x.key}')"><td>${esc(x.name.slice(0, 22))}</td><td>${bN(x.o)}</td><td>${cur}${bN(x.g)}</td><td><b>${cur}${bN(x.c)}</b></td><td>${bPc(x.c, x.g)}</td></tr>`).join('')}</table></div>
    <div class="pl-card"><h3>⚠️ CM3 为负的门店 <span class="r">${F.neg} 家 · 合计 ${cur}${bN(F.neg_cm3)}</span></h3><table><tr><th>门店</th><th>订单</th><th>GMV</th><th>CM3</th><th>建议</th></tr>
      ${F.bottom.map(x => `<tr class="cl" onclick="bgOpen('${x.key}')"><td>${esc(x.name.slice(0, 22))}</td><td>${bN(x.o)}</td><td>${cur}${bN(x.g)}</td><td class="red"><b>${cur}${bN(x.c)}</b></td><td class="muted">${x.o >= 200 ? '单量大、补贴重：回收平台补贴，改商家出资折扣' : '单量小：先拉单量，暂停平台补贴'}</td></tr>`).join('')}</table></div></div>
  <div class="pl-card"><h3>🏅 冠级 × 业绩 <span class="r">${F.full} 店均</span></h3><table><tr><th>冠级</th><th>门店</th><th>店均订单</th><th>店均 CM3</th><th>CM3 率</th><th>含义</th></tr>
    ${['金冠', '银冠', '无冠'].map(k => `<tr><td><span class="pl-tag ${k}">${k}</span></td><td>${bc[k].n}</td><td><b>${bN(bc[k].o)}</b></td><td>${cur}${bN(bc[k].c)}</td><td>${bP(bc[k].rate, 2)}</td><td class="muted">${k === '无冠' ? `把 1 家无冠店推到银冠，单产约 +${bN(bc.银冠.o - bc.无冠.o)} 单/月` : k === '银冠' ? `银冠→金冠，单产约 +${bN(bc.金冠.o - bc.银冠.o)} 单/月` : '守分为主，防服务力扣分掉冠'}</td></tr>`).join('')}</table>
    <div class="pl-hint" style="margin:8px 0 0">口径：订单 / GMV / CM3 为演示数据（统计周期=月，门店×月汇总），CM3 率 = Σcm3 ÷ Σgmv；同城/全国基准为演示值。金额为 ${BG.ct} 本地货币 ${cur}。</div></div>`;
}
function bgFinDraw() {
  const F = BG.fin, c = bgChart('bgFinC'); if (!c) return;
  const ms = F.months.map(x => x.m.slice(2).replace('-', '/') + (x.m === F.mtd ? '(残)' : ''));
  c.setOption({tooltip: {trigger: 'axis'}, legend: {top: 0}, grid: {left: 55, right: 55, top: 34, bottom: 24},
    xAxis: {type: 'category', data: ms},
    yAxis: [{type: 'value', name: '订单 / CM3', axisLabel: {formatter: v => v >= 1000 ? v / 1000 + 'k' : v}}, {type: 'value', name: 'CM3率', min: 0.05, max: 0.13, axisLabel: {formatter: v => (v * 100).toFixed(0) + '%'}}],
    series: [
      {name: '订单', type: 'bar', data: F.months.map(x => x.ord), itemStyle: {color: '#c7d2fe'}},
      {name: 'CM3(' + BG.cur + ')', type: 'bar', data: F.months.map(x => x.cm3), itemStyle: {color: '#4f46e5'}},
      {name: '本BD CM3率', type: 'line', yAxisIndex: 1, data: F.months.map(x => x.rate), itemStyle: {color: '#dc2626'}, lineStyle: {width: 3}, label: {show: true, formatter: p => (p.value * 100).toFixed(1) + '%', fontSize: 10}},
      {name: BG.city + ' CM3率', type: 'line', yAxisIndex: 1, data: F.months.map(x => x.city), itemStyle: {color: '#f59e0b'}, lineStyle: {type: 'dashed'}},
      {name: BG.ct + ' 全国', type: 'line', yAxisIndex: 1, data: F.months.map(x => x.ct), itemStyle: {color: '#9ca3af'}, lineStyle: {type: 'dotted'}}]}, true);
}

/* ---------- ② 质量分整体诊断（对齐 10-21 Agent 大盘，口径缩到本 BD） ---------- */
function bgQs() {
  const k = BG.kpi, cr = k.gold + k.silver, tot = BG.tot, bo = BG.by_own;
  const top = BG.items.slice(0, 3);
  const wk = BG.mods.map(m => m).sort((a, b) => a.avg - b.avg);
  return `<div class="pl-grid pl-g4">
    <div class="pl-kpi"><div class="l">名下门店</div><div class="v">${k.n}</div><div class="s">近30天≥10单 ${k.active}（${bPc(k.active, k.n)}）｜0单 ${k.zero}</div></div>
    <div class="pl-kpi"><div class="l">平均质量分</div><div class="v">${k.score}</div><div class="s">${BG.ct} 全国 ${k.au_score}：${k.score >= k.au_score ? '<b style="color:#dc2626">高 ' : '<b style="color:#16a34a">低 '}${Math.abs(k.score - k.au_score).toFixed(1)} 分</b></div></div>
    <div class="pl-kpi"><div class="l">金冠 / 银冠</div><div class="v">${k.gold} / ${k.silver}</div><div class="s">冠级率 ${bPc(cr, k.n)}（${BG.ct} 全国 ${k.au_crown}%）</div></div>
    <div class="pl-kpi"><div class="l">可冲冠门店</div><div class="v">${k.one_silver + k.two_silver}</div><div class="s">1步冲银 ${k.one_silver}｜2步冲银 ${k.two_silver}｜1步冲金 ${k.one_gold}</div></div></div>
  <div class="pl-ins" style="margin-top:11px"><b>诊断结论：</b>名下 ${k.n} 家门店平均 <b>${k.score}</b> 分，冠级率 <b>${bPc(cr, k.n)}</b>；<b class="red">${k.mkt_low}</b> 家营销力 &lt;25，冠级硬门槛没过——这是升冠的第一卡点。
    全池可提分 <b>${bN(tot)}</b> 分：<span class="pl-tag APP">商家App自助</span> ${bPc(bo.APP, tot)}、<span class="pl-tag BD">BD牵引</span> ${bPc(bo.BD, tot)}、<span class="pl-tag SELF">店内动作</span> ${bPc(bo.SELF, tot)}。
    失分最多：${top.map(r => `<b>${r.item}</b>（${r.shops} 家，${bPc(r.gap, tot)}）`).join('、')}。
    <br><b>抓手：</b>① 特价菜三件套全部是商家 App 自助，BD 只需<b>催报名 + 帮选菜</b>，零后台成本；② <b>${k.one_silver}</b> 家只差 1 步升银冠，本周逐家过；③ 套餐 / 定额 / 菜单排序只能靠 BD，按「作战清单」排期上门。</div>
  <div class="pl-grid pl-g2">
    <div class="pl-card"><h3>16 子项失分全景 <span class="r">按执行方着色</span></h3><div id="bgItem" class="pl-chart" style="height:420px"></div></div>
    <div class="pl-card"><h3>冲冠漏斗：几步能升冠？</h3><div id="bgFun" class="pl-chart" style="height:190px"></div>
      <h3 style="margin-top:6px">质量分分布 × 冠级</h3><div id="bgDist" class="pl-chart" style="height:200px"></div></div></div>
  <div class="pl-card"><h3>店铺经营六板块健康度 <span class="r">本 BD 均分 vs ${BG.ct} 全量</span></h3>
    <div class="muted" style="margin-bottom:6px">最弱：<b>${wk[0].n}</b>（均分 ${wk[0].avg}，${wk[0].low} 家 &lt;40 分）、<b>${wk[1].n}</b>（${wk[1].avg}）；最强 <b>${wk[5].n}</b>（${wk[5].avg}）。</div>
    <div id="bgMods" class="pl-chart" style="height:250px"></div></div>`;
}
function bgQsDraw() {
  const rows = BG.items.slice().reverse(), tot = BG.tot;
  let c = bgChart('bgItem');
  c && c.setOption({grid: {left: 100, right: 60, top: 10, bottom: 20},
    tooltip: {trigger: 'axis', axisPointer: {type: 'shadow'}, formatter: p => { const r = rows[p[0].dataIndex]; return `${r.item}<br>失分门店 ${r.shops} 家<br>可提分 ${r.gap}（${bPc(r.gap, tot)}）<br>执行方：${BG_OWN[r.own]}`; }},
    xAxis: {type: 'value'}, yAxis: {type: 'category', data: rows.map(r => r.item)},
    series: [{type: 'bar', data: rows.map(r => ({value: r.gap, itemStyle: {color: BG_OWN_C[r.own]}})), label: {show: true, position: 'right', formatter: p => bPc(p.value, tot), fontSize: 11}}]}, true);
  c = bgChart('bgFun');
  c && c.setOption({grid: {left: 100, right: 50, top: 5, bottom: 5}, tooltip: {}, xAxis: {type: 'value', show: false},
    yAxis: {type: 'category', inverse: true, data: ['已是金冠', '已是银冠', '1步冲银冠', '2步冲银冠', '≥3步冲银冠', '规则内无法升冠']},
    series: [{type: 'bar', data: BG.funnel.map((v, i) => ({value: v, itemStyle: {color: ['#f59e0b', '#9ca3af', '#16a34a', '#4ade80', '#bbf7d0', '#e5e7eb'][i]}})), label: {show: true, position: 'right'}}]}, true);
  c = bgChart('bgDist');
  c && c.setOption({grid: {left: 35, right: 10, top: 28, bottom: 22}, tooltip: {trigger: 'axis'}, legend: {top: 0},
    xAxis: {type: 'category', data: ['0-9', '10-19', '20-29', '30-39', '40-49', '50-59', '60-69', '70-79', '80-89', '90+']}, yAxis: {type: 'value'},
    series: [['无冠', '#cbd5e1'], ['银冠', '#9ca3af'], ['金冠', '#f59e0b']].map(([n, col]) => ({name: n, type: 'bar', stack: 'a', data: BG.dist[n], itemStyle: {color: col}}))}, true);
  c = bgChart('bgMods');
  c && c.setOption({tooltip: {trigger: 'axis'}, legend: {top: 0}, grid: {left: 45, right: 45, top: 30, bottom: 22},
    xAxis: {type: 'category', data: BG.mods.map(m => m.n)}, yAxis: [{type: 'value', max: 100}, {type: 'value', max: 100, axisLabel: {formatter: '{value}%'}}],
    series: [{name: '本BD均分', type: 'bar', data: BG.mods.map(m => m.avg), itemStyle: {color: '#4f46e5'}, label: {show: true, position: 'top'}},
      {name: BG.ct + '全量均分', type: 'bar', data: BG.mods.map(m => m.au), itemStyle: {color: '#c7d2fe'}},
      {name: '风险门店占比(<40分)', type: 'line', yAxisIndex: 1, data: BG.mods.map(m => +(m.low / BG.kpi.n * 100).toFixed(1)), itemStyle: {color: '#dc2626'}, label: {show: true, formatter: '{c}%', fontSize: 10}}]}, true);
}

/* ---------- ③ 作战清单：≤2 步升冠，按 CM3 / 订单 / 步数排序 ---------- */
function bgWar() {
  const cur = BG.cur;
  let h = BG.hot.slice();
  if (BGS.f === 's') h = h.filter(x => x.to === '银冠'); if (BGS.f === 'g') h = h.filter(x => x.to === '金冠');
  if (BGS.f === 'neg') h = h.filter(x => x.cm3 != null && x.cm3 < 0);
  const S = {steps: (a, b) => a.steps - b.steps || b.o9 - a.o9, cm3: (a, b) => (b.cm3 || 0) - (a.cm3 || 0), ord: (a, b) => (b.o9 || 0) - (a.o9 || 0), score: (a, b) => b.score - a.score};
  h.sort(S[BGS.sort]);
  const sumO = h.reduce((a, x) => a + (x.o9 || 0), 0), sumC = h.reduce((a, x) => a + (x.cm3 || 0), 0);
  const cnt = {}; h.forEach(x => x.bd.forEach(b => cnt[b[0]] = (cnt[b[0]] || 0) + 1));
  const topB = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sb = (k, l) => `<button class="${BGS.sort === k ? 'on' : ''}" onclick="BGS.sort='${k}';renderBig()">${l}</button>`;
  const fb = (k, l) => `<button class="${BGS.f === k ? 'on' : ''}" onclick="BGS.f='${k}';renderBig()">${l}</button>`;
  return `<div class="pl-ins"><b>本周作战：</b>${h.length} 家门店 ≤2 步可升冠，合计 ${BG.fin.full} 订单 <b>${bN(sumO)}</b>、CM3 <b>${cur}${bN(sumC)}</b>。BD 要亲自拿的高频项：${topB.map(([n, c]) => `<b>${n}</b>(${c}家)`).join('、')}。
    建议顺序：先过「1 步升冠 + 单量大」的店（升冠后流量加权最直接转成订单），再处理 CM3 为负的店（先止亏再提分）。</div>
  <div class="pl-bar"><div class="pl-sub" style="margin:0">${fb('all', '全部')}${fb('s', '冲银冠')}${fb('g', '冲金冠')}${fb('neg', 'CM3为负')}</div><span style="flex:1"></span>
    <div class="pl-sub" style="margin:0">排序：${sb('steps', '步数少')}${sb('ord', '订单多')}${sb('cm3', 'CM3高')}${sb('score', '分数高')}</div></div>
  <div class="pl-scroll"><table><tr><th>门店</th><th>分 / 冠</th><th>升冠路径</th><th>${BG.fin.full} 订单</th><th>${BG.fin.full} CM3</th><th>BD 要做的事</th><th></th></tr>
    ${h.map(x => `<tr class="cl" onclick="bgOpen('${x.key}')"><td><b>${esc(x.name.slice(0, 24))}</b></td><td>${x.score} <span class="pl-tag ${x.crown}">${x.crown}</span><div class="muted">营销力 ${x.mkt}${x.mkt < 25 ? ' <span class="red">&lt;25</span>' : ''}</div></td>
      <td><b style="color:#16a34a">${x.steps} 步→${x.to}</b><div class="muted">${esc(x.path)}</div></td><td>${bN(x.o9)}</td>
      <td class="${x.cm3 < 0 ? 'red' : ''}"><b>${x.cm3 == null ? '—' : cur + bN(x.cm3)}</b></td>
      <td>${x.bd.slice(0, 3).map(b => `<span class="pl-tag ${b[2]}">${b[0]} +${b[1]}</span>`).join(' ') || '<span class="muted">全部可商家自助</span>'}</td>
      <td>${SHOPS[x.key] ? '<span class="pl-tag done">可整改</span>' : ''}</td></tr>`).join('')}</table></div>
  <div class="muted" style="margin-top:6px">标「可整改」的门店已在手机端门店池，点击直接进单店整改页派工单；其余门店在平台视角「② 单店诊断」查看。</div>`;
}

/* ---------- ④ 验收闭环 ---------- */
function bgAcc() {
  const a = BG.acc, tot = a.done + a.part + a.open, d = a.dish, r = a.bd_row;
  return `<div class="pl-grid pl-g4">
    <div class="pl-kpi"><div class="l">同店对比</div><div class="v">${a.n}</div><div class="s">基线 ${BG.bdt} → 当期 ${BG.dt}</div></div>
    <div class="pl-kpi"><div class="l">升冠 / 降冠</div><div class="v">${a.up} / ${a.down}</div><div class="s">加分 ${a.better} 家｜减分 ${a.worse} 家｜均分 ${a.d > 0 ? '+' : ''}${a.d}</div></div>
    <div class="pl-kpi"><div class="l">子项建议完成率</div><div class="v">${bPc(a.done, tot)}</div><div class="s">完成 ${a.done}｜部分 ${a.part}｜未动 ${a.open}<br>${BG.ct} 全国 ${a.au_rate}%</div></div>
    <div class="pl-kpi"><div class="l">菜品级落地率</div><div class="v">${bPc(d[1], d[0])}</div><div class="s">${d[0]} 条菜品建议：完成 ${d[1]}｜部分 ${d[2]}</div></div></div>
  <div class="pl-ins" style="margin-top:11px"><b>验收结论：</b>一周内 ${a.up} 家升冠、${a.down} 家降冠；上期建议完成 <b>${a.done}</b> 项，落地率 ${bPc(a.done, tot)}，${a.done / tot * 100 >= a.au_rate ? '高于' : '低于'} ${BG.ct} 全国 ${a.au_rate}%。在 ${BG.ct} ${r[1] ? '' : ''}BD 升冠榜排名 <b>第 ${a.rank[0]} / ${a.rank[1]}</b>。
    出现 <b class="red">${a.new}</b> 项新增失分（集中在服务力：商责不接单 / 缺货 / 出餐点击），属于守分问题——服务力按近 30 天滚动，一次事故要 30 天才能回分。
    <br><b>下一步：</b>营销三件套几乎全部未动（硬菜秒杀 / 钩子品 / 普通特价完成 ≤1 家），这是商家 App 自助项，BD 推一次报名就能回分，回收最快。</div>
  <div class="pl-card"><h3>子项验收 <span class="r">上期建议 → 本期是否满分</span></h3><table><tr><th>子项</th><th>上期建议店</th><th>已完成</th><th>部分</th><th>未动</th><th>新增失分</th><th style="width:30%">进度</th></tr>
    ${a.item.map(x => { const n = x.done + x.part + x.open; return `<tr><td><b>${x.item}</b></td><td>${n}</td><td class="green">${x.done}</td><td>${x.part}</td><td>${x.open}</td><td class="${x.new ? 'red' : ''}">${x.new}</td>
      <td><div class="bar" style="height:8px;display:flex;background:#f1f1f1"><i style="width:${x.done / n * 100}%;background:#16a34a"></i><i style="width:${x.part / n * 100}%;background:#f59e0b"></i></div></td></tr>`; }).join('')}</table></div>
  <div class="pl-hint">验收不靠自报：每期快照自动比对上期派单 → 已完成（子项满分）/ 部分（缺口缩小）/ 未动 / 新增失分；菜品级验收逐条核对推荐的具体菜品是否已报名、调位、打标。手机端 BD 工单「提交验收」用的是同一套比对。</div>`;
}

/* ---------- 交互 ---------- */
function bgOpen(k) {
  if (SHOPS[k]) { openBd(k); return; }
  toast('该店不在本次演示的整改池，可在平台视角「② 单店诊断」查看');
}
function bgDraw() {
  if (!BG || ST.role !== 'b') return;
  if (BGS.tab === 'fin') bgFinDraw();
  if (BGS.tab === 'qs') bgQsDraw();
}

/* ===== 右侧说明面板：每页的改版点 + 平台视角 ===== */
const PAGES = [['home', '① 首页'], ['diag', '② 经营沙盘'], ['item', '③ 子项详情'], ['plan', '④ 提分计划'], ['exec', '⑤ 一键报名'], ['track', '⑥ 分数追踪']];
const NOTE = {
  home: {
    t: '首页 · 质量分卡片', old: '只有「35 · 超越47%」，点进去才知道丢在哪', nw: '直接告诉商家「再得 N 分升银冠」+「你自己能做 X 项、今天就能涨 +Y 分」',
    pts: ['把「超越 N% 商家」改成<b>同城同品类</b>对标，商家更有体感', '新增「一键提分」入口——首页唯一的黄色行动条，不与推广争位', '「较上期 ±N」常驻展示，形成周复访习惯'],
    data: ['合成门店评分、同城分位与历史趋势', '合成责任项及演示提升分'],
    ev: ['home_qs_card_click', 'home_onekey_click']
  },
  diag: {
    t: '经营沙盘（原质量分诊断）· 先讲钱，分是顺带', old: '「你丢了 52 分，去报名」——规则说教，老板觉得是平台在拉他参加活动', nw: '「每月多赚 A$X」+ 你做得好的 + 漏钱的地方（证据+同行对照+同国对照组）+ 怎么做；质量分下沉为「平台怎么看你」',
    pts: ['<b>先肯定再指出</b>：先讲门头吸引力/客单价强项，建立「它懂我的店」的信任', '<b>每条建议都是钱</b>：月增单量 × 笔单价，特价菜扣让利，汇总再 ×0.7 保守', '<b>证据三件套</b>：你的店 vs 同城同品类中位 + 同国「做了 vs 没做」两期对照 + 测算口径', '<b>不说规则</b>：机会卡里不出现「子项/满分/达标线」，只在卡底标「顺带质量分 +N」', '质量分给出「为什么值得在意」：分档曝光倍数（相关性，标注）'],
    data: ['合成经营指标：曝光、进店率、订单、笔单价与营业时段', '合成城市对照指标与多期历史快照'],
    ev: ['biz_view', 'biz_opp_click{k,rev}', 'biz_start_click']
  },
  diag_old: {
    t: '诊断页 · 现状 + 结论 + 路线', old: '三维度环图 + 规则文案「满分规则：有对应折扣…」+「去报名」', nw: '一段话诊断（你强在哪、丢在哪）+ 四段路线（现在 / 今天 / 7天 / 30天）+ 子项按「能自己改的、分多的」排序',
    pts: ['<b>诊断结论</b>：把 9 个失分项翻译成一句商家听得懂的话', '<b>路线图</b>：分数不是一次性涨，而是 T+1 / T+7 / T+30 分段兑现——管住商家预期', '子项卡新增：责任方标签（自助 / 店内 / 需BD）+「可提 +N 分 · 今天就能涨」', '保留原有三 tab +「全部 / 待优化项」交互骨架，降低改版学习成本'],
    data: ['合成失分原因、目标、责任方与执行难度', '合成同城同品类得分率'],
    ev: ['diag_view', 'diag_item_click{item,owner}', 'diag_onekey_click']
  },
  item: {
    t: '子项详情 · 4 段式（核心页）', old: '无此页面——点「去优化」直接跳到报名列表', nw: '① 为什么失分 → ② 具体改哪道菜 → ③ 谁来改 → ④ 怎么验收',
    pts: ['① 失分原因：当前得分 vs 目标 vs 同城同品类得分率', '② 具体操作：<b>示例菜名、价格变化与菜单位置</b>', '③ 责任分流：自助项直接给按钮；BD 项自动生成工单 + 「提醒BD」', '④ 验收：口径 + 生效时间 + T+1/T+7/T+30 时间轴'],
    data: ['合成菜品操作示例与验收状态', '原型内置的演示操作类型与状态'],
    ev: ['item_view{item}', 'item_dish_check{code,dish}', 'item_bd_remind{item}']
  },
  plan: {
    t: '提分计划 · 自助 vs BD 双通道', old: '无', nw: '把所有失分项按「你自己做 / BD 帮你做」拆成两张清单，并显示做完后的分数路线',
    pts: ['自助项：一键开启（店内开关）/ 去报名（特价菜）', 'BD 项：不要求商家动手，只展示「BD 在处理」+ 一键发清单', '<b>权责分离</b>：菜品活动报名 = 商家自助；菜单排序/优品菜/爆品打标 = BD 牵引；服务力 = 店内动作·BD 督导'],
    data: ['合成责任方：商家自助 / 店内操作 / BD 牵引', '演示提分阶段：即时 / 7天 / 30天'],
    ev: ['plan_view', 'plan_self_all_click', 'plan_send_bd']
  },
  exec: {
    t: '一键报名 · 升级「推荐报名钩子菜品」页', old: '推荐理由（通用文案）+ 菜品列表（名称/原价/销量）+ 报名按钮；可能推荐不合适的配套品', nw: '菜品已按价格带和销量精选、<b>排除配套品</b>，折扣已预填，并联动「挪到菜单前3」',
    pts: ['推荐流程排除示例配套品，优先展示适合参与活动的菜品', '报名后联动菜单位置建议，避免菜品展示位置靠后', '底部展示预计提分阶段，把规则翻译成收益', '报名成功页直接展示分数前后对比，并跳转追踪页'],
    data: ['合成菜品的价格、销量与菜单位置', '示例配套品过滤规则'],
    ev: ['exec_view', 'exec_dish_toggle', 'exec_submit{n,gain}', 'exec_success']
  },
  track: {
    t: '分数追踪 · 做了没 / 涨了没', old: '无——商家做完不知道有没有用', nw: '总分走势 + 子项环比 + <b>上期建议菜品级落地情况</b>（已完成/部分/未动）',
    pts: ['走势图标出银冠/金冠线，让「离目标多远」可视化', '子项环比解释分数为什么变（含 30 天窗口回分）', '<b>菜品级验收</b>：每条建议对比两期快照，自动判「已完成/部分/未动」', '把「最该做还没做」的事置顶，形成下一轮行动'],
    data: ['合成门店多期评分快照', '合成建议完成状态对比'],
    ev: ['track_view', 'track_undone_click']
  },
  bhome: {
    t: 'BD 首页 · 今天先抓哪几家', old: 'BD 靠周报 Excel 手工筛店，不知道哪家离升冠最近、哪家商家根本没动', nw: '名下门店一屏看全：银冠/金冠数、失分项、可增月流水、上期建议落地率 +「三件最该抓的事」',
    pts: ['<b>三件事动态生成</b>：银冠临界（差 ≤10 分且全落地可过线）/ 最大流水机会 / 商家连续没动', '失分项 × 责任方：一眼看出哪些分只能靠 BD 拿（菜单排序、优品菜、爆品打标）', '门店池默认按「可增月流水」排序——BD 的时间投到最值钱的店'],
    data: ['合成 BD 门店集合与待办概览', '合成经营与评分汇总', '合成建议落地快照'],
    ev: ['bd_home_view', 'bd_todo_click{type}', 'bd_shop_click{key}']
  },
  bdshop: {
    t: 'BD 门店池 · 工单总览', old: '无工单概念，派了什么、做没做完全靠群聊', nw: '搜索 / 筛选（临界·有风险·缺口大·没动）/ 排序 + 6 态工单计数 + SLA',
    pts: ['工单 6 态：待派单 → 已派单 → 处理中 → 待验收 → 已通过 / 已驳回', 'SLA：派单 24h 内处理，提交后 T+1 快照核对，T+7 复评分数', '「没动」= 上期 ≥2 条建议且 0 条落地，优先电话催办'],
    data: ['bd_pack.shops[].items / acc', '工单状态（原型为前端状态，生产对接工单 API）'],
    ev: ['bd_pool_filter{f}', 'bd_pool_sort{s}', 'bd_pool_search']
  },
  bdetail: {
    t: '单店整改 · 工单 + 验收闭环', old: 'BD 改完菜单没人核对，商家端分数也不知道为什么变', nw: 'BD 要做的项逐条派单 → 提交验收时自动比对快照 → 通过后同步商家端「已达标」',
    pts: ['<b>验收不靠自报</b>：提交时用两期合成快照核对，未落地菜品直接列出', '驳回可重新派单，形成「派单—处理—核对—复评」闭环', '商家侧项单独列出三态（已完成/部分/未动）+ 一键生成催办话术（使用示例菜名）', '通过后商家端提分计划显示「BD 已通过」，分数同步上涨'],
    data: ['合成门店建议与验收状态', '合成 BD 责任项与操作示例'],
    ev: ['bd_ticket_set{item,st}', 'bd_verify{item,pass}', 'bd_urge_copy{key}']
  }
};
const BPAGES = [['bhome', 'Ⓑ BD 首页'], ['bdshop', 'Ⓑ 门店池 · 工单'], ['bdetail', 'Ⓑ 单店整改']];
function side() {
  const n = NOTE[ST.page] || NOTE.diag;
  const isB = ST.role === 'b';
  const nav = isB ? BPAGES : PAGES;
  const T = (window.__BD__ || {}).total || {};
  const bdCard = `
  <div class="card">
    <h3>BD · ${esc((window.__BD__ || {}).bd || S.bd)}</h3>
    <div style="font-size:12px;line-height:1.8">
      名下 ≥30 单门店 <b>${T.n || 0}</b> 家 · 银冠以上 <b>${T.silver || 0}</b> · 金冠 <b>${T.gold || 0}</b><br>
      失分项 <b>${T.issues || 0}</b> 个 · 可增月流水约 <b>A$${((T.rev || 0) / 1000).toFixed(1)}k</b><br>
      上期建议落地 <b>${T.acc_done || 0}/${T.acc_n || 0}</b>（${T.acc_n ? (T.acc_done / T.acc_n * 100).toFixed(1) : 0}%）
    </div>
  </div>`;
  return `
  <div class="card">
    <div class="pagenav">${nav.map(([k, l]) => `<span class="${ST.page === k ? 'on' : ''}" onclick="${k === 'item' ? "openItem(ST.item||'钩子品')" : k === 'bdetail' ? `openBd(BST.k||window.__DEFAULT__)` : `go('${k}')`}">${l}</span>`).join('')}</div>
  </div>${isB ? bdCard : ''}
  <div class="card">
    <h3>${n.t}</h3>
    <div class="cmp"><div class="old"><b>现状</b>${n.old}</div><div class="nw"><b>改版后</b>${n.nw}</div></div>
    <div class="lbl">设计要点</div><ul>${n.pts.map(x => `<li>${x}</li>`).join('')}</ul>
    <div class="lbl">演示数据字段</div><ul>${n.data.map(x => `<li><code>${x}</code></li>`).join('')}</ul>
    <div class="lbl">埋点</div><div>${n.ev.map(x => `<code style="margin:2px 4px 2px 0;display:inline-block">${x}</code>`).join('')}</div>
  </div>
  <div class="card">
    <h3>样板店 · ${esc(S.name)}</h3>
    <div style="font-size:12px;line-height:1.8">
      ${esc(S.city)} · ${esc(S.cat)}${S.type && S.type === S.type && String(S.type) !== 'NaN' ? `（${esc(S.type)}）` : ''} · BD ${esc(S.bd)}<br>
      质量分 <b>${S.score}</b>（营销 ${S.mkt}/50 · 商品 ${S.prod}/20 · 服务 ${S.svc}/30）· ${S.crown} · 城市第 ${S.rank} 名<br>
      近30天 <b>${S.order}</b> 单（可比同行中位 ${Math.round(B.order_med)}）· 笔单价 ${money(S.price)} vs 同品类 ${money(S.ref_price)}<br>
      菜单 ${S.n_dish} 道，其中 <b>${S.n_zero}</b> 道近30天 0 销量<br>
      失分 ${lost().length} 项 −${lost().reduce((a, i) => a + i.gap, 0)}：自助 ${selfLost().length} 项 −${selfLost().reduce((a, i) => a + i.gap, 0)} · BD ${bdLost().length} 项 −${bdLost().reduce((a, i) => a + i.gap, 0)}<br>
      进店→下单 <b>${P0(B.conv)}</b>（同行中位 ${P0(B.conv_med)}）· 高峰在线 ${P1(B.peak)}（中位 ${P1(B.peak_med)}）
    </div>
  </div>
  <div class="card">
    <h3>北极星指标 & 验证方式</h3>
    <table class="mini"><thead><tr><th>指标</th><th>现状</th><th>改版目标</th></tr></thead><tbody>
      <tr><td>App 报名特价建议落地率</td><td><b>0.06%</b></td><td>≥5%</td></tr>
      <tr><td>「去提分」→ 报名成功转化</td><td>无埋点</td><td>≥30%</td></tr>
      <tr><td>失分项 7 天内被处理比例</td><td>2.5%</td><td>≥20%</td></tr>
      <tr><td>银冠及以上门店占比（同城同品类）</td><td>${S.peer_silver}%</td><td>+3pp/季</td></tr>
    </tbody></table>
    <div class="muted" style="margin-top:6px">建议按城市 A/B 灰度：实验组看新版，对照组保持旧版，4 周后比较菜品级落地率。</div>
  </div>`;
}

/* ===== 路由 / 渲染 / 交互 ===== */
const V = () => $('#view');
loadShop(window.__DEFAULT__);   // 所有 const 初始化后再载店，避免 TDZ
function go(p) { ST.page = p; ST.back = ST.page === 'exec' ? (ST.item ? 'item' : 'plan') : undefined; V().scrollTop = 0; render(); }
function openItem(n) { ST.item = n; ST.page = 'item'; V().scrollTop = 0; render(); }
function render() {
  const map = {home: pHome, diag: pDiag, item: pItem, plan: pPlan, exec: pExec, track: pTrack, bhome: pBdHome, bdshop: pBdShop, bdetail: pBdDetail};
  V().innerHTML = (map[ST.page] || pHome)();
  $('#side').innerHTML = side();
  document.body.classList.toggle('plat', ST.view === 'p');
  renderBig();
  $('#topinfo').textContent = ST.role === 'b' ? `BD ${BP.bd} · ${BP.total.n} 家门店 · 数据 ${BP.dt}` : `${S.name} · ${S.city} · 数据 ${S.dt}`;
  const sel = $('#shopSel'); if (sel && sel.value !== S.key) sel.value = S.key;
  window.SCROLL = V().scrollTop;
}
/* 右侧舞台：商家=说明面板；平台=10-21 Agent 全局诊断台；BD=BD 维度整体诊断。手机框位置固定不动 */
let platReady = false;
function renderBig() {
  const isB = ST.role === 'b', isP = !isB && ST.view === 'p';
  $('#platBig').style.display = isP ? 'block' : 'none';
  $('#big').style.display = isB ? 'block' : 'none';
  $('#side').style.display = isP ? 'none' : '';
  if (isB) { $('#big').innerHTML = bdBig(); bgDraw(); }
  if (isP && window.__PL_UI__) {
    if (!platReady) { platReady = true; __PL_UI__.ready('pOverview'); }
    __PL_UI__.resize();
  }
}
function toast(m) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = m;
  $('#layer').appendChild(el); setTimeout(() => el.remove(), 1600);
}
function showSheet(html) {
  $('#layer').innerHTML = `<div class="sheet" onclick="if(event.target===this)hideSheet()"><div>${html}</div></div>`;
}
function hideSheet() { $('#layer').innerHTML = ''; }
document.addEventListener('click', e => {
  const b = e.target.closest('#viewSeg button');
  if (!b) return;
  if (b.dataset.v === 'b') { toBd(); return; }
  ST.view = b.dataset.v;
  if (ST.role === 'b') { ST.role = 'm'; ST.page = 'home'; }
  syncRole(); render();
});
function syncRole() {
  const on = ST.role === 'b' ? 'b' : ST.view;
  document.querySelectorAll('#viewSeg button').forEach(x => x.classList.toggle('on', x.dataset.v === on));
}
function getDemoState() {
  const shop = SHOPS[DEMO_STORY.key], item = shop.items.find(x => x.name === DEMO_STORY.item);
  const ticket = BDST[DEMO_STORY.key] && BDST[DEMO_STORY.key][DEMO_STORY.item];
  const status = ticket ? ticket.st : 0;
  return {
    key: DEMO_STORY.key,
    shopName: shop.shop.name,
    item: DEMO_STORY.item,
    bd: shop.shop.bd,
    status,
    statusLabel: status ? STG[status] : '未发起',
    scoreBefore: shop.shop.score,
    scoreAfter: status === 4 ? Math.min(100, shop.shop.score + item.gap) : shop.shop.score,
    gain: item.gap
  };
}
window.__DEMO_STATE__ = getDemoState;
function notifyDemoState() {
  window.dispatchEvent(new CustomEvent('demo-state-change'));
  renderDemoGuide();
}
function renderDemoGuide() {
  const panel = document.getElementById('demoGuide');
  if (!demoTourActive || !panel) {
    if (panel) panel.hidden = true;
    return;
  }
  const state = getDemoState();
  const shop = SHOPS[state.key].shop;
  const steps = [
    {name: '商家发现问题', copy: `${shop.name} 当前 ${state.scoreBefore} 分；「${state.item}」还有 ${state.gain} 分可提升。创建本地演示协助单，开始跨角色闭环。`},
    {name: 'BD 处理整改', copy: `工单已${state.status === 1 ? '派单' : '进入处理'}。在 BD 工单中模拟调整菜单排序，生成一份本地演示快照。`},
    {name: '系统核对验收', copy: '演示快照通过后由 BD 验收；验收状态和模拟分数会同步回商家视角。'},
    {name: '平台查看结果', copy: `本次演示结果：${state.statusLabel}，样板店 ${state.scoreBefore} → ${state.scoreAfter} 分（模拟）。平台大盘仍显示预置合成快照，不会把单店模拟结果混入汇总。`}
  ];
  const step = state.status === 0 ? 0 : state.status < 3 ? 1 : state.status === 3 ? 2 : 3;
  const action = state.status === 0
    ? `<button class="btn" onclick="msgBD('${state.item}')">模拟商家发起 BD 协助</button>`
    : state.status < 4
      ? `<button class="btn" onclick="goToDemoBD()">前往 BD 工单</button>`
      : `<button class="btn" onclick="goToDemoMerchant()">看商家端状态</button><button class="btn ghost" onclick="goToDemoPlatform()">打开平台大盘</button>`;
  panel.hidden = false;
  panel.innerHTML = `<div class="demo-guide-head"><span class="demo-guide-step">${step + 1} / 4</span>${steps[step].name}<button class="btn ghost" style="margin-left:auto;padding:4px 9px" onclick="finishDemoGuide()">关闭引导</button></div>
    <div class="demo-guide-copy">${steps[step].copy}</div>
    <div class="demo-guide-actions">${action}<button class="btn ghost" onclick="startGuidedDemo()">从头重播</button><span class="demo-guide-note">所有状态仅保存在当前页面；刷新或重置后恢复样例</span></div>`;
}
function startGuidedDemo() {
  resetDemoState(true);
  demoTourActive = true;
  ST.page = 'item';
  ST.item = DEMO_STORY.item;
  render();
  renderDemoGuide();
}
function finishDemoGuide() {
  demoTourActive = false;
  renderDemoGuide();
}
function goToDemoBD() {
  toBd();
  openBd(DEMO_STORY.key);
  renderDemoGuide();
}
function goToDemoMerchant() {
  toMerchant(DEMO_STORY.key);
  ST.page = 'item';
  ST.item = DEMO_STORY.item;
  render();
  renderDemoGuide();
}
function goToDemoPlatform() {
  ST.role = 'm';
  ST.view = 'p';
  ST.page = 'home';
  syncRole();
  render();
  if (window.__PL_UI__) window.__PL_UI__.showOverview();
  renderDemoGuide();
}
function resetDemoState(keepGuide = false) {
  Object.keys(BDST).forEach(k => delete BDST[k]);
  Object.keys(MEM).forEach(k => delete MEM[k]);
  Object.assign(ST, {page: 'home', tab: 'all', dim: '全部', item: null, sel: {}, enrolled: {}, flipped: {}, done: {}, more: {}, phase: 0, view: 'm', q: '', bdf: 'all', role: 'm', sent: {}});
  BST.k = 'all'; BST.q = ''; BST.sort = 'rev';
  S = null;
  loadShop(DEMO_STORY.key);
  demoTourActive = keepGuide;
  hideSheet();
  syncRole();
  if (window.__PL_UI__) window.__PL_UI__.reset();
  render();
  notifyDemoState();
}
async function copyText(text, successMessage) {
  if (!navigator.clipboard || !navigator.clipboard.writeText) {
    toast('当前浏览器不支持自动复制，请手动选择文字复制');
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(successMessage || '已复制到剪贴板');
    return true;
  } catch (error) {
    console.error('复制到剪贴板失败', error);
    toast('复制失败，请手动选择文字复制');
    return false;
  }
}
function copyTextFromElement(id, successMessage) {
  const element = document.getElementById(id);
  if (!element || !element.innerText.trim()) {
    toast('没有可复制的内容');
    return;
  }
  void copyText(element.innerText, successMessage);
}
window.__APP_UI__ = {copyText, toast};
/* 门店切换器：样式阶段直接查任意已打包门店 */
(function () {
  const sel = $('#shopSel');
  const ks = BP ? BP.shops.map(s => s.key).filter(k => SHOPS[k]) : Object.keys(SHOPS);
  const nm = k => { const s = BP && BP.shops.find(x => x.key === k); return s ? `${s.score}分 · ${s.name.slice(0, 16)}` : SHOPS[k].shop.name; };
  sel.innerHTML = ks.map(k => `<option value="${k}">${esc(nm(k))}</option>`).join('');
  sel.value = S.key;
  sel.onchange = () => { loadShop(sel.value); if (ST.role === 'b') { ST.page = 'bdetail'; } else { ST.page = ST.page === 'item' || ST.page === 'exec' ? 'diag' : ST.page; } render(); };
})();
document.getElementById('startDemoBtn').onclick = startGuidedDemo;
document.getElementById('resetBtn').onclick = () => { resetDemoState(); toast('演示已重置，已回到默认样板店'); };
render();
