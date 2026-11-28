// 투입산출표 4개 분류(기본부문·소·중·대) 분석: 산업 구조 / 연쇄효과 / 수요충격 / 원자료 / 분류검색
const LV = {b:'기본부문',s:'소분류',m:'중분류',l:'대분류'};
const SHEET_UNIT = ['백만원','백만원','백만원','무단위 (투입액÷총투입)','무단위 (투입액÷총투입)','무단위 (투입액÷총투입)',
  '무단위 (최종수요 1단위당 유발 크기, 배)','무단위 (최종수요 1단위당 유발 크기, 배)','무단위 (최종수요 1단위당 유발 크기, 배)','백만원','백만원','백만원'];
const fmt = v => v==null ? '' : (typeof v==='number' ? (Number.isInteger(v)||Math.abs(v)>=1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(6))) : v);
const esc = s => String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const tbl = (h,rows) => '<tr>'+h.map(x=>`<th>${x}</th>`).join('')+'</tr>'+rows.map(r=>'<tr>'+r.map((c,i)=>`<td class="${typeof c==='number'?'num':''}">${typeof c==='number'?fmt(c):esc(c)}</td>`).join('')+'</tr>').join('');
const cache={}, loaded={}; let META, MAP, MAPB;
const getJSON = p => cache[p] || (cache[p] = fetch(p).then(r=>{if(!r.ok) throw new Error(p+' ('+r.status+')'); return r.json()}));
const sheet = (lv,k) => getJSON(`data/${lv}/sheet${k}.json`);
const profile = lv => getJSON(`data/${lv}/profile.json`);
const lvl = () => $('lv').value;
const setStat = (t,ok) => {$('lstat').textContent=t; $('lstat').className=ok?'ok':''};
async function ensureMeta(){ if(META) return; META=await getJSON('data/meta.json'); MAP=await getJSON('data/map.json'); MAPB=Object.fromEntries(MAP.map(p=>[p.b,p])); }
async function loadLevel(lv){
  try{
    await ensureMeta(); let done=0; setStat(`${LV[lv]} 불러오는 중… (0/13)`);
    const tasks=[profile(lv),...Array.from({length:12},(_,k)=>sheet(lv,k))];
    await Promise.all(tasks.map(t=>t.then(()=>setStat(`${LV[lv]} 불러오는 중… (${++done}/13)`))));
    loaded[lv]=true; setStat(`✔ ${LV[lv]} ${META[lv].n}개 산업 · 12개 시트 로딩 완료`,true);
  }catch(e){ setStat('불러오기 실패: '+e.message+' · 로컬에서는 서버로 여세요(python -m http.server)'); throw e }
}
const ensure = async lv => { if(!loaded[lv]) await loadLevel(lv) };
const run = f => async () => { try{ await ensure(lvl()); await f() }catch(e){ console.error(e) } };

// ---------- 지표 정의 ----------
const METRICS = {
 ex:{n:'수출률(%)',f:p=>p.out>0?p.ex/p.out*100:null,avg:t=>t.ex/t.out*100},
 im:{n:'수입률(%)',f:p=>p.supply>0?p.im/p.supply*100:null,avg:t=>t.im/t.supply*100},
 va:{n:'부가가치율(%)',f:p=>p.tin>0?p.va/p.tin*100:null,avg:t=>t.va/t.tin*100},
 mid:{n:'중간투입률(%)',f:p=>p.tin>0?p.mid/p.tin*100:null,avg:t=>t.mid/t.tin*100},
 wage:{n:'피용자보수 비중(%)',f:p=>p.va>0?p.wage/p.va*100:null,avg:t=>t.wage/t.va*100},
 out:{n:'총산출(조원)',f:p=>p.out/1e6},
 infl:{n:'영향력계수(무단위)',f:p=>p.infl},
 sens:{n:'감응도계수(무단위)',f:p=>p.sens}};
const totals = P => { const t={out:0,ex:0,im:0,supply:0,tin:0,mid:0,va:0,wage:0}; P.forEach(p=>{for(const k in t) t[k]+=p[k]}); return t };
const mk = Object.keys(METRICS);
['im1','ix','iy'].forEach((id,k)=>$(id).innerHTML=mk.map(m=>`<option value="${m}">${METRICS[m].n}</option>`).join(''));
$('im1').value='ex'; $('ix').value='ex'; $('iy').value='wage';
const pts = (P,kx,ky) => P.map(p=>({p,x:METRICS[kx].f(p),y:METRICS[ky].f(p)})).filter(o=>o.x!=null&&o.y!=null&&isFinite(o.x)&&isFinite(o.y));
const lab2 = {id:'lab2',afterDatasetsDraw(ch){const o=ch.$labels; if(!o) return; const {ctx}=ch; ctx.save(); ctx.fillStyle='#111'; ctx.font='12px sans-serif';
  ch.getDatasetMeta(0).data.forEach((e,i)=>{ if(o.show.has(i)) ctx.fillText(o.items[i].p.name,e.x+7,e.y+4) }); ctx.restore()}};
const lines1 = {id:'l1',afterDraw(ch){ if(!ch.$q) return; const {ctx,chartArea:a,scales:{x,y}}=ch; ctx.save(); ctx.strokeStyle='#8a97a8'; ctx.setLineDash([6,4]);
  const px=x.getPixelForValue(1), py=y.getPixelForValue(1); ctx.beginPath(); ctx.moveTo(px,a.top); ctx.lineTo(px,a.bottom); ctx.moveTo(a.left,py); ctx.lineTo(a.right,py); ctx.stroke(); ctx.restore()}};
function labelSet(items,n){ const s=new Set(); if(items.length<=40) items.forEach((_,i)=>s.add(i));
  else { [...items.keys()].sort((a,b)=>items[b].y-items[a].y).slice(0,n).forEach(i=>s.add(i)); [...items.keys()].sort((a,b)=>items[b].x-items[a].x).slice(0,n).forEach(i=>s.add(i)) } return s }

// ---------- 산업 구조 분석 ----------
async function indRender(){
  const lv=lvl(), P=await profile(lv), t=totals(P), km=$('im1').value, M=METRICS[km], asc=$('iord').value==='asc';
  let rows=P.map(p=>({p,v:M.f(p)})).filter(r=>r.v!=null&&isFinite(r.v)).sort((a,b)=>asc?a.v-b.v:b.v-a.v);
  const top=rows.slice(0,15), avg=M.avg?M.avg(t):null;
  draw('cRank',{type:'bar',data:{labels:top.map(r=>r.p.name),datasets:[{label:M.n,data:top.map(r=>+r.v.toFixed(2)),backgroundColor:C().ex}]},
    options:{indexAxis:'y',plugins:{legend:{display:false},subtitle:{display:!!avg,text:avg?`전체 평균 ${avg.toFixed(1)}%`:''}},scales:{x:{title:{display:true,text:M.n}}}}});
  guide('rank',`${LV[lv]} ${P.length}개 산업 중 ${M.n}가 ${asc?'낮은':'높은'} 15개 산업입니다. 막대가 길수록 값이 큽니다.${avg?' 상단의 전체 평균은 각 산업 합계로 계산한 값입니다.':''}`,
    `${top[0].p.name}(${top[0].v.toFixed(1)}), ${top[1].p.name}(${top[1].v.toFixed(1)}), ${top[2].p.name}(${top[2].v.toFixed(1)}) 순입니다.${avg?` 전체 평균 ${avg.toFixed(1)}%와 비교해 보세요.`:''}${km==='ex'&&top[0].v>100&&!asc?' 수출률이 100%를 넘는 산업은 국내 생산액보다 수출액이 커서, 수입품을 다시 수출하는 비중이 큰 경우입니다.':''}`);
  const kx=$('ix').value, ky=$('iy').value, items=pts(P,kx,ky), r=items.length>2?pearson(items.map(o=>o.x),items.map(o=>o.y)):0;
  draw('cInd',{type:'scatter',plugins:[lab2],data:{datasets:[{data:items.map(o=>({x:+o.x.toFixed(3),y:+o.y.toFixed(3)})),backgroundColor:C().lab,pointRadius:items.length>150?3:6}]},
    options:{plugins:{legend:{display:false},tooltip:{callbacks:{label:q=>`${items[q.dataIndex].p.name}: (${q.parsed.x}, ${q.parsed.y})`}}},layout:{padding:{right:90}},
      scales:{x:{title:{display:true,text:METRICS[kx].n}},y:{title:{display:true,text:METRICS[ky].n}}}}});
  charts.cInd.$labels={items,show:labelSet(items,6)}; charts.cInd.update('none');
  const ax=maxBy(items,o=>o.x), ay=maxBy(items,o=>o.y), a=Math.abs(r);
  guide('ind',`점 하나가 ${LV[lv]} 산업 하나입니다. 가로축은 ${METRICS[kx].n}, 세로축은 ${METRICS[ky].n}입니다. 점에 마우스를 올리면 산업 이름이 보입니다.`,
    `가로축이 가장 큰 산업은 ${ax.p.name}(${ax.x.toFixed(1)}), 세로축이 가장 큰 산업은 ${ay.p.name}(${ay.y.toFixed(1)})입니다. 상관계수 ${r.toFixed(2)}로 ${a<.3?'약한':a<.6?'보통 수준의':'뚜렷한'} ${r<0?'반비례':'비례'} 경향입니다. 산업 ${items.length}개의 분포이며 인과관계를 뜻하지 않습니다.`);
  indTable();
}
async function indTable(){
  const P=await profile(lvl()), q=$('iq').value.trim(), k=$('im1').value, asc=$('iord').value==='asc';
  const rows=P.filter(p=>!q||(p.name+p.code).includes(q)).map(p=>({p,v:METRICS[k].f(p)})).filter(r=>r.v!=null).sort((a,b)=>asc?a.v-b.v:b.v-a.v).slice(0,60);
  const f=(p,m)=>{const v=METRICS[m].f(p); return v==null?'-':+v.toFixed(m==='infl'||m==='sens'?3:1)};
  $('itable').innerHTML=tbl(['코드','산업','총산출(백만원)','수출률(%)','수입률(%)','부가가치율(%)','피용자보수 비중(%)','영향력계수','감응도계수'],
    rows.map(r=>[r.p.code,r.p.name,r.p.out,f(r.p,'ex'),f(r.p,'im'),f(r.p,'va'),f(r.p,'wage'),f(r.p,'infl'),f(r.p,'sens')]));
}

// ---------- 연쇄효과 ----------
const QN={q1:'전·후방 연쇄 모두 큼',q2:'최종수요 견인형 (후방연쇄 큼)',q3:'중간재 공급형 (전방연쇄 큼)',q4:'연쇄효과 작음'};
const qOf=(x,y)=>x>1&&y>1?'q1':x>1?'q2':y>1?'q3':'q4';
async function linkRender(){
  const lv=lvl(), P=await profile(lv), c=C(), qc={q1:c.im,q2:c.ex,q3:c.lab,q4:'#8a97a8'};
  const items=P.map(p=>({p,x:p.infl,y:p.sens,q:qOf(p.infl,p.sens)})), cnt={q1:0,q2:0,q3:0,q4:0}; items.forEach(o=>cnt[o.q]++);
  $('lcards').innerHTML=Object.keys(QN).map(k=>`<div style="border-top-color:${qc[k]}">${QN[k]}<b>${cnt[k]}개</b>산업</div>`).join('');
  draw('cLink',{type:'scatter',plugins:[lab2,lines1],data:{datasets:[{data:items.map(o=>({x:+o.x.toFixed(3),y:+o.y.toFixed(3)})),backgroundColor:items.map(o=>qc[o.q]),pointRadius:items.length>150?3:6}]},
    options:{plugins:{legend:{display:false},tooltip:{callbacks:{label:q=>`${items[q.dataIndex].p.name}: 영향력 ${q.parsed.x}, 감응도 ${q.parsed.y}`}}},layout:{padding:{right:90}},
      scales:{x:{title:{display:true,text:'영향력계수 (다른 산업의 생산을 끌어올리는 정도)'}},y:{title:{display:true,text:'감응도계수 (다른 산업 수요에 반응하는 정도)'}}}}});
  charts.cLink.$q=true; charts.cLink.$labels={items,show:labelSet(items,5)}; charts.cLink.update('none');
  const best=[...items].sort((a,b)=>(b.x+b.y)-(a.x+a.y)).slice(0,3).map(o=>o.p.name).join(', ');
  guide('link','점선은 전산업 평균(=1)입니다. 오른쪽 위일수록 다른 산업을 끌어올리는 힘(영향력)과 다른 산업의 수요에 반응하는 정도(감응도)가 모두 큰 핵심 산업입니다.',
    `${LV[lv]} ${P.length}개 산업 중 ${cnt.q1}개가 전·후방 연쇄가 모두 큰 산업이며, 영향력과 감응도 합이 큰 상위 산업은 ${best}입니다. 색상은 파랑=최종수요 견인형, 초록=중간재 공급형, 주황=모두 큼, 회색=작음입니다.`);
  $('lq').innerHTML='<option value="all">전체</option>'+Object.keys(QN).map(k=>`<option value="${k}">${QN[k]}</option>`).join(''); linkTable();
}
async function linkTable(){
  const P=await profile(lvl()), f=$('lq').value;
  const rows=P.map(p=>({p,q:qOf(p.infl,p.sens)})).filter(o=>f==='all'||o.q===f).sort((a,b)=>(b.p.infl+b.p.sens)-(a.p.infl+a.p.sens)).slice(0,60);
  $('ltable').innerHTML=tbl(['코드','산업','영향력계수','감응도계수','유형'],rows.map(o=>[o.p.code,o.p.name,+o.p.infl.toFixed(3),+o.p.sens.toFixed(3),QN[o.q]]));
}

// ---------- 수요충격 시뮬레이터 ----------
let scen=[]; let lastRes=null;
const PRESETS=[['집적회로(반도체) 수출 +10조원','3102',10000000],['승용차 수출 +5조원','4011',5000000],['석유화학중간제품 수출 +3조원','1713',3000000],['비교: 일반음식점 소비 +3조원','5811',3000000]];
$('presets').innerHTML=PRESETS.map((p,k)=>`<button class="btn" data-k="${k}">${p[0]}</button>`).join('');
async function calc(lv){
  const [L,M,V]=await Promise.all([sheet(lv,6),sheet(lv,7),sheet(lv,8)]), n=META[lv].n, idx={};
  L.colCodes.slice(0,n).forEach((c,j)=>idx[c]=j);
  const d=new Float64Array(n); scen.forEach(s=>{const c=lv==='b'?s.code:MAPB[s.code][lv]; d[idx[c]]+=s.a});
  const out=[]; let tp=0,tm=0,tv=0;
  for(let i=0;i<n;i++){let p=0,m=0,v=0; for(let j=0;j<n;j++){const x=d[j]; if(!x) continue; p+=L.data[i][j]*x; m+=M.data[i][j]*x; v+=V.data[i][j]*x}
    out.push({code:L.rowCodes[i],name:L.rowNames[i],p,m,v}); tp+=p;tm+=m;tv+=v}
  let e1=0,e2=0,z=0; for(let j=0;j<n;j++){let m=0,v=0,l=0; for(let i=0;i<n;i++){m+=M.data[i][j]||0;v+=V.data[i][j]||0;l+=L.data[i][j]||0}
    if(m+v===0) z++; else e1=Math.max(e1,Math.abs(m+v-1)); e2=Math.max(e2,Math.abs(l-(L.data[n][j]||0)))}
  return {lv,n,out,dt:d.reduce((a,b)=>a+b,0),tp,tm,tv,e1,e2,z};
}
async function shockSel(){
  await ensureMeta(); const q=$('sq').value.trim();
  $('ss').innerHTML=MAP.filter(p=>!q||(p.bn+p.b+p.sn+p.mn+p.ln).includes(q)).slice(0,300).map(p=>`<option value="${p.b}">${p.b} ${p.bn} (${p.ln})</option>`).join('');
}
function shockList(){
  $('slist').innerHTML=scen.length?scen.map((s,k)=>`<li>${s.code} ${esc(MAPB[s.code].bn)}: +${s.a.toLocaleString()}백만원 <button class="btn ghost" data-k="${k}">삭제</button></li>`).join(''):'<li>시나리오를 추가하세요.</li>';
  shockCalc();
}
async function shockCalc(){
  if(!scen.length){$('sres').innerHTML='';$('verify').textContent='시나리오를 추가하면 선택한 분류(상단)의 계수표로 계산합니다.';return}
  const lv=lvl(); await ensure(lv); await ensureMeta();
  const R=await calc(lv), all=await Promise.all(Object.keys(LV).map(calc)); lastRes=R;
  $('verify').textContent=`분석 수준: ${LV[lv]} (${R.n}개 산업)\n검증① 부가가치유발 + 수입유발 = 1: 최대 오차 ${R.e1.toExponential(2)} (계수가 모두 0인 열 ${R.z}개 제외)\n검증② 생산유발계수 열합 vs 표의 열합 행: 최대 오차 ${R.e2.toExponential(2)}\n결과: ${R.e1<1e-4&&R.e2<1e-3?'통과':'확인 필요'}`;
  const out=[...R.out].sort((a,b)=>b.p-a.p), top=out.slice(0,15);
  $('sres').innerHTML=`<div class="cards"><div>수요 증가<b>${Math.round(R.dt).toLocaleString()}</b>백만원</div><div>생산유발<b>${Math.round(R.tp).toLocaleString()}</b>승수 ${(R.tp/R.dt).toFixed(3)}배</div><div>수입유발<b>${Math.round(R.tm).toLocaleString()}</b>수입유발률 ${(R.tm/R.dt*100).toFixed(1)}%</div><div>부가가치유발<b>${Math.round(R.tv).toLocaleString()}</b>부가가치율 ${(R.tv/R.dt*100).toFixed(1)}%</div></div>
  <h2>생산유발액 상위 15개 산업 (${LV[lv]}, 백만원)</h2><button id="scsv" class="btn">전체 ${R.n}개 산업 CSV 다운로드</button>
  <div class="chart tall" style="margin-top:10px"><canvas id="cShock"></canvas></div><div class="guide" id="g-shock"></div>
  <div class="scroll"><table>${tbl(['코드','산업','생산유발액(백만원)','수입유발액(백만원)','부가가치유발액(백만원)'],top.map(r=>[r.code,r.name,Math.round(r.p),Math.round(r.m),Math.round(r.v)]))}</table></div>
  <h2>분류 수준별 결과 비교</h2><p class="note">같은 시나리오를 4개 분류의 계수표로 각각 계산합니다. 분류가 거칠수록 산업 내부의 차이가 평균에 묻혀 결과가 달라집니다.</p>
  <div class="chart short"><canvas id="cCmp"></canvas></div><div class="guide" id="g-cmp"></div>
  <div class="scroll"><table>${tbl(['분류','산업 수','생산유발액(백만원)','승수(배)','수입유발률(%)','부가가치율(%)'],all.map(a=>[LV[a.lv],a.n,Math.round(a.tp),+(a.tp/a.dt).toFixed(3),+(a.tm/a.dt*100).toFixed(1),+(a.tv/a.dt*100).toFixed(1)]))}</table></div>`;
  draw('cShock',{type:'bar',data:{labels:top.map(r=>r.name),datasets:[{label:'생산유발액(백만원)',data:top.map(r=>Math.round(r.p)),backgroundColor:C().ex},{label:'수입유발액(백만원)',data:top.map(r=>Math.round(r.m)),backgroundColor:C().im},{label:'부가가치유발액(백만원)',data:top.map(r=>Math.round(r.v)),backgroundColor:C().lab}]},options:{indexAxis:'y'}});
  guide('shock','막대는 증가한 수요를 채우기 위해 각 산업에서 늘어나는 생산(파랑), 수입(주황), 부가가치(초록)입니다. 대체로 첫 막대가 충격을 직접 받은 산업이고 나머지는 연관 산업으로의 파급입니다.',
    `수요 ${Math.round(R.dt).toLocaleString()}백만원이 전 산업에서 생산 ${Math.round(R.tp).toLocaleString()}백만원(승수 ${(R.tp/R.dt).toFixed(2)})을 유발합니다. 이 중 ${(R.tm/R.dt*100).toFixed(1)}%는 수입으로 빠져나가고 ${(R.tv/R.dt*100).toFixed(1)}%가 국내 부가가치로 남습니다. 직접 충격 산업 다음으로 생산유발이 큰 산업은 ${top[1].name}입니다.`);
  const mu=all.map(a=>a.tp/a.dt);
  draw('cCmp',{type:'bar',data:{labels:all.map(a=>LV[a.lv]),datasets:[{label:'생산유발 승수(배)',data:mu.map(v=>+v.toFixed(3)),backgroundColor:C().ex}]},options:{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,title:{display:true,text:'배'}}}}});
  guide('cmp','막대는 분류 수준별 생산유발 승수(= 총 생산유발액 ÷ 수요 증가액)입니다. 높을수록 파급이 큽니다.',
    `승수는 ${LV.b} ${mu[0].toFixed(3)}배, ${LV.s} ${mu[1].toFixed(3)}배, ${LV.m} ${mu[2].toFixed(3)}배, ${LV.l} ${mu[3].toFixed(3)}배입니다. 분류를 묶으면 충격 업종의 고유한 구조가 같은 대분류의 평균으로 대체되어 값이 달라지므로, 세부 업종 분석에는 기본부문이 적합합니다.`);
  $('scsv').onclick=()=>{const csv='\ufeff코드,산업,생산유발액(백만원),수입유발액(백만원),부가가치유발액(백만원)\n'+out.map(r=>`${r.code},"${r.name}",${r.p.toFixed(0)},${r.m.toFixed(0)},${r.v.toFixed(0)}`).join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`shock_${lv}.csv`;a.click()};
}

// ---------- 원자료 탐색 ----------
let X=null;
function rowUnit(name,k){ if(/구성비/.test(name)) return '% (구성비)'; if(/영향력|감응도/.test(name)) return '무단위 (전산업 평균=1)'; if(/유발계수/.test(name)) return '무단위 (배)'; return SHEET_UNIT[k]; }
async function expInit(){
  await ensureMeta(); const lv=lvl();
  $('xs').innerHTML=META[lv].sheets.map(s=>`<option value="${s.id}">${s.id+1}. ${s.title} [${SHEET_UNIT[s.id].split(' ')[0]}]</option>`).join('');
  await expSheet();
}
async function expSheet(){ X=await sheet(lvl(),+$('xs').value); $('xq').value=''; $('xu').textContent='시트 단위: '+SHEET_UNIT[+$('xs').value]+' · 2023년 가격 · 생산자가격'; expRows() }
function expRows(){
  const q=$('xq').value.trim(), idx=X.rowNames.map((n,i)=>i).filter(i=>!q||(X.rowNames[i]+X.rowCodes[i]).includes(q)).slice(0,500);
  $('xr').innerHTML=idx.map(i=>`<option value="${i}">${X.rowCodes[i]} ${X.rowNames[i]}</option>`).join(''); expTable();
}
function expTable(){
  const i=+$('xr').value, q=$('xc').value.trim(), nz=$('xnz').checked, k=+$('xs').value;
  if(isNaN(i)||!X.data[i]){$('xtable').innerHTML='';$('xinfo').textContent='일치하는 행이 없습니다.';return}
  const rows=[]; X.colCodes.forEach((c,j)=>{const v=X.data[i][j]; if((nz&&(v===0||v==null))||(q&&!(X.colNames[j]+c).includes(q))) return; rows.push([c,X.colNames[j],v])});
  $('xinfo').textContent=`${X.rowCodes[i]} ${X.rowNames[i]} → ${rows.length}개 열 · 이 행의 단위: ${rowUnit(X.rowNames[i],k)}`;
  $('xtable').innerHTML=tbl(['열 코드','열 이름','원자료 값'],rows);
}

// ---------- 분류 검색 ----------
async function clsRender(){
  await ensureMeta(); const q=$('cq').value.trim();
  $('ccards').innerHTML=Object.keys(LV).map(k=>`<div>${LV[k]}<b>${META[k].n}개</b>산업</div>`).join('');
  const rows=MAP.filter(p=>!q||Object.values(p).some(v=>v.includes(q)));
  $('cinfo').textContent=`기본부문 ${rows.length}개 일치${rows.length>100?' (상위 100개만 표시)':''}`;
  $('ctable').innerHTML=tbl(['기본부문 코드','기본부문','소분류','중분류','대분류'],rows.slice(0,100).map(p=>[p.b,p.bn,`${p.s} ${p.sn}`,`${p.m} ${p.mn}`,`${p.l} ${p.ln}`]));
}

// ---------- 이벤트 ----------
$('loadBtn').addEventListener('click',()=>loadLevel(lvl()).then(()=>renderers[current]()).catch(()=>{}));
$('lv').addEventListener('change',()=>{ setStat(loaded[lvl()]?`✔ ${LV[lvl()]} 이미 불러옴`:`${LV[lvl()]}은(는) 아직 불러오지 않았습니다. 버튼을 누르세요.`,loaded[lvl()]); if(IOP.includes(current)) renderers[current]() });
['im1','iord','ix','iy'].forEach(i=>$(i).addEventListener('change',run(indRender))); $('iq').addEventListener('input',indTable);
$('lq').addEventListener('change',linkTable);
$('xs').addEventListener('change',expSheet); $('xq').addEventListener('input',expRows); $('xr').addEventListener('change',expTable); $('xc').addEventListener('input',expTable); $('xnz').addEventListener('change',expTable);
$('cq').addEventListener('input',clsRender);
$('sq').addEventListener('input',shockSel);
$('sadd').addEventListener('click',()=>{const a=+$('sa').value; if(!(a>0)||!$('ss').value){$('sstat').textContent='업종을 고르고 0보다 큰 금액을 입력하세요.';return} $('sstat').textContent=''; scen.push({code:$('ss').value,a}); shockList()});
$('sclr').addEventListener('click',()=>{scen=[];shockList()});
$('slist').addEventListener('click',e=>{const k=e.target.dataset.k; if(k!=null){scen.splice(+k,1);shockList()}});
$('presets').addEventListener('click',async e=>{const k=e.target.dataset.k; if(k==null) return; await ensureMeta(); scen=[{code:PRESETS[k][1],a:PRESETS[k][2]}]; shockList()});
const IOP=['ind','link','shock','exp'];
renderers.ind=run(indRender); renderers.link=run(linkRender); renderers.exp=run(expInit);
renderers.shock=async()=>{await shockSel(); try{ await ensure(lvl()) }catch(e){} shockList()};
renderers.cls=clsRender; renderers.unit=()=>{};
if(['ind','link','exp','shock','cls','unit'].includes(current)) renderers[current]();
