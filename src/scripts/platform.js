/* ===== 平台视角大屏（作用域隔离） ===== */
(function () {
const D = window.__PLAT__;
const OWN = {APP:'商家App自助', BD:'BD牵引', OPS:'经营动作·BD督导'};
const OWN_C = {APP:'#16a34a', BD:'#2563eb', OPS:'#d97706'};
const DIM_OF = ['营销力','营销力','营销力','营销力','营销力','商品力','商品力','商品力','商品力','服务力','服务力','服务力','服务力','服务力','服务力','服务力'];
const FULL = [10,10,10,10,10,5,5,5,5,3,3,4,5,5,5,5];
const OWNER_OF = ['APP','APP','APP','BD','BD','BD','BD','BD','BD','OPS','OPS','OPS','OPS','OPS','OPS','OPS'];
const CN = {ALL:'全部演示国家',AU:'AU 澳洲',NZ:'NZ 新西兰',US:'US 美国',CA:'CA 加拿大',UK:'UK 英国',EU:'EU 欧洲',JP:'JP 日本',KP:'KP 韩国',SG:'SG 新加坡'};
// shop 数组下标
const K={key:0,ct:1,id:2,name:3,city:4,bd:5,cat:6,type:7,ord:8,score:9,mkt:10,prod:11,svc:12,crown:13,sp:14,gp:15,acts:16,dish:17,ops:18,acc:19,dops:20};
const fmt = n => (n==null?'—':Number(n).toLocaleString());
const pct = (a,b) => b? (a/b*100).toFixed(1)+'%':'—';
document.getElementById('dtBadge').textContent = `演示数据 · ${D.shops.length} 家合成门店 · ${D.dt}`;
const countries = ['ALL', ...Object.keys(D.overview).filter(k=>k!=='ALL'&&D.overview[k].n>0).sort((a,b)=>D.overview[b].n-D.overview[a].n)];
for (const id of ['ovCountry','sCountry','bCountry','aCountry']) {
  document.getElementById(id).innerHTML = countries.map(c=>`<option value="${c}">${CN[c]||c}</option>`).join('');
}
function __PLTAB(p){ const b=document.querySelector('#platwrap .tabs button[data-p='+p+']'); if(b) b.click(); }
document.querySelectorAll('#platwrap .tabs button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('#platwrap .tabs button').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('#platwrap .page').forEach(p=>p.classList.toggle('on',p.id===b.dataset.p));
  Object.values(charts).forEach(c=>c.resize());
  if (b.dataset.p==='pOverview') renderOverview();
  if (b.dataset.p==='pShop' && !shopInit) renderShopList();
  if (b.dataset.p==='pBD' && !bdInit) renderBD();
  if (b.dataset.p==='pAcc' && !accInit) renderAcc();
});
window.addEventListener('demo-state-change', renderDemoJourney);
const charts = {};
function chart(id){ if(!charts[id]) charts[id]=echarts.init(document.getElementById(id)); return charts[id]; }
window.addEventListener('resize',()=>Object.values(charts).forEach(c=>c.resize()));

function renderDemoJourney(){
  const card=document.getElementById('demoJourney');
  if(!card) return;
  const state=window.__DEMO_STATE__?.();
  if(!state||!state.status){
    card.hidden=true;
    return;
  }
  card.hidden=false;
  card.innerHTML=`<b>跨角色演示工单 · ${esc(state.shopName)} · ${esc(state.item)}</b>
    <div>状态：<strong>${esc(state.statusLabel)}</strong> · ${state.status===4?`模拟分数 ${state.scoreBefore} → ${state.scoreAfter}（+${state.gain}）`:'等待完成 BD 处理与验收'}</div>
    <small>此工单仅保存在当前页面；平台大盘仍是预置合成快照，不会将单店模拟分数计入汇总。</small>`;
}

// ================= ① 大盘 =================
function renderOverview(){
  renderDemoJourney();
  const c = document.getElementById('ovCountry').value;
  const ok = orgKey(c,'ov'), o = (ok && ORG.ov[ok]) || D.overview[c], st = (ok ? ORG.st[ok] : D.item_stat[c]) || {};
  const crowned = o.gold+o.silver;
  document.getElementById('ovKpi').innerHTML = [
    ['门店数', fmt(o.n), `近30天≥10单 ${fmt(o.active)}（${pct(o.active,o.n)}）｜0单 ${fmt(o.zero)}`],
    ['平均质量分', o.score, `满分 100 = 营销力50 + 商品力20 + 服务力30`],
    ['金冠 / 银冠', `${fmt(o.gold)} / ${fmt(o.silver)}`, `冠级率 ${pct(crowned,o.n)}；活跃店冠级率 ${pct(crowned,o.active)}`],
    ['可冲冠门店', fmt(o.one_silver+o.two_silver), `1步冲银 ${fmt(o.one_silver)}｜2步冲银 ${fmt(o.two_silver)}｜1步冲金 ${fmt(o.one_gold)}`]
  ].map(([l,v,s])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');

  // 子项
  const rows = D.items.map((n,i)=>({n,i,cnt:(st[n]||[0,0])[0],gap:(st[n]||[0,0])[1],own:OWNER_OF[i]})).sort((a,b)=>a.gap-b.gap);
  const tot = rows.reduce((s,r)=>s+r.gap,0);
  const byOwn = {APP:0,BD:0,OPS:0}; rows.forEach(r=>byOwn[r.own]+=r.gap);
  const top = rows.slice().reverse().slice(0,3);
  document.getElementById('ovInsight').innerHTML =
   `<b>诊断结论：</b>${CN[c]}${ok?' · '+esc(orgText(c,'ov')):''} ${fmt(o.n)} 家门店平均 <b>${o.score}</b> 分，冠级率 <b>${pct(crowned,o.n)}</b>。`+
   `全盘可提分 <b>${fmt(tot)}</b> 分，其中 <span class="tag APP">商家App自助</span> 占 <b>${pct(byOwn.APP,tot)}</b>、`+
   `<span class="tag BD">BD牵引</span> 占 <b>${pct(byOwn.BD,tot)}</b>、<span class="tag OPS">经营动作</span> 占 <b>${pct(byOwn.OPS,tot)}</b>。`+
   `失分最多的三项：${top.map(r=>`<b>${r.n}</b>（${fmt(r.cnt)}家，${pct(r.gap,tot)}）`).join('、')}。<br>`+
   `<b>抓手：</b>① 特价菜三件套（钩子品/普通特价/硬菜秒杀）均可在商家App菜品维度自助报名，是"零BD成本"的最大提分池；`+
   `② <b>${fmt(o.one_silver)}</b> 家门店只差 1 个动作即可升银冠，应作为 BD 本周第一优先级；`+
   `③ 近30天 0 单门店 ${fmt(o.zero)} 家（${pct(o.zero,o.n)}），质量分对其意义有限，建议先做激活再谈提分。`;

  chart('cItem').setOption({
    grid:{left:100,right:60,top:10,bottom:20},
    tooltip:{trigger:'axis',axisPointer:{type:'shadow'},formatter:p=>{const r=rows[p[0].dataIndex];return `${r.n}（满分${FULL[r.i]}·${DIM_OF[r.i]}）<br>失分门店 ${fmt(r.cnt)} 家<br>可提分 ${fmt(r.gap)}（${pct(r.gap,tot)}）<br>执行方：${OWN[r.own]}`}},
    xAxis:{type:'value',axisLabel:{formatter:v=>v>=1e4?(v/1e4)+'万':v}},
    yAxis:{type:'category',data:rows.map(r=>r.n),axisLabel:{fontSize:12}},
    series:[{type:'bar',data:rows.map(r=>({value:r.gap,itemStyle:{color:OWN_C[r.own]}})),label:{show:true,position:'right',formatter:p=>pct(p.value,tot),fontSize:11}}]
  },true);

  chart('cFunnel').setOption({
    grid:{left:110,right:60,top:5,bottom:5},tooltip:{},
    xAxis:{type:'value',show:false},yAxis:{type:'category',inverse:true,data:['已是金冠','已是银冠','1步冲银冠','2步冲银冠','≥3步冲银冠','规则内无法升冠']},
    series:[{type:'bar',data:o.funnel.map((v,i)=>({value:v,itemStyle:{color:['#f59e0b','#9ca3af','#16a34a','#4ade80','#bbf7d0','#e5e7eb'][i]}})),label:{show:true,position:'right',formatter:p=>fmt(p.value)}}]
  },true);

  const lab=['0-9','10-19','20-29','30-39','40-49','50-59','60-69','70-79','80-89','90-100'];
  chart('cDist').setOption({
    grid:{left:40,right:10,top:30,bottom:25},tooltip:{trigger:'axis'},legend:{top:0,data:['无冠','银冠','金冠']},
    xAxis:{type:'category',data:lab},yAxis:{type:'value'},
    series:[['无冠','#cbd5e1'],['银冠','#9ca3af'],['金冠','#f59e0b']].map(([n,col])=>({name:n,type:'bar',stack:'a',data:o.dist[n],itemStyle:{color:col}}))
  },true);

  const MODN=['经营结果','商品供给','营销活动','流量效率','服务履约','商圈竞争'];
  const ms=D.shops.filter(x=>(c==='ALL'||x[K.ct]===c)&&orgHit(x,'ov')&&x[K.ops]&&x[K.ord]>0);
  const avg=MODN.map((_,i)=>ms.length?Math.round(ms.reduce((a,x)=>a+x[K.ops][x[K.ops].length-1][i],0)/ms.length):0);
  const low=MODN.map((_,i)=>ms.filter(x=>x[K.ops][x[K.ops].length-1][i]<40).length);
  chart('cMods').setOption({tooltip:{trigger:'axis'},grid:{left:70,right:30,top:30,bottom:25},legend:{top:0,data:['板块均分','风险门店占比(<40分)']},
    xAxis:{type:'category',data:MODN},yAxis:[{type:'value',max:100},{type:'value',max:100,axisLabel:{formatter:'{value}%'}}],
    series:[{name:'板块均分',type:'bar',data:avg,itemStyle:{color:'#4f46e5'},label:{show:true,position:'top'}},
            {name:'风险门店占比(<40分)',type:'line',yAxisIndex:1,data:low.map(v=>ms.length?+(v/ms.length*100).toFixed(1):0),itemStyle:{color:'#dc2626'},label:{show:true,formatter:'{c}%'}}]},true);
  const wk=MODN.map((n,i)=>[n,avg[i],low[i]]).sort((a,b)=>a[1]-b[1]);
  document.getElementById('ovMods').innerHTML=`有单门店 ${fmt(ms.length)} 家：最弱板块 <b>${wk[0][0]}</b>（均分 ${wk[0][1]}，${pct(wk[0][2],ms.length)} 门店<40分）、<b>${wk[1][0]}</b>（均分 ${wk[1][1]}）；最强 <b>${wk[5][0]}</b>（${wk[5][1]}）。`;
  const cs = countries.filter(x=>x!=='ALL');
  document.getElementById('ovTable').innerHTML = '<table><tr><th>国家</th><th>门店</th><th>近30天≥10单</th><th>平均分</th><th>金冠</th><th>银冠</th><th>冠级率</th><th>1步冲银</th><th>2步冲银</th><th>1步冲金</th><th>最大失分项</th></tr>'+
   cs.map(x=>{const v=D.overview[x], s=D.item_stat[x]||{}; const mx=Object.entries(s).sort((a,b)=>b[1][1]-a[1][1])[0];
     return `<tr><td><b>${CN[x]}</b></td><td>${fmt(v.n)}</td><td>${fmt(v.active)}</td><td>${v.score}</td><td>${fmt(v.gold)}</td><td>${fmt(v.silver)}</td><td>${pct(v.gold+v.silver,v.n)}</td><td class="green"><b>${fmt(v.one_silver)}</b></td><td>${fmt(v.two_silver)}</td><td>${fmt(v.one_gold)}</td><td>${mx?mx[0]:''}</td></tr>`}).join('')+'</table>';
  if(c!=='ALL') orgTable(c); else document.getElementById('ovTblT').textContent='各国健康度对比';
  document.getElementById('ovNote').textContent = (c==='KP'||c==='SG')?'⚠️ KP/SG 不在 2026 全球规则表覆盖范围内，按线上得分诊断，不输出价格带建议':'';
}
document.getElementById('ovCountry').onchange = renderOverview;

// ================= RM / CM 组织维度 =================
// RM = 大区，CM = 城市。ORG.tree {ct:{rm:[cm..]}}；ORG.ov/st/acc/dacc 按 "R:国家|大区" / "C:国家|城市" 预聚合，结构与 overview / item_stat / acc_ov / dacc_ov 完全一致
const ORG = D.org || { tree: {}, ov: {}, st: {}, acc: {}, dacc: {}, bdorg: {}, lab: {}, c2r: {} };
const C2R = ORG.c2r || {};
function sRM(s) { return C2R[s[K.ct] + '|' + s[K.city]] || (s[K.ct] + '-无大区'); }
function orgLab(p, ct, v) { return (ORG.lab || {})[p + ':' + ct + '|' + v] || v; }
function rmShort(ct, r) { return orgLab('R', ct, r).replace(ct + '-', ''); }
function orgVal(pfx) {
  const rs = document.getElementById(pfx + 'RM'), cs = document.getElementById(pfx + 'CM');
  return { rm: rs ? rs.value : '', cm: cs ? cs.value : '' };
}
// 当前筛选对应的预聚合键（null = 不限，用国家口径）
function orgKey(country, pfx) {
  if (country === 'ALL') return null;
  const { rm, cm } = orgVal(pfx);
  if (cm) return 'C:' + country + '|' + cm;
  if (rm) return 'R:' + country + '|' + rm;
  return null;
}
// 门店是否落在当前 RM/CM 范围
function orgHit(s, pfx) {
  const { rm, cm } = orgVal(pfx);
  if (cm && s[K.city] !== cm) return false;
  if (rm && sRM(s) !== rm) return false;
  return true;
}
function orgText(country, pfx) {
  const { rm, cm } = orgVal(pfx);
  if (cm) return `CM · ${orgLab('C', country, cm)}（RM · ${rmShort(country, C2R[country + '|' + cm] || rm)}）`;
  if (rm) return `RM · ${rmShort(country, rm)}（${((ORG.tree[country] || {})[rm] || []).length} 个城市）`;
  return '';
}
function fillOrg(country, pfx) {
  const rs = document.getElementById(pfx + 'RM');
  if (!rs) return;
  const tree = ORG.tree[country] || {}, rl = Object.keys(tree), prev = rs.value;
  rs.disabled = country === 'ALL';
  rs.innerHTML = country === 'ALL' ? '<option value="">RM（先选国家）</option>'
    : '<option value="">全部 RM</option>' + rl.map(r => `<option value="${esc(r)}">RM · ${esc(rmShort(country, r))}</option>`).join('');
  rs.value = rl.includes(prev) ? prev : '';
  fillCM(country, pfx, true);
}
function fillCM(country, pfx, keep) {
  const cs = document.getElementById(pfx + 'CM');
  if (!cs) return;
  const tree = ORG.tree[country] || {}, { rm } = orgVal(pfx), prev = keep ? cs.value : '';
  const list = rm ? (tree[rm] || []) : Object.values(tree).flat();
  cs.disabled = country === 'ALL';
  cs.innerHTML = country === 'ALL' ? '<option value="">CM（先选国家）</option>'
    : '<option value="">全部 CM</option>' + list.map(x => `<option value="${esc(x)}">CM · ${esc(orgLab('C', country, x))}</option>`).join('');
  cs.value = list.includes(prev) ? prev : '';
}
// 国家变 → 重置 RM/CM；RM 变 → 收窄 CM；任一变化都重渲染
function bindOrg(pfx, countryId, rerender) {
  const c = document.getElementById(countryId), rs = document.getElementById(pfx + 'RM'), cs = document.getElementById(pfx + 'CM');
  fillOrg(c.value, pfx);
  c.addEventListener('change', () => fillOrg(c.value, pfx));   // 国家原有 onchange 负责重渲染
  if (rs) rs.onchange = () => { fillCM(c.value, pfx); rerender(); };
  if (cs) cs.onchange = () => { const r = C2R[c.value + '|' + cs.value]; if (cs.value && rs && !rs.value && r) { rs.value = r; fillCM(c.value, pfx, true); } rerender(); };
}
// BD 是否落在当前 RM/CM 范围（任一名下城市命中即算）
function bdIn(ct, bd, pfx) {
  const { rm, cm } = orgVal(pfx), o = ORG.bdorg[ct + '|' + bd];
  if (!rm && !cm) return true;
  if (!o) return false;
  return o[2].some(x => (!cm || x === cm) && (!rm || C2R[ct + '|' + x] === rm));
}
// 大盘底部表：选了国家后改为「RM 对比」，选了 RM 后改为「该 RM 下各 CM 对比」
function orgTable(c) {
  const { rm, cm } = orgVal('ov'), tree = ORG.tree[c] || {};
  const lv = rm || cm ? 'C' : 'R';
  const ks = lv === 'R' ? Object.keys(tree) : (rm ? tree[rm] : [cm]).filter(Boolean);
  document.getElementById('ovTblT').textContent = lv === 'R' ? `${CN[c] || c} · 各 RM（大区）健康度对比` : `RM · ${rmShort(c, rm || C2R[c + '|' + cm])} · 各 CM（城市）健康度对比`;
  const rows = ks.map(x => ({ x, v: ORG.ov[lv + ':' + c + '|' + x], s: ORG.st[lv + ':' + c + '|' + x] || {} })).filter(r => r.v).sort((a, b) => b.v.n - a.v.n);
  const tot = rows.reduce((a, r) => a + r.v.n, 0);
  document.getElementById('ovTable').innerHTML = `<table><tr><th>${lv === 'R' ? 'RM（大区）' : 'CM（城市）'}</th><th>门店</th><th>占比</th><th>近30天≥10单</th><th>平均分</th><th>金冠</th><th>银冠</th><th>冠级率</th><th>1步冲银</th><th>2步冲银</th><th>1步冲金</th><th>最大失分项</th></tr>` +
    rows.map(({ x, v, s }) => {
      const mx = Object.entries(s).sort((a, b) => b[1][1] - a[1][1])[0];
      const on = lv === 'C' && x === cm;
      return `<tr class="click${on ? ' on' : ''}" onclick="__PL_UI__.orgPick('${lv}','${esc(x).replace(/'/g, "\\'")}')"><td><b>${lv === 'R' ? 'RM · ' + esc(rmShort(c, x)) : 'CM · ' + esc(orgLab('C', c, x))}</b>${lv === 'R' ? `<br><span class="muted">${(tree[x] || []).length} 个城市</span>` : ''}</td><td>${fmt(v.n)}</td><td>${pct(v.n, tot)}</td><td>${fmt(v.active)}</td><td>${v.score}</td><td>${fmt(v.gold)}</td><td>${fmt(v.silver)}</td><td><b>${pct(v.gold + v.silver, v.n)}</b></td><td class="green"><b>${fmt(v.one_silver)}</b></td><td>${fmt(v.two_silver)}</td><td>${fmt(v.one_gold)}</td><td>${mx ? mx[0] : ''}</td></tr>`;
    }).join('') + '</table><div class="muted" style="margin-top:6px;font-size:12px">点击行可下钻：RM → 其下各 CM。RM = 大区、CM = 城市，划分口径由演示数据提供。</div>';
}
function orgPick(lv, x) {
  const c = document.getElementById('ovCountry').value;
  if (lv === 'R') { document.getElementById('ovRM').value = x; fillCM(c, 'ov'); }
  else { document.getElementById('ovCM').value = x; }
  renderOverview();
}

// ================= ② 单店诊断 =================
let shopInit=false, shopRows=[], shopPage=0; const PS=50;
function filterShops(){
  const c=document.getElementById('sCountry').value, q=document.getElementById('sQuery').value.trim().toLowerCase();
  const cr=document.getElementById('sCrown').value, pot=document.getElementById('sPot').value, ac=document.getElementById('sAct').value;
  return D.shops.filter(s=>{
    if(c!=='ALL'&&s[K.ct]!==c) return false;
    if(!orgHit(s,'s')) return false;
    if(cr&&s[K.crown]!==cr) return false;
    if(ac==='a'&&s[K.ord]<10) return false; if(ac==='z'&&s[K.ord]!==0) return false;
    if(pot){ const n=pathLength(s,'silver')||99, g=pathLength(s,'gold')||99;
      if(pot==='1'&&!(s[K.crown]==='无冠'&&n===1)) return false;
      if(pot==='2'&&!(s[K.crown]==='无冠'&&n===2)) return false;
      if(pot==='g1'&&!(s[K.crown]!=='金冠'&&g===1)) return false; }
    if(q && !(String(s[K.id]).includes(q)||s[K.name].toLowerCase().includes(q)||s[K.bd].toLowerCase().includes(q))) return false;
    return true;
  });
}
function renderShopList(){
  shopInit=true; shopRows=filterShops(); shopPage=0;
  shopRows.sort((a,b)=>{ const pa=a[K.crown]==='无冠'?pathLength(a,'silver')||9:9, pb=b[K.crown]==='无冠'?pathLength(b,'silver')||9:9; return pa-pb || b[K.ord]-a[K.ord]; });
  document.getElementById('sCount').textContent=`共 ${fmt(shopRows.length)} 家（按冲冠步数、单量排序）`;
  drawShopPage();
}
function drawShopPage(){
  const rs=shopRows.slice(shopPage*PS,(shopPage+1)*PS);
  document.getElementById('sTable').innerHTML='<tr><th>国家</th><th>店铺</th><th>BD</th><th>30天单</th><th>质量分</th><th>营销/商品/服务</th><th>冠级</th><th>冲冠</th></tr>'+
   rs.map((s,i)=>{const silver=pathLength(s,'silver'), gold=pathLength(s,'gold');
     return `<tr class="click" onclick="__PL_UI__.showShop('${s[K.key]}')"><td>${s[K.ct]}</td><td><b>${esc(s[K.name])}</b><br><span class="muted">${s[K.id]}·${esc(s[K.city])}</span></td><td>${esc(s[K.bd])}</td><td>${fmt(s[K.ord])}</td><td><b>${s[K.score]}</b></td><td>${s[K.mkt]} / ${s[K.prod]} / ${s[K.svc]}</td><td><span class="tag ${s[K.crown]}">${s[K.crown]}</span></td><td>${s[K.crown]==='无冠'?(silver?`<span class="green">${silver}步→银</span>`:'<span class="muted">—</span>'):(s[K.crown]==='银冠'&&gold?`<span class="green">${gold}步→金</span>`:'')}</td></tr>`}).join('');
  const pages=Math.ceil(shopRows.length/PS);
  document.getElementById('sPager').innerHTML=`<button onclick="__PL_UI__.pg(-1)">上一页</button><span>${shopPage+1}/${pages||1}</span><button onclick="__PL_UI__.pg(1)">下一页</button>`;
}
['sCountry','sCrown','sPot','sAct'].forEach(id=>document.getElementById(id).onchange=renderShopList);
let qt; document.getElementById('sQuery').oninput=()=>{clearTimeout(qt);qt=setTimeout(renderShopList,250)};
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
const SHOP_IDX = {}; D.shops.forEach((s,i)=>SHOP_IDX[s[K.key]]=i);
function isPlaceholder(value){return !value||/^(演示|示例)/.test(String(value).trim())}
function copyField(item,field,value){
  const fallback=(window.__DEMO_ITEM_COPY__||{})[item]?.[field];
  return isPlaceholder(value)?(fallback||'待按演示快照核实'):value;
}
function crownPath(s,target){
  const stored=s[target==='silver'?K.sp:K.gp];
  if(!isPlaceholder(stored)) return stored;
  const targetScore=target==='silver'?60:70;
  const actions=buildActs(s).filter(a=>a.gap>0);
  const chosen=[];
  let scoreGain=0, marketingGain=0;
  const pick=(action)=>{
    chosen.push(action);
    scoreGain+=action.gap;
    if(action.i<5) marketingGain+=action.gap;
  };
  if(s[K.mkt]<25){
    const marketing=actions.filter(a=>a.i<5).sort((a,b)=>b.gap-a.gap);
    while(s[K.mkt]+marketingGain<25&&marketing.length){
      const next=marketing.shift();
      if(!chosen.includes(next)) pick(next);
    }
  }
  const remaining=actions.filter(a=>!chosen.includes(a)).sort((a,b)=>b.gap-a.gap);
  while(s[K.score]+scoreGain<targetScore&&remaining.length) pick(remaining.shift());
  if(s[K.mkt]+marketingGain<25||s[K.score]+scoreGain<targetScore) return '';
  return chosen.map(a=>a.item).join(' → ');
}
function pathLength(s,target){
  const path=crownPath(s,target);
  return path?path.split('→').length:0;
}

function dishTip(itemIdx, s){
  // 取该子项的前 2 条菜品操作作为行动卡片提示（完整清单见「菜品操作清单」子页）
  const ops=(s?expandOps(s):[]).filter(o=>o[0]===itemIdx).slice(0,2);
  if(!ops.length) return '';
  return ops.map(o=>{const c=D.dcodes[DOPS_CODE[o[1]]]||[''];return `🍽 ${o[2]?'<b>'+esc(o[2])+'</b>：':''}${esc(dTxt(c[0],o,s))}`}).join('<br>');
}
function buildActs(s){
  return s[K.acts].map(a=>{
    const item=D.items[a[0]];
    return {i:a[0],item,gap:a[1],own:a[2],eff:a[3],cause:copyField(item,'cause',D.causes[a[4]]),act:copyField(item,'action',D.actions[a[5]]),metric:a[6],target:copyField(item,'target',D.targets[a[7]])};
  });
}
function showShop(key){
  const s=D.shops[SHOP_IDX[key]]; const acts=buildActs(s); const d=s[K.dish]||{};
  const silverPath=crownPath(s,'silver'), goldPath=crownPath(s,'gold');
  const dimBar=(n,v,full,col)=>`<div class="dim"><span>${n}</span><div class="bar"><i style="width:${Math.min(100,v/full*100)}%;background:${col}"></i></div><span><b>${v}</b>/${full}</span></div>`;
  const gapBy={APP:0,BD:0,OPS:0}; acts.forEach(a=>gapBy[a.own]+=a.gap);
  const path = s[K.crown]==='金冠' ? '<div class="path">🏆 已是<b>金冠</b>，重点是<b>守分</b>：服务力扣分项 30 天滚动，避免新增缺货/不接单/食安问题。</div>'
    : `<div class="path">${s[K.crown]==='无冠'?(silverPath?`🥈 银冠参考路径（≥60分且营销力≥25）：<b>${esc(silverPath)}</b>`:'🥈 当前示例提分空间不足以覆盖银冠门槛，需先核对规则与扣分项') : ''}
      ${goldPath?`<br>🥇 金冠参考路径（≥70分且营销力≥25）：<b>${esc(goldPath)}</b>`:''}<br><span class="muted">路径按当前可提分项估算，不是结果承诺；冠级还需店铺评分≥4（本数据未含评分，需BD核实）。</span></div>`;
  const zero = s[K.ord]===0 ? '<div class="insight">⚠️ 该店近30天 0 单：结果类子项（销量门槛、爆品率、新客）无法达成，优先做<b>激活</b>（营业时长、上架特价菜引流），再推进质量分。</div>':'';
  const head=`<h3 style="font-size:16px">${esc(s[K.name])} <span class="tag ${s[K.crown]}">${s[K.crown]}</span></h3>
   <div class="muted" style="margin-bottom:10px">${s[K.ct]} · ID ${s[K.id]} · ${esc(s[K.city])} · ${esc(s[K.cat])}/${esc(s[K.type])} · BD ${esc(s[K.bd])} · 近30天 ${fmt(s[K.ord])} 单 · 菜品 ${d.n_dish??'—'} 道</div>
`;
  const diagHtml=`
   <div class="grid g2"><div>
     <div style="font-size:34px;font-weight:800">${s[K.score]}<span style="font-size:14px;color:#9ca3af"> / 100</span></div>
     <div class="muted">可提分：<span class="tag APP">App自助 +${gapBy.APP}</span> <span class="tag BD">BD +${gapBy.BD}</span> <span class="tag OPS">经营 +${gapBy.OPS}</span></div>
   </div><div>
     ${dimBar('营销力',s[K.mkt],50,'#4f46e5')}${dimBar('商品力',s[K.prod],20,'#0891b2')}${dimBar('服务力',s[K.svc],30,'#16a34a')}
   </div></div>
   ${zero}${path}
   <h3>📋 行动卡片（含根因 · 方案 · 具体菜品）</h3>
   ${acts.length?acts.map((a,n)=>{const t=dishTip(a.i,s);return `<div class="act"><div class="n">${n+1}</div><div>
      <b>${a.item}</b> <span class="tag ${a.own}">${OWN[a.own]}</span> <span class="muted">${DIM_OF[a.i]} · 难度${'●'.repeat(a.eff)}${'○'.repeat(3-a.eff)}</span>
      <div class="c">根因：${esc(a.cause)}</div><div class="a">✅ ${esc(a.act)}</div>${t?`<div class="dish">${t}</div>`:''}
     </div><div class="gap">+${a.gap}</div></div>`}).join(''):'<div class="green">🎉 16 项全部满分</div>'}
   <h3 style="margin-top:14px">💬 一键话术 <button class="btn" onclick="__PL_UI__.copyMsg('${key}','m')">复制·给商家</button> <button class="btn" onclick="__PL_UI__.copyMsg('${key}','b')">复制·给BD</button></h3>
   <pre class="msg" id="msg_${key}">${esc(merchantMsg(s,acts,d))}</pre>`;
  document.getElementById('sDetail').innerHTML = head +
   `<div class="subtabs"><button class="on" data-v="ops">📊 店铺经营概览</button><button data-v="diag">🩺 质量分诊断与提分</button><button data-v="dish">🍽 菜品操作清单</button><button data-v="acc">✅ 验收闭环</button></div>
    <div class="sv on" id="sv_ops">${opsHtml(s)}</div><div class="sv" id="sv_diag">${prioHtml(s,acts)}${diagHtml}</div><div class="sv" id="sv_dish">${dishOpsHtml(s,acts)}</div><div class="sv" id="sv_acc">${accHtml(s,acts)}${dishAccHtml(s)}</div>`;
  document.querySelectorAll('#sDetail .subtabs button').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#sDetail .subtabs button').forEach(x=>x.classList.toggle('on',x===b));
    document.querySelectorAll('#sDetail .sv').forEach(x=>x.classList.toggle('on',x.id==='sv_'+b.dataset.v));
    if(b.dataset.v==='ops') drawRadar(s); });
  drawRadar(s);
}
function merchantMsg(s,acts,d){
  const app=acts.filter(a=>a.own==='APP').slice(0,3), other=acts.filter(a=>a.own!=='APP').slice(0,3);
  let m=`【${s[K.name]}】质量分诊断（${D.dt}）\n当前 ${s[K.score]} 分（营销力${s[K.mkt]}/商品力${s[K.prod]}/服务力${s[K.svc]}），${s[K.crown]}。\n`;
  const silverPath=crownPath(s,'silver');
  if(s[K.crown]==='无冠'&&silverPath) m+=`👉 示例提分路径：${silverPath}。完成后仍需按更新快照核验银冠条件。\n`;
  if(app.length){ m+=`\n一、您在商家App即可自助完成（菜品维度活动报名）：\n`; app.forEach((a,i)=>{m+=`${i+1}. ${a.item}（+${a.gap}分）：${a.act}\n`; const t=dishTip(a.i,s); if(t) m+=`   ${t.replace(/<[^>]+>/g,'')}\n`;}); }
  if(other.length){ m+=`\n二、需要配合调整的经营动作：\n`; other.forEach((a,i)=>{m+=`${i+1}. ${a.item}（+${a.gap}分）：${a.act}\n`;}); }
  return m;
}
function copyMsg(key,type){
  const s=D.shops[SHOP_IDX[key]], acts=buildActs(s), d=s[K.dish]||{};
  const txt = type==='m' ? merchantMsg(s,acts,d) :
    `[BD跟进] ${s[K.ct]} ${s[K.id]} ${s[K.name]}｜${s[K.score]}分 ${s[K.crown]}｜银冠参考路径：${crownPath(s,'silver')||'暂不可达'}\n`+acts.filter(a=>a.own!=='APP').map((a,i)=>`${i+1}. ${a.item} +${a.gap}：${a.cause} → ${a.act}`).join('\n');
  document.getElementById('msg_'+key).textContent=txt;
  if(window.__APP_UI__?.copyText) void window.__APP_UI__.copyText(txt,'话术已复制');
  else console.error('平台话术复制失败：复制服务未就绪');
}

// ================= ③ BD =================
let bdInit=false;
function renderBD(){
  bdInit=true;
  const c=document.getElementById('bCountry').value, q=document.getElementById('bQuery').value.trim().toLowerCase();
  const m={};
  D.shops.forEach(s=>{ if(c!=='ALL'&&s[K.ct]!==c) return; if(!orgHit(s,'b')) return; const b=s[K.bd]||'(未分配)'; if(q&&!b.toLowerCase().includes(q)) return;
    const k=s[K.ct]+'|'+b; const o=m[k]||(m[k]={ct:s[K.ct],bd:b,n:0,gold:0,silver:0,s1:0,s2:0,g1:0,bdgap:0,act:0});
    o.n++; if(s[K.crown]==='金冠')o.gold++; if(s[K.crown]==='银冠')o.silver++; if(s[K.ord]>=10)o.act++;
    const n=pathLength(s,'silver'), g=pathLength(s,'gold'); if(s[K.crown]==='无冠'&&n===1)o.s1++; if(s[K.crown]==='无冠'&&n===2)o.s2++;
    if(s[K.crown]!=='金冠'&&g===1)o.g1++;
    s[K.acts].forEach(a=>{if(a[2]==='BD')o.bdgap+=a[1]}); });
  const rs=Object.values(m).sort((a,b)=>(b.s1+b.s2)-(a.s1+a.s2)||b.n-a.n).slice(0,300);
  document.getElementById('bTable').innerHTML='<tr><th>国家</th><th>BD</th><th>门店</th><th>活跃</th><th>金/银</th><th>1步冲银</th><th>2步冲银</th><th>1步冲金</th></tr>'+
    rs.map(o=>`<tr class="click" onclick="__PL_UI__.showBD('${o.ct}','${esc(o.bd).replace(/'/g,"\\'")}')"><td>${o.ct}</td><td><b>${esc(o.bd)}</b></td><td>${o.n}</td><td>${o.act}</td><td>${o.gold}/${o.silver}</td><td class="green"><b>${o.s1}</b></td><td>${o.s2}</td><td>${o.g1}</td></tr>`).join('');
}
function showBD(ct,bd){
  const list=D.shops.filter(s=>s[K.ct]===ct&&(s[K.bd]||'(未分配)')===bd);
  const hot=list.filter(s=>(s[K.crown]==='无冠'&&pathLength(s,'silver')>0&&pathLength(s,'silver')<=2)||(s[K.crown]==='银冠'&&pathLength(s,'gold')>0&&pathLength(s,'gold')<=2))
    .sort((a,b)=>(a[K.crown]==='无冠'?pathLength(a,'silver'):pathLength(a,'gold'))-(b[K.crown]==='无冠'?pathLength(b,'silver'):pathLength(b,'gold'))||b[K.score]-a[K.score]);
  const cnt={}; list.forEach(s=>s[K.acts].forEach(a=>{if(a[2]!=='APP'){const n=D.items[a[0]];cnt[n]=(cnt[n]||0)+1}}));
  const topItems=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,5);
  document.getElementById('bDetail').innerHTML=`<h3 style="font-size:16px">${esc(bd)}（${ct}）· ${list.length} 家门店</h3>
   <div class="insight"><b>本周作战重点：</b>名下 <b>${hot.length}</b> 家门店 ≤2 步可升冠。BD 需牵引的高频失分项：${topItems.map(([n,c])=>`${n}(${c}家)`).join('、')}。<br>
   建议：先推 <b>菜单排序</b>（10 分钟可改完、+5分）与 <b>定额招商</b>（+10分）；同步提醒商家在 App 自助报名特价菜。</div>
   <table><tr><th>店铺</th><th>分/冠</th><th>升冠路径</th><th>BD 要做的事</th></tr>${hot.slice(0,80).map(s=>{
     const acts=buildActs(s).filter(a=>a.own!=='APP').slice(0,2);
     const path=s[K.crown]==='无冠'?crownPath(s,'silver'):crownPath(s,'gold');
     return `<tr class="click" onclick="__PL_UI__.gotoShop('${s[K.key]}')"><td><b>${esc(s[K.name])}</b><br><span class="muted">${s[K.id]}</span></td><td>${s[K.score]} <span class="tag ${s[K.crown]}">${s[K.crown]}</span></td><td>${s[K.crown]==='无冠'?'→银：':'→金：'}${esc(path||'暂不可达')}</td><td>${acts.map(a=>`<span class="tag ${a.own}">${a.item}+${a.gap}</span>`).join(' ')||'<span class="muted">全部可商家自助</span>'}</td></tr>`}).join('')}</table>
   ${hot.length>80?`<div class="muted" style="margin-top:6px">仅展示前 80 家，其余示例门店未展开。</div>`:''}`;
}
document.getElementById('bCountry').onchange=renderBD;
let bt; document.getElementById('bQuery').oninput=()=>{clearTimeout(bt);bt=setTimeout(renderBD,250)};

// ================= 单店 · 店铺经营概览（6 板块） =================
const MODS=['经营结果','商品供给','营销活动','流量效率','服务履约','商圈竞争'];
const P=x=>x==null?'—':(x*100).toFixed(x<0.1&&x>0?1:0)+'%';
const N=x=>x==null?'—':Number(x).toLocaleString(undefined,{maximumFractionDigits:2});
const lv=x=>x>=70?'lv-g':(x>=40?'lv-y':'lv-r');
const lvT=x=>x>=70?'健康':(x>=40?'待提升':'风险');
function opsVal(s){ const o=s[K.ops]; if(!o) return null; const v={}; D.ops_fields.forEach((f,i)=>v[f]=o[i]); v.mods=o[o.length-1]; return v; }
function benchOf(s){ return D.city[s[K.ct]+'|'+s[K.city]]||D.city[s[K.ct]+'|ALL']||null; }
function mod(title,score,kv,verdict){
  return `<div class="mod"><h4>${title}<span class="sc ${lv(score)}">${score} 分 · ${lvT(score)}</span></h4>
   <div class="kv">${kv.map(([l,v])=>`<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
   <div class="verdict">${verdict}</div></div>`;
}

function opsHtml(s){
  const v=opsVal(s); if(!v) return '<div class="muted">该店暂无经营数据</div>';
  const b=benchOf(s), m=v.mods, cur=s[K.ct];
  const ord=v.order_num||0, dish=v.n_dish, zero=v.n_zero;
  const priceGap = (v.last_month_single_price&&v.last_month_reference_single_price)? v.last_month_single_price/v.last_month_reference_single_price-1 : null;
  // 1 经营结果
  const r1 = ord===0 ? '🔴 近30天 0 单，处于<b>沉睡</b>状态：先查营业状态/菜单/起送价，配钩子品引流激活。'
    : `近30天 <b>${N(ord)}</b> 单，同城排名 <b>前${Math.max(1,100-(v.ord_pct||0))}%</b>（同城有单门店中位 ${N(v.peer_ord_med)} 单）。`+
      (priceGap!=null?` 笔单价 ${N(v.last_month_single_price)}，较同品类参考${priceGap>=0?'高':'低'} <b>${P(Math.abs(priceGap))}</b>${priceGap<-0.2?'，可通过套餐/加购提客单':''}${priceGap>0.3?'，价格偏高，需靠特价菜降低决策门槛':''}。`:'')+
      (v.open_days_month!=null&&v.open_days_month<25?` ⚠️ 近30天仅营业 <b>${v.open_days_month}</b> 天。`:'');
  // 2 商品供给
  const r2 = (dish?`菜品 <b>${dish}</b> 道，其中近30天 0 销量 <b>${zero}</b> 道（${P(zero/dish)}）。`:'')+
    (dish>80?' 菜单偏长，建议精简到 40–60 道。':'')+
    (v.top5_in10!=null&&v.top5_in10<0.8?` 销量TOP5仅 ${P(v.top5_in10)} 在菜单前10位，<b>热销菜被埋</b>。`:'')+
    (v.has_sign===0?' 无「招牌」打标菜。':'')+` TOP10 销量集中度 ${P(v.hot_product_sale_rate)}。`;
  // 3 营销活动
  const sp=[['钩子品',v.d30_gzp_product_sale_cnt],['普通特价',v.d30_hight_product_sale_cnt],['硬菜秒杀',v.d30_low_product_sale_cnt]];
  const r3 = `特价菜近30天销量：${sp.map(([n,x])=>`${n} <b>${x??0}</b>`).join(' / ')}；套餐订单 <b>${v.combine_cnt??0}</b>；定额招商订单渗透 ${P(v.invitation_order_rate)}。`+
    (b&&b[6]!=null?` 同城特价菜商户渗透 ${P(b[6])}、套餐 ${P(b[7])}、定额 ${P(b[8])}。`:'')+
    (s[K.mkt]<25?` <b class="red">营销力 ${s[K.mkt]}<25，冠级硬门槛未过</b>。`:'');
  // 4 流量效率
  const r4 = `近30天店铺曝光 <b>${N(v.shop_export_cnt)}</b>（同城分位 ${v.expo_pct??'—'}），曝光进店率 <b>${P(v.expo_enter_transfrom_rate)}</b>（同城中位 ${P(v.peer_enter_med)}）。`+
    (v.expo_pct!=null&&v.expo_pct<40?' 曝光不足：质量分冠级标签与特价菜标签是主要加权，先补营销力。':'')+
    (v.enter_pct!=null&&v.enter_pct<40?' 进店率偏低：检查店招图、头图菜品、起送价与配送费。':'')+
    ` 门店新客占比 ${P(v.shop_new_user_rate)}，新客60天留存 ${P(v.shop_new_user_left_60_rate)}。`;
  // 5 服务履约
  const bad=[['缺货',v.shortage_goods_cnt],['错漏洒',v.leakage_cnt],['食安',v.food_safety_cnt],['不接单',v.shop_duty_not_receive_cnt]].filter(x=>x[1]>0);
  const r5 = `出餐点击率 <b>${P(v.dining_out_click_rate)}</b>（≥80%达标），出餐超时率 ${P(v.dining_out_timeout_rate)}，高峰营业占比 ${P(v.high_open_rate)}（≥90%达标）。`+
    (bad.length?` <b class="red">近30天商责：${bad.map(([n,x])=>n+x+'单').join('、')}</b>。`:' 近30天无商责缺货/错漏洒/食安/不接单。');
  // 6 商圈竞争
  const comp = b&&b[10]&&b[10].length ? b[10].map(([n,x])=>`${n} ${P(x)}`).join('、') : '—';
  const r6 = `同城 ${N(v.city_n)} 家门店中质量分排名第 <b>${N(v.city_shop_score_rank)}</b>（超越 ${v.score_pct??'—'}% 同行）。`+
    (b?` 城市 ${D.bench_month} 店均单产 ${N(b[2])} 单/月、笔单价 ${N(b[3])}；用户在竞对下单占比 <b>${P(b[9])}</b>（${comp}）。`:'')+
    (v.shop_upload_price_rate!=null?` 本店加价率 ${P(v.shop_upload_price_rate)}（同城中位 ${P(v.peer_markup_med)}）${v.shop_upload_price_rate-(v.peer_markup_med||0)>0.08?'，<b>明显偏高，价格竞争力弱</b>':''}。`:'');
  const kv1=[['近30天订单',N(ord)],['日均单',N(v.avg_order_cnt)],['同城单量分位',v.ord_pct??'—'],['上月笔单价',N(v.last_month_single_price)],['品类参考笔单价',N(v.last_month_reference_single_price)],['营业天数',v.open_days_month??'—']];
  const kv2=[['菜品数',dish??'—'],['0销量菜',zero??'—'],['180天动销率',P(v.product_sale_rate_180)],['TOP5在前10位',P(v.top5_in10)],['前20位优品率',P(v.top20_product_premium_rate)],['招牌菜数',v.has_sign??'—']];
  const kv3=[['营销力',s[K.mkt]+'/50'],['钩子品销量',v.d30_gzp_product_sale_cnt??0],['普通特价销量',v.d30_hight_product_sale_cnt??0],['秒杀销量',v.d30_low_product_sale_cnt??0],['套餐订单',v.combine_cnt??0],['定额渗透',P(v.invitation_order_rate)]];
  const kv4=[['店铺曝光',N(v.shop_export_cnt)],['曝光分位',v.expo_pct??'—'],['曝光进店率',P(v.expo_enter_transfrom_rate)],['同城进店率中位',P(v.peer_enter_med)],['新客占比',P(v.shop_new_user_rate)],['新客60天留存',P(v.shop_new_user_left_60_rate)]];
  const kv5=[['服务力',s[K.svc]+'/30'],['出餐点击率',P(v.dining_out_click_rate)],['出餐超时率',P(v.dining_out_timeout_rate)],['高峰营业',P(v.high_open_rate)],['缺货/错漏',`${v.shortage_goods_cnt??0} / ${v.leakage_cnt??0}`],['食安/不接单',`${v.food_safety_cnt??0} / ${v.shop_duty_not_receive_cnt??0}`]];
  const kv6=[['同城质量分排名',`${N(v.city_shop_score_rank)}/${N(v.city_n)}`],['城市店均单产',b?N(b[2]):'—'],['城市笔单价',b?N(b[3]):'—'],['城市动销商户',b?N(b[1]):'—'],['竞对下单占比',b?P(b[9]):'—'],['本店加价率',P(v.shop_upload_price_rate)]];
  const weak = MODS.map((n,i)=>[n,m[i]]).sort((a,b)=>a[1]-b[1]).slice(0,2);
  return `<div class="grid" style="grid-template-columns:260px 1fr;gap:12px;align-items:center">
     <div id="radar_${s[K.key]}" style="height:240px"></div>
     <div class="insight" style="margin:0"><b>经营画像：</b>${ord===0?'沉睡门店，':''}最弱两板块为 <b>${weak[0][0]}(${weak[0][1]})</b>、<b>${weak[1][0]}(${weak[1][1]})</b>。<br>
       ${weak.map(([n])=>({经营结果:'→ 单量偏低，先做引流（钩子品/新客立减），营销力补到25以上拿冠级流量加权',商品供给:'→ 精简菜单、热销菜上移、打招牌，同时提升商品力得分',营销活动:'→ 特价菜三件套在商家App自助报名即可，零BD成本最快提分',流量效率:'→ 曝光低靠冠级/活动标签；进店率低优化店招头图与起送价',服务履约:'→ 出餐点击/高峰营业是最易回收的服务分，商责问题30天滚动可恢复',商圈竞争:'→ 同城排名靠后，需对标头部门店的价格与活动力度'}[n])).join('<br>')}</div></div>
   ${mod('① 经营结果',m[0],kv1,r1)}${mod('② 商品供给',m[1],kv2,r2)}${mod('③ 营销活动',m[2],kv3,r3)}
   ${mod('④ 流量效率',m[3],kv4,r4)}${mod('⑤ 服务履约',m[4],kv5,r5)}${mod('⑥ 商圈竞争',m[5],kv6,r6)}
   <div class="muted" style="font-size:11px">板块健康分0-100：经营结果=同城单量分位；商品供给=商品力得分率50%+180天动销率25%+TOP5前排率25%；营销活动=营销力/50；流量效率=曝光与进店率同城分位均值；服务履约=服务力/30；商圈竞争=同城质量分分位与单量分位均值。城市基准取经营诊断月表 ${D.bench_month}。</div>`;
}
function drawRadar(s){
  const v=opsVal(s), el=document.getElementById('radar_'+s[K.key]); if(!v||!el||!el.offsetWidth) return;
  echarts.init(el).setOption({radar:{indicator:MODS.map(n=>({name:n,max:100})),radius:'62%',axisName:{color:'#374151',fontSize:11}},
    series:[{type:'radar',data:[{value:v.mods,name:'本店',areaStyle:{color:'rgba(79,70,229,.18)'},lineStyle:{color:'#4f46e5'},itemStyle:{color:'#4f46e5'}}]}],tooltip:{}});
}

// ================= 单店 · 质量分诊断框架：提分优先级 + 验收标准 =================
const WIN=[30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,7];
function prioOf(s,acts){
  const path=new Set((s[K.crown]==='无冠'?crownPath(s,'silver'):(s[K.crown]==='银冠'?crownPath(s,'gold'):'')||'').split('→').filter(Boolean));
  return acts.map(a=>{ const onPath=path.has(a.item);
    const p = onPath?'P0':(a.gap>=5&&a.eff===1?'P1':(a.gap/a.eff>=2.5?'P2':'P3'));
    return {...a,p,onPath}; }).sort((x,y)=>x.p.localeCompare(y.p)||y.gap/y.eff-x.gap/x.eff);
}
function prioHtml(s,acts){
  const ps=prioOf(s,acts), tot=acts.reduce((a,b)=>a+b.gap,0);
  const dimGap={营销力:0,商品力:0,服务力:0}; acts.forEach(a=>dimGap[DIM_OF[a.i]]+=a.gap);
  const PC={P0:'#dc2626',P1:'#ea580c',P2:'#2563eb',P3:'#9ca3af'}, PT={P0:'冲冠路径必做',P1:'高分低难·速赢',P2:'中等ROI',P3:'长期改善'};
  let cum=s[K.score];
  return `<div class="card" style="padding:12px;margin-bottom:10px"><h3>🎯 提分优先级（按对总分影响排序）</h3>
   <div class="muted" style="margin-bottom:6px">当前 <b style="color:#111">${s[K.score]}</b> 分，满分差 ${100-s[K.score]}；可回收 <b>${tot}</b> 分（营销力 ${dimGap.营销力} · 商品力 ${dimGap.商品力} · 服务力 ${dimGap.服务力}）。排序规则：P0 在冲冠最短路径上 → P1 可提≥5分且难度最低 → P2 可提分÷难度≥2.5 → P3 其余。</div>
   <table class="prio"><tr><th>级</th><th>子项</th><th>执行方</th><th>当前值</th><th>验收目标</th><th>提分</th><th>累计分</th><th>验收窗口</th></tr>
   ${ps.map(a=>{cum+=a.gap; const crown=cum>=70?'🥇':(cum>=60?'🥈':'');
     return `<tr><td><b style="color:${PC[a.p]}">${a.p}</b></td><td><b>${a.item}</b><div class="muted">${PT[a.p]}</div></td><td><span class="tag ${a.own}">${OWN[a.own]}</span></td>
     <td>${esc(a.metric||'')}</td><td>${esc(a.target||'')}<div class="muted">子项得分=${FULL[a.i]}</div></td><td class="red"><b>+${a.gap}</b></td><td>${Math.min(cum,100)} ${crown}</td><td>近${WIN[a.i]}天滚动<div class="muted">≤${WIN[a.i]===7?'7':'T+30'}天见分</div></td></tr>`}).join('')}
   </table></div>`;
}
// ================= 单店 · 验收闭环 =================
function accHtml(s,acts){
  const a=s[K.acc];
  if(!a||a.length<6) return `<div class="muted">该店不在基线期（${D.bdt}）评分池，暂无验收记录。</div>`;
  const [s0,c0,done,part,open,nw]=a, d=s[K.score]-s0;
  const chip=(arr,cls,lab)=>arr.length?`<div style="margin:6px 0"><span class="tag ${cls}">${lab} ${arr.length}</span> ${arr.map(i=>`<span class="tag ${cls}" style="font-weight:400">${D.items[i]}</span>`).join(' ')}</div>`:'';
  const rate = (done.length+part.length+open.length)? (done.length/(done.length+part.length+open.length)) : 0;
  const nextP = prioOf(s,acts).filter(x=>open.includes(x.i)).slice(0,3);
  return `<div class="grid g4" style="margin-bottom:10px">
     <div class="kpi"><div class="l">基线（${D.bdt}）</div><div class="v">${s0}</div><div class="s"><span class="tag ${c0}">${c0}</span></div></div>
     <div class="kpi"><div class="l">当期（${D.dt}）</div><div class="v">${s[K.score]}</div><div class="s"><span class="tag ${s[K.crown]}">${s[K.crown]}</span></div></div>
     <div class="kpi"><div class="l">分数变化</div><div class="v ${d>0?'red':(d<0?'green':'')}">${d>0?'+':''}${d}</div><div class="s">${d>0?'提升':(d<0?'下降':'持平')}</div></div>
     <div class="kpi"><div class="l">建议完成率</div><div class="v">${P(rate)}</div><div class="s">完成 ${done.length} / 部分 ${part.length} / 未动 ${open.length}</div></div></div>
   ${chip(done,'st-done','✅ 已完成')}${chip(part,'st-part','◐ 部分完成')}${chip(open,'st-open','○ 未完成')}${chip(nw,'st-new','⚠ 新增失分')}
   <div class="insight" style="margin-top:10px"><b>验收结论：</b>${
     done.length?`上期建议已落地 ${done.length} 项。`:'上期建议尚未落地。'}${
     nw.length?` 出现 <b>${nw.length}</b> 项新增失分（${nw.map(i=>D.items[i]).join('、')}），需守分复盘。`:''}${
     nextP.length?`<br><b>下期跟进（未完成项按优先级）：</b>${nextP.map(x=>`${x.p} ${x.item}(+${x.gap}, ${OWN[x.own]})`).join('；')}。`:''}
     <br><span class="muted">闭环节奏：诊断派单(T) → 商家/BD执行 → 规则窗口滚动（营销/商品/服务近30天、高峰营业近7天）→ 下期快照自动验收 → 未完成项升级、新增失分预警。</span></div>`;
}

// ================= ④ 验收闭环（大盘） =================
let accInit=false;
const FIN=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,7];
function renderAcc(){
  accInit=true;
  const c=document.getElementById('aCountry').value, ak=orgKey(c,'a'), o=(ak?ORG.acc[ak]:D.acc_ov[c])||{n:0,up:0,down:0,better:0,worse:0,d:0,acts:0,done:0,part:0,new:0,item:{},owner:{}};
  document.getElementById('aNote').textContent=ak?'  当前范围：'+orgText(c,'a'):'';
  const pk=c==='ALL'?1:0;
  const tot=o.acts, done=o.done, part=o.part;
  document.getElementById('aKpi').innerHTML=[
    ['门店数（可对比）',fmt(o.n),`基线 ${D.bdt} 与当期 ${D.dt} 同店对比`],
    ['升冠 / 降冠',`${fmt(o.up)} / ${fmt(o.down)}`,`分数变化均值 ${o.d>0?'+':''}${o.d}；加分门店 ${fmt(o.better)}，减分 ${fmt(o.worse)}`],
    ['建议完成率',pct(done,tot),`完成 ${fmt(done)}｜部分 ${fmt(part)}｜未动 ${fmt(tot-done-part)}（上期共派单 ${fmt(tot)} 项）`],
    ['新增失分',fmt(o.new),`上期满分、本期丢分，需守分预警`]
  ].map(([l,v,s])=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');

  const rows=D.items.map((n,i)=>({n,i,v:o.item[n]||[0,0,0,0,0]})).sort((a,b)=>b.v[0]-a.v[0]);
  const mx=rows[0]||{v:[1]};
  document.getElementById('aInsight').innerHTML=
   `<b>验收结论：</b>对比 ${D.bdt} → ${D.dt}，共派单 <b>${fmt(tot)}</b> 项，已完成 <b>${fmt(done)}</b> 项（${pct(done,tot)}），部分完成 ${fmt(part)} 项，回收分数 <b>${fmt(Object.values(o.owner).reduce((a,b)=>a+b[2],0))}</b> 分。`+
   `同店样本 <b>${fmt(o.n)}</b> 家中 <b>${fmt(o.up)}</b> 家升冠、${fmt(o.down)} 家降冠，平均分变化 <b>${o.d>0?'+':''}${o.d}</b>。`+
   `<br><b>做得最好：</b>${rows.filter(r=>r.v[0]>=20).slice().sort((a,b)=>b.v[1]/b.v[0]-a.v[1]/a.v[0]).slice(0,3).map(r=>`<b>${r.n}</b> 完成率 ${pct(r.v[1],r.v[0])}（回收 ${fmt(r.v[3])} 分）`).join('、')||'暂无足够样本'}；`+
   `<b>最需推动：</b>${rows.filter(r=>r.v[1]/Math.max(r.v[0],1)<0.05&&r.v[0]>=1000).slice(0,3).map(r=>`<b>${r.n}</b>（${fmt(r.v[0])} 家仅完成 ${r.v[1]} 家）`).join('、')||'各项均有推进'}。`+
   `<br><b>闭环机制：</b>每期快照自动回验上期派单 → 未完成项顺延并升级责任方 → 新增失分进入守分清单（服务力 30 天滚动，出餐/超时类需连续 30 天零新增才能回分）。`;

  chart('cAccItem').setOption({
    grid:{left:110,right:70,top:10,bottom:20},
    tooltip:{trigger:'axis',axisPointer:{type:'shadow'},formatter:p=>{const r=rows[p[0].dataIndex];return `${r.n}<br>上期建议 ${fmt(r.v[0])} 项<br>已完成 ${fmt(r.v[1])}｜部分 ${fmt(r.v[2])}<br>完成率 ${pct(r.v[1],r.v[0])}<br>回收分 ${fmt(r.v[3])}`}},
    xAxis:{type:'value',axisLabel:{formatter:v=>v>=1e4?(v/1e4)+'万':v}},
    yAxis:{type:'category',data:rows.map(r=>r.n),axisLabel:{fontSize:12}},
    series:[{type:'bar',stack:'a',data:rows.map(r=>r.v[1]),itemStyle:{color:'#16a34a'},name:'已完成'},
            {type:'bar',stack:'a',data:rows.map(r=>r.v[2]),itemStyle:{color:'#f59e0b'},name:'部分完成'},
            {type:'bar',stack:'a',data:rows.map((r,i)=>Math.max(0,r.v[0]-r.v[1]-r.v[2])),itemStyle:{color:'#e5e7eb'},name:'未完成',
             label:{show:true,position:'right',formatter:p=>pct(rows[p.dataIndex].v[1],rows[p.dataIndex].v[0]),fontSize:11}}],
    legend:{top:0,data:['已完成','部分完成','未完成']}
  },true);

  const OW={APP:'#16a34a',BD:'#2563eb',OPS:'#d97706'};
  document.getElementById('aOwner').innerHTML='<table><tr><th>执行方</th><th>上期派单</th><th>已完成</th><th>完成率</th><th>回收分</th></tr>'+
    ['APP','BD','OPS'].map(k=>{const v=o.owner[k]||[0,0,0];
      return `<tr><td><span class="tag ${k}">${OWN[k]}</span></td><td>${fmt(v[0])}</td><td>${fmt(v[1])}</td><td><b>${pct(v[1],v[0])}</b></td><td class="red">${fmt(v[2])}</td></tr>`}).join('')+'</table>'+
    `<div class="muted" style="margin-top:8px;font-size:12px">说明：商家App自助项由商家在App内完成，回收分最快；BD 项难度高、完成周期长，需按周跟踪；经营动作项依赖日常习惯，靠 BD 督导与商家自查。</div>`;

  // 菜品级落地率
  const dv=(ak?ORG.dacc[ak]:(D.dacc_ov||{})[c])||{}, dr=Object.entries(dv).sort((a,b)=>b[1][0]-a[1][0]);
  const dt=dr.reduce((a,[k,v])=>[a[0]+v[0],a[1]+v[1],a[2]+v[2]],[0,0,0]);
  let box=document.getElementById('aDish'); if(!box){box=document.createElement('div');box.id='aDish';box.className='card';box.style.cssText='padding:12px;margin-top:12px';document.getElementById('aInsight').after(box);}
  box.innerHTML=dr.length?`<h3>🍽 菜品级验收（上期推荐的具体那道菜，本期是否真的动了）</h3>
   <div class="muted" style="margin-bottom:6px">上期菜品建议 <b>${fmt(dt[0])}</b> 条：完成 <b>${fmt(dt[1])}</b>（${pct(dt[1],dt[0])}）· 部分 ${fmt(dt[2])} · 未动 ${fmt(dt[0]-dt[1]-dt[2])}。比子项分数更早暴露"建议没执行"——分数要等 30 天滚动窗口，菜品状态下一期快照就能看到。</div>
   <table class="prio"><tr><th>操作</th><th>上期建议</th><th>已完成</th><th>部分</th><th>完成率</th><th style="width:40%">进度</th></tr>${dr.map(([k,v])=>`<tr><td><b>${esc((D.dcode_cn||{})[k]||k)}</b></td><td>${fmt(v[0])}</td><td class="green">${fmt(v[1])}</td><td>${fmt(v[2])}</td><td><b>${pct(v[1],v[0])}</b></td>
     <td><div class="bar" style="height:8px;background:#f3f4f6;border-radius:4px;overflow:hidden;display:flex"><i style="width:${v[1]/v[0]*100}%;background:#16a34a"></i><i style="width:${v[2]/v[0]*100}%;background:#f59e0b"></i></div></td></tr>`).join('')}</table>`:'';
  const bd=D.bd_acc.filter(x=>(c==='ALL'||x[0]===c)&&(!ak||bdIn(x[0],x[1],'a'))).sort((a,b)=>b[3]-a[3]||b[5]-a[5]).slice(0,300);
  document.getElementById('aBD').innerHTML='<tr><th>国家</th><th>BD</th><th>门店</th><th>升冠</th><th>降冠</th><th>平均分变化</th><th>上期建议</th><th>已完成</th><th>完成率</th></tr>'+
    bd.map(x=>`<tr class="click" onclick="__PL_UI__.gotoBD('${x[0]}',${JSON.stringify(x[1]).replace(/"/g, '&quot;')})"><td>${x[0]}</td><td><b>${esc(x[1])}</b></td><td>${fmt(x[2])}</td><td class="green"><b>${fmt(x[3])}</b></td><td class="${x[4]?'red':''}">${fmt(x[4])}</td><td>${x[5]>0?'+':''}${x[5]}</td><td>${fmt(x[6])}</td><td>${fmt(x[7])}</td><td>${pct(x[7],x[6])}</td></tr>`).join('');
}
document.getElementById('aCountry').onchange=renderAcc;

// ================= 单店 · 逐子项菜品操作清单（店内可执行） =================
// D.dcodes: {code:[todo模板, 验收码, 验收标准模板]}；s[K.dops] = [[itemIdx, codeIdx, dish, price, sale, pos, a, b, note], ...]
const DOPS_CODE = D.dcode_keys || [];
function dTxt(tpl, o, s, field='action'){
  if(isPlaceholder(tpl)){
    const item=D.items[o[0]];
    return (window.__DEMO_ITEM_COPY__||{})[item]?.[field]||'按对应子项建议完成演示操作';
  }
  const cur = (D.cur||{})[s[K.ct]] || '';
  return String(tpl).replace(/\{(\w+)\}/g,(m,k)=>({it:D.items[o[0]],c:cur,p:o[3]??'',s:o[4]??'',pos:o[5]??'',a:o[6]??'',b:o[7]??'',d:o[2]??''}[k]??''));
}
const OWN_OF_CODE = {enroll:'APP',top:'APP',boost:'APP',verify:'APP',newband:'APP',switch:'APP',newdish:'APP'};
function expandOps(s){ // 还原 '^'（同上一道菜）
  if(s.__ops) return s.__ops; let last='';
  return s.__ops=(s[K.dops]||[]).map(o=>{const x=o.slice(); while(x.length<9)x.push(x.length>=6?'':null);
    if(x[2]==='^') x[2]=last; else if(x[2]) last=x[2]; return x;});
}
function dishOpsHtml(s, acts){
  const ops = expandOps(s);
  if(!ops.length) return `<div class="muted">该店暂无菜品级操作（无菜品快照或已全部达标）。</div>`;
  const prio = prioOf(s, acts), order = {}; prio.forEach((a,i)=>order[a.i]=i);
  const by = {}; ops.forEach(o=>(by[o[0]]=by[o[0]]||[]).push(o));
  const items = Object.keys(by).map(Number).sort((a,b)=>(order[a]??99)-(order[b]??99));
  const pmap = {}; prio.forEach(a=>pmap[a.i]=a);
  const acc = (D.dacc||{})[s[K.key]]; const accBy = {};
  (acc||[]).forEach(x=>{(accBy[x[0]]=accBy[x[0]]||[]).push(x)});
  let n=0;
  const rows = items.map(i=>{
    const a = pmap[i]||{gap:0,p:'P3',own:'BD'};
    const list = by[i].map(o=>{ n++;
      const code = DOPS_CODE[o[1]], c = D.dcodes[code]||['','',''];
      const own = OWN_OF_CODE[code] || (i<=2?'APP':(i>=9?'OPS':'BD'));
      return `<tr><td class="muted">${n}</td><td>${o[2]?`<b>${esc(o[2])}</b>`:'<span class="muted">（门店级）</span>'}${o[3]!=null?`<div class="muted">原价 ${o[3]}${o[5]!=null?' · 第'+o[5]+'位':''}${o[4]!=null?' · 30天'+o[4]+'单':''}</div>`:''}</td>
        <td>${esc(dTxt(c[0],o,s))}${o[8]?`<div class="muted">📊 ${esc(o[8])}</div>`:''}</td>
        <td><span class="tag ${own}">${OWN[own]}</span></td><td class="muted">${esc(dTxt(c[2],o,s,'check'))}</td></tr>`}).join('');
    const ac = accBy[i]||[];
    const ok = ac.filter(x=>x[3]===1).length;
    return `<tr class="grp"><td colspan="5"><b style="color:${({P0:'#dc2626',P1:'#ea580c',P2:'#2563eb',P3:'#6b7280'})[a.p]}">${a.p}</b> <b>${D.items[i]}</b> <span class="red">+${a.gap}</span>
      <span class="muted"> · ${by[i].length} 个菜品动作${ac.length?` · 上期 ${ok}/${ac.length} 已落地`:''}</span></td></tr>${list}`;
  }).join('');
  return `<div class="card" style="padding:12px"><h3>🍽 逐子项 · 店内菜品操作清单 <button class="btn" onclick="__PL_UI__.copyDish('${s[K.key]}')">复制给商家</button></h3>
    <div class="muted" style="margin-bottom:6px">按提分优先级排序；每条精确到菜品、目标价格/位置，右列为下期快照的<b>自动验收标准</b>。菜品快照：${D.psnap}</div>
    <table class="prio dops"><tr><th>#</th><th>菜品</th><th>怎么做</th><th>执行方</th><th>验收标准</th></tr>${rows}</table></div>`;
}
function copyDish(key){
  const s=D.shops[SHOP_IDX[key]], ops=expandOps(s);
  const lines=[`【${s[K.name]}】菜品操作清单（${D.dt}）`]; let last=-1, n=0;
  ops.forEach(o=>{ if(o[0]!==last){lines.push(`\n■ ${D.items[o[0]]}`); last=o[0];}
    const c=D.dcodes[DOPS_CODE[o[1]]]||['']; lines.push(`${++n}. ${o[2]?o[2]+'：':''}${dTxt(c[0],o,s)}`); });
  const t=lines.join('\n');
  if(window.__APP_UI__?.copyText) void window.__APP_UI__.copyText(t,`已复制 ${n} 条菜品操作`);
  else console.error('菜品操作复制失败：复制服务未就绪');
}
// ================= 单店 · 菜品级验收 =================
const RES = {1:['st-done','✅ 已完成'],2:['st-part','◐ 部分'],0:['st-open','○ 未动'],'-1':['st-new','⚠ 反向']};
function dishAccHtml(s){
  const a=(D.dacc||{})[s[K.key]];
  if(!a||!a.length) return `<div class="muted" style="margin-top:10px">菜品级验收：该店上期（${D.bdt}）无可核对的菜品建议。</div>`;
  const c={1:0,2:0,0:0,'-1':0}; a.forEach(x=>c[x[3]]++);
  const N=(D.dacc_n||{})[s[K.key]]||[a.length,c[1],c[2]]; c[1]=N[1]; c[2]=N[2]; c[0]=N[0]-N[1]-N[2];
  return `<div class="card" style="padding:12px;margin-top:10px"><h3>🔍 菜品级验收（上期建议 ${D.bdt} → 本期快照 ${D.psnap}）</h3>
    <div class="muted" style="margin-bottom:6px">逐条核对上期建议的<b>示例菜品</b>是否已报名/调价/调位/打标。完成 <b>${c[1]}</b> · 部分 ${c[2]} · 未动 ${c[0]}，落地率 <b>${P(N[1]/N[0])}</b>（共 ${N[0]} 条${N[0]>a.length?'，当前仅展示前 '+a.length+' 条':''}）</div>
    <table class="prio"><tr><th>子项</th><th>菜品</th><th>上期建议</th><th>结果</th><th>证据</th></tr>
    ${a.map(x=>`<tr><td>${D.items[x[0]]}</td><td>${esc(x[2]||'（门店级）')}</td><td class="muted">${esc((D.dcode_cn||{})[x[1]]||x[1])}</td><td><span class="tag ${RES[x[3]][0]}">${RES[x[3]][1]}</span></td><td>${esc(x[4])}</td></tr>`).join('')}</table></div>`;
}

// ================= ④ 规则与方法 =================
document.getElementById('ruleBox').innerHTML = `
<h3 style="font-size:16px">诊断逻辑（Agent 如何判断与给方案）</h3>
<div class="grid g3" style="margin:10px 0 16px">
 <div class="kpi"><div class="l">STEP 1 · 健康度定位</div><div class="s" style="color:#1f2937;line-height:1.7">16 个子项逐项对照满分，算出失分；按「金冠≥70 / 银冠≥60，且营销力≥25」判定冠级与差距。</div></div>
 <div class="kpi"><div class="l">STEP 2 · 根因识别</div><div class="s" style="color:#1f2937;line-height:1.7">区分<b>未配置</b>（0分）与<b>配置未达销量门槛</b>（5分）、订单量门槛、品类分组口径、扣分单数，定位到具体原因；再下钻到菜品明细给出<b>具体菜名</b>。</div></div>
 <div class="kpi"><div class="l">STEP 3 · 方案排序</div><div class="s" style="color:#1f2937;line-height:1.7">每个失分项标注执行方（<span class="tag APP">商家App自助</span><span class="tag BD">BD牵引</span><span class="tag OPS">经营动作</span>）与难度，按 <b>可提分 ÷ 难度</b> 排序，并贪心求出最少几步升冠。</div></div>
</div>
<table><tr><th>维度</th><th>子项</th><th>满分</th><th>执行方</th><th>得分规则（2026 全球）</th><th>Agent 给出的方案</th></tr>
${[
 ['营销力','钩子品',10,'APP','配置+销量达标10分；仅配置5分。低价带+深折扣（正餐≤4折/奶茶≤1折）；销量门槛 US≥2 / JP≥5 / 其余≥3 单','商家App菜品维度报名，Agent 推荐价格带内销量最高的菜'],
 ['营销力','普通特价菜',10,'APP','高价带+4折<折扣≤8.5折；销量门槛同上（JP 3单）','同上，推荐具体菜品'],
 ['营销力','硬菜秒杀',10,'APP','高价带+深折扣（正餐≤4折/奶茶≤5折）；CA/JP ≥5单','同上，推荐具体菜品'],
 ['营销力','套餐',10,'BD','is_combine=1 且≤8.5折，且近30天销量>0','识别已有组合菜名但未打标的菜，BD 协助设折扣+打标'],
 ['营销力','定额招商',10,'BD','参加即10分；AU 定额6+低运费4','BD 邀约报名（App 显示为「红包活动」）'],
 ['商品力','爆品率',5,'BD','近30天≥10单门槛；TOP10销量占比按品类×单量分层达标；动作分2分','精简菜单+打招牌；指出当前销量前三'],
 ['商品力','菜单排序优质率',5,'BD','销量TOP5在菜单前10位占比>80%','列出需上移的具体菜品及当前位次'],
 ['商品力','菜品动销率',5,'BD','中餐组前20位优品率>30%；西餐轻食>50%；小吃甜饮>70%','按组给方案；列出0销量僵尸菜'],
 ['商品力','门店新客',5,'BD','S级新客占比>30%/A级首单>5/B级>2；动作分：设新客立减3分','开启新客立减拿动作分'],
 ['服务力','商责缺货 / 错漏洒',3,'OPS','0单3分，每单扣1分','售罄即时置灰；出餐核对'],
 ['服务力','食品安全',4,'OPS','1单清零','BD 回访核查'],
 ['服务力','商责不接单',5,'OPS','1单清零','自动接单、忙时置休'],
 ['服务力','出餐点击率',5,'OPS','纳入考核且≥80%','每单点「出餐完成」，最容易拿的5分'],
 ['服务力','商责出餐超时',5,'OPS','按发生率达标','调出餐时长、备料'],
 ['服务力','高峰营业时长',5,'OPS','近7天高峰时长/同品类基准≥90%','午11-14/晚17-20全程在线'],
].map(r=>`<tr><td>${r[0]}</td><td><b>${r[1]}</b></td><td>${r[2]}</td><td><span class="tag ${r[3]}">${OWN[r[3]]}</span></td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('')}
</table>
<h3 style="margin-top:16px">质量分诊断框架：提分优先级 × 验收闭环</h3>
<div class="grid g4" style="margin:10px 0">
 <div class="kpi"><div class="l">① 诊断</div><div class="s" style="color:#1f2937;line-height:1.7">经营六板块定位短板（同城分位对标）+ 16 子项定位失分与根因</div></div>
 <div class="kpi"><div class="l">② 排序</div><div class="s" style="color:#1f2937;line-height:1.7"><b style="color:#dc2626">P0</b> 冲冠最短路径必做；<b style="color:#ea580c">P1</b> 提分≥5且难度1（速赢）；<b style="color:#2563eb">P2</b> 提分÷难度≥2.5；P3 长期改善</div></div>
 <div class="kpi"><div class="l">③ 执行</div><div class="s" style="color:#1f2937;line-height:1.7">按执行方派单：商家App自助（特价三件套）/ BD牵引 / 经营动作·BD督导；附具体菜品与话术</div></div>
 <div class="kpi"><div class="l">④ 验收</div><div class="s" style="color:#1f2937;line-height:1.7">下期快照逐项回验：已完成（满分）/ 部分完成（缺口缩小）/ 未完成 / 新增失分；输出 BD 验收榜</div></div>
</div>
<table><tr><th>店铺经营板块</th><th>健康分口径（0-100）</th><th>关联质量分子项</th></tr>
<tr><td><b>经营结果</b></td><td>近30天订单同城分位；辅看笔单价 vs 同品类参考、营业天数</td><td>爆品率（≥10单门槛）、特价菜销量门槛</td></tr>
<tr><td><b>商品供给</b></td><td>商品力得分率50% + 180天动销率25% + TOP5在前10位占比25%</td><td>爆品率、菜单排序、菜品动销率</td></tr>
<tr><td><b>营销活动</b></td><td>营销力 / 50；辅看特价菜/套餐销量、定额渗透 vs 同城渗透率</td><td>钩子品、普通特价、秒杀、套餐、定额招商</td></tr>
<tr><td><b>流量效率</b></td><td>店铺曝光、曝光进店率的同城分位均值；辅看新客占比与60天留存</td><td>门店新客</td></tr>
<tr><td><b>服务履约</b></td><td>服务力 / 30；辅看商责单数</td><td>服务力 7 项</td></tr>
<tr><td><b>商圈竞争</b></td><td>同城质量分分位与单量分位均值；城市基准：店均单产、竞对下单占比、加价率对标</td><td>—（决定冠级标签的相对竞争价值）</td></tr></table>
<h3 style="margin-top:16px">菜品级操作与验收口径（逐子项落到具体菜）</h3>
<table><tr><th>子项</th><th>选菜口径（推荐哪一道）</th><th>执行动作</th><th>机器验收怎么判</th></tr>
<tr><td><b>钩子品</b></td><td>优先挑已落在价格带内、近30天销量最高的菜；正餐 3≤原价<15 且≤4折，奶茶 2≤原价≤5 且≤1折。菜单里没有价格带内的菜 → 提示上新</td><td>商家App 报名 + 给出目标活动价（原价×折扣）</td><td>该菜 <code>is_gzp_discount_product=1</code></td></tr>
<tr><td><b>普通特价菜</b></td><td>正餐原价≥15 且 4折&lt;折扣≤8.5折；奶茶原价≥5 且 5折&lt;折扣≤8.5折</td><td>同上</td><td>该菜 <code>is_yc_hight_discount_product=1</code></td></tr>
<tr><td><b>硬菜秒杀</b></td><td>正餐原价≥15 且≤4折；奶茶原价≥5 且≤5折，选原价最高、有销量的硬菜</td><td>同上，且与钩子品/普通特价<b>不重复用同一道菜</b></td><td>该菜 <code>is_yc_low_discount_product=1</code></td></tr>
<tr><td><b>套餐</b></td><td>先找 <code>is_combine=1</code> 的菜；再找菜名含"套餐/一人食/人餐/+"的组合菜；都没有 → 用店内真实菜品（主菜+小菜+饮品）组一个，给出原价合计与目标套餐价</td><td>打套餐标 + 折扣≤8.5折 + 冲近30天≥1单</td><td>套餐数 0→1，或折扣已落到8.5折内</td></tr>
<tr><td><b>爆品率</b></td><td>取店内近30天销量前3的菜作为主推</td><td>打「招牌」角标 + 带折扣 + 放前5位</td><td>该菜 <code>product_label=3</code> 且 <code>discount_rate<10</code></td></tr>
<tr><td><b>菜单排序优质率</b></td><td>销量靠前但菜单位置靠后的示例菜品上移；低销量菜品下移让位（排除示例配套品）</td><td>调菜单位置</td><td>菜单位置变化进入或离开目标区间</td></tr>
<tr><td><b>菜品动销率</b></td><td>按品类展示优品菜调入、低销量菜品调整等合成建议</td><td>下架/并入规格/优化图片菜名</td><td>示例菜品在后续快照中产生相应变化</td></tr>
<tr><td><b>门店新客</b></td><td>未开新客立减 → 提示开关；已开 → 指定1道招牌菜设新客专享价（≤75折）</td><td>App 开启 + 设新客价</td><td><code>has_first_order_discount=1</code>，或新客菜道数增加</td></tr>
<tr><td><b>服务力7项</b></td><td>缺货→定位当前售罄但有需求的菜；错漏洒→汤/饮类；出餐超时→价格75分位以上的高客单菜；食安→刺身/寿司/凉拌等生食；高峰营业/出餐点击→列出TOP3热销菜要求高峰备足</td><td>备料/包装/预制/效期管理</td><td>对应商责单数归零、或该菜恢复上架（<code>product_status=0</code>）</td></tr></table>
<p class="muted" style="line-height:1.8">演示规则仅用于展示诊断流程：① 通过菜单位置与销量对比生成示例建议；② 用合成的近30天指标展示菜品供给和动销状态；③ 将建议执行状态与后续快照对比。<br>
菜品级验收通过<b>两期合成快照</b>匹配示例菜品，逐条比对报名、调价、调位、打标等动作；结果为 <b>已完成 / 部分 / 未动</b>。这些样例只用于体验操作流程，不代表真实门店或生产规则。</p>
<h3 style="margin-top:16px">演示数据与口径说明</h3>
<ul style="line-height:1.9;padding-left:18px">
 <li>门店得分、经营指标和评分走势均由少量合成记录生成；当前样例仅覆盖澳洲演示门店。</li>
 <li>菜品与操作记录为虚构示例，用于展示从子项建议到工单验收的完整交互。</li>
 <li>评分、冠级、完成率与经营指标仅用于原型体验，不构成真实业务结论或生产规则。</li>
 <li>经营概览：门店经营指标为演示数据，包含近30天订单、笔单价、曝光、进店率、加价率和新客留存等维度；同城分位按「国家+城市」（城市门店较少时退到国家）计算。城市基准和竞对指标均用于展示诊断分析流程；GMV/CM3 在 BD 视角「业绩 · 订单与CM3」展示。</li>
 <li>验收闭环：对比两期演示快照中同一门店、同一子项的缺口变化。</li>
 <li>"N 步升冠"为贪心估算：优先补营销力到 25，再按 ROI 补总分；结果类子项（销量门槛）需要自然周期积累，实际见效约 1–4 周。</li>
</ul>`;
/* ---- RM / CM 联动绑定 ---- */
bindOrg('ov', 'ovCountry', renderOverview);
bindOrg('s', 'sCountry', renderShopList);
bindOrg('b', 'bCountry', renderBD);
bindOrg('a', 'aCountry', renderAcc);
/* ---- 对内联 onclick 暴露的接口 ---- */
window.__PL_UI__ = {
  pg: function (d) { shopPage = Math.max(0, Math.min(Math.ceil(shopRows.length / PS) - 1, shopPage + d)); drawShopPage(); },
  showShop: showShop,
  copyMsg: copyMsg,
  copyDish: copyDish,
  showBD: showBD,
  showOverview: function () { __PLTAB('pOverview'); },
  reset: function () {
    ['ovCountry','sCountry','bCountry','aCountry'].forEach(function (id) { document.getElementById(id).value = 'ALL'; });
    ['ov','s','b','a'].forEach(function (pfx) { fillOrg('ALL', pfx); });
    ['sQuery','bQuery'].forEach(function (id) { document.getElementById(id).value = ''; });
    document.getElementById('sCrown').value = '';
    document.getElementById('sPot').value = '';
    document.getElementById('sAct').value = '';
    shopInit = false; bdInit = false; accInit = false;
  },
  gotoShop: function (k) { __PLTAB('pShop'); showShop(k); },
  orgPick: orgPick,
  gotoBD: function (ct, bd) { document.getElementById('bCountry').value = ct; fillOrg(ct, 'b'); document.getElementById('bRM').value = ''; fillCM(ct, 'b'); document.getElementById('bQuery').value = bd; __PLTAB('pBD'); renderBD(); },
  ov: renderOverview,
  ready: function (p) {
    if (p === 'pOverview') renderOverview();
    if (p === 'pShop' && !shopInit) renderShopList();
    if (p === 'pBD' && !bdInit) renderBD();
    if (p === 'pAcc' && !accInit) renderAcc();
  },
  resize: function () { Object.keys(charts).forEach(function (k) { try { charts[k].resize(); } catch (e) {} }); }
};
})();
