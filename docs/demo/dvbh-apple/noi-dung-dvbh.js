/* =====================================================================
   NỘI DUNG DVBH cho demo khung Apple — DỮ LIỆU GIẢ (không phải dữ liệu thật).
   Ghép vào bộ máy demo EO Mua hàng bởi tao-demo.mjs. Biến dùng chung từ bộ máy:
   R, pick, rint, $, vn, sl, TODAY, iso, fmt, fmtN, addD, T, TS, TD, rowsT, drawT, strip, kpi, S, go, sheet, fld, inpt, selc, tarea, g2,
   mini, colChart, toast, svg, closeAll.
   ===================================================================== */
const ME='Trần Hoàng',MEI='TH',VAI='Giám sát · Hà Nội 1';
const KV=['Hà Nội 1','Hà Nội 2','Hải Phòng','Nghệ An','Đà Nẵng','HCM 1','HCM 2','Cần Thơ'];
const KTV=['Nguyễn Văn An','Lê Đức Bình','Phạm Quốc Cường','Trần Minh Dũng','Hoàng Văn Em','Vũ Tiến Giang','Đặng Hữu Hải','Bùi Công Khoa','Ngô Thanh Long','Đỗ Mạnh Quân'];
const HANG=[['Karofi','Lọc nước',['KAQ-U95','KAQ-D33','KSI90']],['Korihome','Gia dụng',['WPK-938','BEK-628']],['Daikin','Điều hòa',['FTKB25','FTKF35']],['Casper','Điều hòa',['GC-12IS','TC-09IS']],['Kangaroo','Lọc nước',['KG100HA','KG10A3']]];
const LYC=['Bảo hành','Bảo hành','Sửa chữa dịch vụ','Lắp đặt','Bảo dưỡng'];
const NKH=['Thường','Thường','Thường','Thường','VIP','SVIP','B2B'];
const HO=['Nguyễn','Trần','Lê','Phạm','Hoàng','Vũ','Đỗ','Bùi','Đặng','Ngô'],TEN=['Thị Lan','Văn Hùng','Minh Thu','Quốc Bảo','Thanh Hà','Đức Anh','Ngọc Mai','Hữu Phúc','Thu Trang','Văn Toàn'];
const GTT={CHUA:['Chưa giải trình','b-warn'],TAI:['Cần tái giải trình','b-err'],LO:['Lỡ kế hoạch','b-vio'],DA:['Đã GT hôm nay','b-ok']};
const LYDO=['Chờ linh kiện','KH hẹn lại lịch','Chờ đối tác xác nhận','KTV quá tải','Chờ đổi máy','Không liên lạc được KH'];
const BUOC=[['B1','Khởi tạo','CSKH'],['B2','Lịch hẹn','KTV / Trạm'],['B3','Đặt LK','KTV / Giám sát'],['B4','Mua hàng','Mua hàng / Kho'],['B5','Giao LK','Kho'],['B6','Đóng ca','KTV / Trạm'],['B7','Trả xác','KTV / Admin BH'],['B8','XN xác','Admin BH / Kế toán']].map(([k,l,ai])=>({k,l,ai}));
const TUOI=[{k:'N1',l:'< 1 ngày',a:0,b:0},{k:'N2',l:'1–3 ngày',a:1,b:2},{k:'N3',l:'3–5 ngày',a:3,b:4},{k:'N4',l:'5–7 ngày',a:5,b:6},{k:'N5',l:'7–10 ngày',a:7,b:9},{k:'N6',l:'10–14 ngày',a:10,b:13},{k:'N7',l:'≥ 14 ngày',a:14,b:999}];
const nhomTuoi=t=>TUOI.find(x=>t>=x.a&&t<=x.b).k;

const CA=[];
for(let i=0;i<160;i++){
  const h=pick(HANG),tuoi=pick([0,0,1,1,2,2,3,3,4,5,6,7,8,9,11,12,15,17,22]),dong=i%8===7;
  const buoc=dong?rint(6,8):tuoi<2?rint(1,2):pick([2,3,3,4,4,5,6]);
  const gt=dong?'DA':tuoi<1?'DA':pick(['CHUA','CHUA','CHUA','DA','DA','TAI','LO']);
  const kv=i%3===0?'Hà Nội 1':pick(KV);
  CA.push({id:i+1,ma:String(4815200+i*37),kh:pick(HO)+' '+pick(TEN),sdt:'09'+rint(10,99)+' *** '+rint(100,999),nkh:pick(NKH),kv,tram:kv+' · Trạm '+rint(1,3),ktv:pick(KTV),
    hang:h[0],nganh:h[1],model:pick(h[2]),serial:'SN'+rint(10000000,99999999),lyc:pick(LYC),ngay:addD(-tuoi),tuoi:dong?0:tuoi,buoc,gt,
    lydo:gt==='CHUA'?'':pick(LYDO),khGt:gt==='LO'?addD(-rint(1,4)):gt==='CHUA'?'':addD(rint(0,3)),tc:R()<.09,dong,ngayDong:dong?addD(-rint(0,20)):'',
    sla:dong?(R()<.82?'Đúng hạn':'Quá hạn'):(tuoi<=2?'Trong hạn':tuoi<=4?'Sắp quá hạn':'Quá hạn')});
}
const TON=CA.filter(c=>!c.dong),DONGCA=CA.filter(c=>c.dong);
const CB={cgt:c=>c.gt!=='DA',gt3:c=>c.gt==='CHUA'&&c.tuoi>3,lo:c=>c.gt==='LO',tai:c=>c.gt==='TAI',vip:c=>['VIP','SVIP'].includes(c.nkh)&&c.gt!=='DA'&&c.tuoi>=1,
  ceo:c=>c.tuoi>20||(['VIP','SVIP'].includes(c.nkh)&&c.tuoi>=4)||(c.tc&&c.tuoi>=5)};
const CBL={cgt:'Cần giải trình (tổng)',gt3:'Chưa GT > 3 ngày',lo:'Lỡ kế hoạch',tai:'Tái giải trình',vip:'VIP/SVIP ≥ 24h',ceo:'Cảnh báo cấp 2 (CEO)'};
const nCB=k=>TON.filter(CB[k]).length;
const daGtHomNay=TON.filter(c=>c.gt==='DA').length;

/* tranh chấp + khảo sát (giả) */
const TC=TON.filter(c=>c.tc).concat(DONGCA.slice(0,6)).map((c,i)=>({id:i+1,caId:c.id,ma:'TC-2612-'+String(i+11).padStart(3,'0'),ca:c.ma,kh:c.kh,kv:c.kv,
  pl:pick(['Chậm xử lý','Thái độ KTV','Chất lượng sửa chữa','Đòi đổi máy']),md:pick(['Bình thường','Bình thường','Cao','Rất nghiêm trọng']),
  tt:pick(['Chờ xử lý','Đang mở','Đang mở','Xử lý chưa xong','Đã kết thúc']),nguoi:pick(['Lê Thu (CSKH)','Đỗ Hà (TBP CSKH)',ME]),han:addD(rint(-3,4)),capNhat:addD(-rint(0,6))}));
const KS=CA.filter(c=>c.dong||c.buoc>=6).concat(TON.slice(0,40)).slice(0,70).map((c,i)=>({id:i+1,caId:c.id,ca:c.ma,kh:c.kh,sdt:c.sdt,kv:c.kv,ktv:c.ktv,nguon:pick(['CRM 3T','CRM 3T','CRM KRF']),
  tt:pick(['Cần gọi','Cần gọi','Chưa gọi lần nào','Chờ gọi lại','Quá hạn khảo sát','Đã xử lý xong']),han:addD(rint(-2,5)),lan:rint(0,3),cskh:pick(['Lê Thu','Phạm Hằng','Bùi Linh','(chưa gán)'])}));

/* việc của tôi — thẻ trên Tổng quát */
const VIEC=[
  {k:'gt',l:'Giải trình tồn',c:nCB('cgt'),loi:nCB('gt3'),go:'ton:cgt',sub:[['Chưa GT > 3 ngày',nCB('gt3')],['Lỡ kế hoạch',nCB('lo')],['Tái giải trình',nCB('tai')]]},
  {k:'ceo',l:'Cảnh báo tồn cấp 2 (CEO)',c:nCB('ceo'),loi:nCB('ceo'),go:'ton:ceo',sub:[['Tồn > 20 ngày',TON.filter(c=>c.tuoi>20).length],['VIP/SVIP ≥ 4 ngày',TON.filter(c=>['VIP','SVIP'].includes(c.nkh)&&c.tuoi>=4).length]]},
  {k:'tc',l:'Tranh chấp được nhắc tên',c:TC.filter(t=>t.nguoi===ME&&t.tt!=='Đã kết thúc').length,loi:0,go:'tc',sub:[['Quá hạn cập nhật ≥ 3 ngày',2]]},
  {k:'lk',l:'Ca thiếu linh kiện',c:TON.filter(c=>c.buoc===3||c.buoc===4).length,loi:0,go:'lk-thieu',sub:[['Chờ > 5 ngày',TON.filter(c=>(c.buoc===3||c.buoc===4)&&c.tuoi>5).length]]},
];
const VIEC_TONG=VIEC.reduce((s,v)=>s+v.c,0);

const LOGO=document.querySelector('.mbar .logo').src; /* logo thật của app (frontend/public/icon-192.png), tao-demo.mjs nhúng vào thanh điện thoại */
const NAV=[
  {id:'tq',l:'Tổng quan',ic:'home',groups:[{items:[{id:'tq',l:'Tổng quát'}]},{h:'Báo cáo',items:[{id:'bc-dt',l:'Báo cáo doanh thu'},{id:'bc-lk',l:'Báo cáo lũy kế'},{id:'bc-vp',l:'Báo cáo vi phạm'},{id:'bc-kpi',l:'BC KPIs tháng'}]}]},
  {id:'ton',l:'Quản lý tồn',ic:'clock',bd:nCB('cgt'),groups:[
    {h:'Cách xem',items:[{id:'ton',l:'Danh sách ca tồn',c:TON.length},{id:'ton-bc',l:'Báo cáo tồn'},{id:'ton-dong',l:'Ca đã đóng',c:DONGCA.length}]},
    {h:'Cần giải trình',items:['cgt','gt3','lo','tai','vip'].map(k=>({id:'ton:'+k,l:CBL[k],c:nCB(k),m:k==='cgt'||k==='vip'?'cam':k==='lo'?'tim':'do'}))},
    {h:'Cảnh báo tồn',items:[{id:'ton:ceo',l:'Cấp 2 (CEO)',c:nCB('ceo'),m:'red'}]}]},
  {id:'tc',l:'Tranh chấp',ic:'shield',bd:TC.filter(t=>t.tt==='Chờ xử lý').length,groups:[{items:[{id:'tc',l:'Quản lý tiến trình',c:TC.length},{id:'tc-ai',l:'Chờ xác nhận AI',c:4,m:'cam'},{id:'tc-dt',l:'Luồng duyệt đổi trả',c:3},{id:'tc-td',l:'Theo dõi đổi trả',c:7},{id:'tc-dm',l:'KN đổi máy',c:2},{id:'tc-bq',l:'Tranh chấp bỏ qua'}]}]},
  {id:'ks',l:'Khảo sát',ic:'users',bd:KS.filter(k=>k.tt==='Quá hạn khảo sát').length,groups:[{h:'Danh sách',items:[{id:'ks',l:'Tất cả ca khảo sát',c:KS.length},{id:'ks:can',l:'Cần gọi',c:KS.filter(k=>['Cần gọi','Chưa gọi lần nào'].includes(k.tt)).length,m:'cam'},{id:'ks:lai',l:'Chờ gọi lại',c:KS.filter(k=>k.tt==='Chờ gọi lại').length},{id:'ks:qh',l:'Quá hạn khảo sát',c:KS.filter(k=>k.tt==='Quá hạn khảo sát').length,m:'do'}]},
    {h:'Khác',items:[{id:'ks-bc',l:'Báo cáo khảo sát'},{id:'ks-ls',l:'Lịch sử khảo sát'},{id:'ks-lt',l:'Danh sách loại trừ'},{id:'ks-vp',l:'Vi phạm đã chốt'}]}]},
  {id:'lkien',l:'Linh kiện',ic:'tag',bd:12,groups:[{items:[{id:'lk-thieu',l:'Ca thiếu linh kiện',c:TON.filter(c=>c.buoc===3||c.buoc===4).length},{id:'lk-dat',l:'Đặt mua linh kiện',c:12,m:'red'},{id:'lk-tra',l:'Đơn trả hàng'},{id:'lk-dm',l:'Danh mục linh kiện'}]}]},
  {id:'vh',l:'Vận hành',ic:'grid',groups:[{items:[{id:'gas',l:'Đánh giá nạp gas',c:6},{id:'lap',l:'Ca lặp',c:9},{id:'nskx',l:'QL NSKX'},{id:'dst',l:'Danh sách tổng'},{id:'sdt',l:'Sửa DT · HĐ · BH'}]}]},
  {id:'ht',l:'Hệ thống',ic:'gear',bottom:1,groups:[{h:'Chỉ Admin',items:[{id:'imp',l:'Import data'},{id:'set',l:'Settings'},{id:'usr',l:'Quản lý User',c:3,m:'red'}]},{h:'Cá nhân',items:[{id:'cn',l:'Cài đặt cá nhân'}]}]},
];
const ICO={'tq':'home','bc-dt':'trend','bc-lk':'trend','bc-vp':'shield','bc-kpi':'calendar','ton':'list','ton-bc':'trend','ton-dong':'check','ton:cgt':'edit','ton:gt3':'clock','ton:lo':'calendar','ton:tai':'refresh','ton:vip':'user','ton:ceo':'bell',
  'tc':'shield','tc-ai':'eye','tc-dt':'refresh','tc-td':'list','tc-dm':'refresh','tc-bq':'x','ks':'list','ks:can':'send','ks:lai':'clock','ks:qh':'bell','ks-bc':'trend','ks-ls':'file','ks-lt':'x','ks-vp':'shield',
  'lk-thieu':'clock','lk-dat':'clipboard','lk-tra':'refresh','lk-dm':'tag','gas':'eye','lap':'refresh','nskx':'eye','dst':'list','sdt':'edit','imp':'upload','set':'gear','usr':'users','cn':'user'};
const rootOf=id=>{if(id==='ca')return 'ton';for(const n of [...NAV].reverse())for(const g of n.groups)if(g.items.some(x=>x.id===id||x.id===id.split(':')[0]))return n.id;return 'tq'};
const labelOf=id=>{for(const n of NAV)for(const g of n.groups){const x=g.items.find(x=>x.id===id);if(x)return x.l}return ''};

/* ---------- khối hiển thị ---------- */
const badgeGt=g=>`<span class="badge ${GTT[g][1]}">${GTT[g][0]}</span>`;
const badgeNkh=n=>n==='Thường'?'<span class="muted">Thường</span>':`<span class="badge ${n==='SVIP'?'b-vio':n==='VIP'?'b-warn':'b-info'}">${n}</span>`;
const badgeBuoc=c=>{const b=BUOC[c.buoc-1];return `<span class="badge ${c.dong&&c.buoc>=6?'b-ok':c.buoc===3||c.buoc===4?'b-warn':'b-info'}">${b.k} · ${b.l}</span>`};
const tuoiTxt=t=>`<b class="tnum" style="color:${t>=14?'var(--coral-600)':t>=5?'var(--amber-600)':'var(--ink)'}">${t} ngày</b>`;
const caLink=c=>`<span class="lk mono">${c.ma}</span>`;
const slaB=s=>`<span class="badge ${s==='Quá hạn'?'b-err':s==='Sắp quá hạn'?'b-warn':'b-ok'}">${s}</span>`;

/* ---------- bảng ca tồn (dùng chung cho mọi cách xem) ---------- */
function colsCa(){return [
  {k:'ma',l:'ID ca',t:'text',r:r=>caLink(r)+(r.tc?' <span class="cb r" title="Có tranh chấp / KN">TC</span>':''),m:'title'},
  {k:'kh',l:'Khách hàng',t:'text',m:'sub'},
  {k:'nkh',l:'Nhóm KH',t:'set',r:r=>badgeNkh(r.nkh),m:'badge'},
  {k:'kv',l:'Khu vực',t:'set',m:'meta'},
  {k:'tram',l:'Trạm',t:'set'},
  {k:'ktv',l:'KTV',t:'set',m:'sub'},
  {k:'hang',l:'Hãng',t:'set'},
  {k:'nganh',l:'Ngành',t:'set'},
  {k:'model',l:'Model',t:'text'},
  {k:'lyc',l:'Loại yêu cầu',t:'set'},
  {k:'ngay',l:'Tiếp nhận',t:'date',m:'meta'},
  {k:'tuoi',l:'Tuổi tồn',t:'num',al:'r',r:r=>tuoiTxt(r.tuoi),m:'amt'},
  {k:'nhom',l:'Nhóm tồn',t:'set',v:r=>TUOI.find(x=>x.k===nhomTuoi(r.tuoi)).l},
  {k:'buoc',l:'Bước',t:'set',v:r=>BUOC[r.buoc-1].k+' · '+BUOC[r.buoc-1].l,r:badgeBuoc,m:'badge'},
  {k:'gt',l:'Giải trình',t:'set',v:r=>GTT[r.gt][0],r:r=>badgeGt(r.gt),m:'badge'},
  {k:'lydo',l:'Lý do',t:'text',r:r=>r.lydo?`<span class="o-gon" title="${r.lydo}">${r.lydo}</span>`:'—'},
  {k:'khGt',l:'Kế hoạch xử lý',t:'date',m:'meta'},
  {k:'sla',l:'SLA',t:'set',r:r=>slaB(r.sla)}]}
TS.ton={F:{},S:{k:'tuoi',d:-1},sel:new Set(),hide:new Set(['tram','model','nganh','khGt'])};

function openGT(ds){const n=ds.length;
  sheet(`Giải trình ${n} ca`,`<div class="muted" style="font-size:12.5px;margin-bottom:10px">${n>1?'1 nội dung áp cho mọi ca đã chọn / đang lọc — mỗi ca vẫn lưu riêng 1 dòng giải trình.':'Hạn chốt số giải trình trong ngày: 17:30.'}</div>
   <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${ds.slice(0,12).map(c=>`<span class="badge">${c.ma}</span>`).join('')}${n>12?`<span class="badge">+${n-12}</span>`:''}</div>
   ${g2(fld('Lý do tồn',selc(LYDO),1),fld('Kế hoạch xử lý xong',inpt(addD(1),'','date'),1))}<div style="height:10px"></div>${fld('Nội dung giải trình',tarea('Ghi rõ đang chờ gì, ai xử lý, hẹn khi nào…',3),1)}
   <label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:13.5px"><input type="checkbox" style="accent-color:var(--brand-h)"> Gộp lý do giống nhau</label>`,'Lưu giải trình ›',()=>toast(`Đã lưu giải trình cho ${n} ca (demo)`))}

const SCR={};
/* ---------- TỔNG QUÁT ---------- */
SCR.tq={title:'Tổng quát',sub:'Xin chào '+ME+' · '+VAI,body(){
  const byKv=KV.map(k=>({l:k.replace('Hà Nội','HN').replace('Hải Phòng','HP').replace('Nghệ An','NA').replace('Đà Nẵng','ĐN').replace('Cần Thơ','CT'),v:[TON.filter(c=>c.kv===k).length,TON.filter(c=>c.kv===k&&c.gt!=='DA').length]}));
  const tc={};TON.forEach(c=>{const k=nhomTuoi(c.tuoi);tc[k]=(tc[k]||0)+1});const tl={};TON.filter(CB.cgt).forEach(c=>{const k=nhomTuoi(c.tuoi);tl[k]=(tl[k]||0)+1});
  const ld={};TON.filter(c=>c.lydo).forEach(c=>ld[c.lydo]=(ld[c.lydo]||0)+1);const ldm=Math.max(...Object.values(ld));
  return `<div class="sec">Việc cần xử lý của bạn <span class="badge b-err">${VIEC_TONG}</span></div>
  <div class="g4" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${VIEC.map(v=>`<div class="vc" data-go="${v.go}"><div class="h">${v.l}<b class="${v.loi?'':'cam'}">${v.c}</b></div>${v.sub.map(s=>`<div class="r"><span>${s[0]}</span><b>${s[1]}</b></div>`).join('')}</div>`).join('')}</div>
  <div class="sec">Bảng điều khiển · tuần 49</div>
  <div class="g4">${kpi('% SLA đúng hạn (tuần)','87%','tuần trước 84%','ok')}${kpi('Ca đang tồn',TON.length,`${nCB('ceo')} ca cảnh báo cấp 2`,'','ton')}${kpi('Đã giải trình hôm nay',`${daGtHomNay} / ${TON.length}`,'chốt số lúc 17:30','','ton:cgt')}${kpi('Khảo sát hài lòng','92%',`${KS.filter(k=>k.tt==='Quá hạn khảo sát').length} ca quá hạn gọi`,'','ks')}</div>
  <div style="height:16px"></div>${strip('tq',TUOI,tc,tl,'Ca tồn theo tuổi tồn (số đỏ = chưa giải trình)')}
  <div class="g2" style="margin-top:16px"><div class="card"><h3>Tồn theo khu vực<span class="sp"></span><span class="seg"><button class="on">Hôm nay</button><button>Tuần</button></span></h3>
    ${colChart(byKv,[{c:'#0071e3',n:'Ca tồn'},{c:'#ff9500',n:'Chưa giải trình'}])}</div>
   <div class="card"><h3>Lý do giải trình (tồn hiện tại)</h3><div class="bars">${Object.entries(ld).sort((a,b)=>b[1]-a[1]).map(([a,b])=>`<div class="bar"><span>${a}</span><span class="tr"><i style="width:${b/ldm*100}%;background:#0071e3"></i></span><span class="v">${b}</span></div>`).join('')}</div>
    <div class="note blue" style="margin-top:14px">Bấm 1 cột / 1 lý do để lọc danh sách ca tồn (bản thật).</div></div></div>`}};

/* ---------- QUẢN LÝ TỒN ---------- */
SCR.ton={title:'Quản lý tồn',body(){const cb=S.scr.split(':')[1];
  let rs=cb?TON.filter(CB[cb]):TON;const sel=S.moc.ton;const tc={},tl={};rs.forEach(c=>{const k=nhomTuoi(c.tuoi);tc[k]=(tc[k]||0)+1;if(c.gt!=='DA')tl[k]=(tl[k]||0)+1});
  if(sel)rs=rs.filter(c=>nhomTuoi(c.tuoi)===sel);
  return `<div class="g4">${kpi('Ca tồn',TON.length,'toàn khu vực phụ trách','','ton')}${kpi('Cần giải trình',nCB('cgt'),`${nCB('gt3')} chưa GT > 3 ngày`,'red','ton:cgt')}${kpi('Đã GT hôm nay',daGtHomNay,'tỷ lệ '+Math.round(daGtHomNay/TON.length*100)+'%','ok')}${kpi('Cảnh báo cấp 2 (CEO)',nCB('ceo'),'tồn > 20 ngày · VIP ≥ 4 ngày','red','ton:ceo')}</div>
  <div style="height:12px"></div>${strip('ton',TUOI,tc,tl,'Nhóm tuổi tồn — bấm 1 mốc để lọc danh sách')}
  ${cb?`<div class="note blue" style="margin:12px 0 0">Đang xem nhóm <b>${CBL[cb]}</b> — ${rs.length} ca. <button class="lnk" data-go="ton">Xem tất cả ca tồn ×</button></div>`:''}
  ${T('ton',colsCa(),rs,{title:cb?CBL[cb]:'Danh sách ca tồn',tren:1,sel:1,bulk:1,click:r=>go('ca',r.id),sumTxt:r=>`${r.filter(c=>c.gt!=='DA').length} chưa GT`})}`},
  dock(){const rs=rowsT('ton');const can=rs.filter(c=>c.gt!=='DA');
    return {step:`${can.length} ca cần GT`,role:'Giám sát',msg:'Không tick = áp cho mọi ca đang lọc',main:['Giải trình hàng loạt ›',()=>openGT(can)],
      more:[['Tạm tính tỷ lệ GT','',()=>toast(`Tạm tính: ${daGtHomNay}/${TON.length} ca đã GT (chốt chính thức 17:30)`)],['⊘ Loại trừ KV / ngày','',()=>tool('loaitru')],['✎ Sửa số đã GT','',()=>tool('suaso')],['↻ Đồng bộ CRM','',()=>toast('Đang đồng bộ… (demo)')],['↓ Tải khoảng ngày','',()=>toast('Đã tải khoảng ngày (demo)')]]}}};
SCR['ton-bc']={title:'Báo cáo tồn',sub:'theo khu vực · bấm 1 dòng để mở danh sách đã lọc',body(){
  const rows=KV.map((k,i)=>{const r={id:i+1,kv:k};const cs=TON.filter(c=>c.kv===k);r.tong=cs.length;TUOI.forEach(t=>r['t'+t.a]=cs.filter(c=>nhomTuoi(c.tuoi)===t.k).length);r.cgt=cs.filter(CB.cgt).length;r.da=cs.filter(c=>c.gt==='DA').length;r.tb=cs.length?+(cs.reduce((s,c)=>s+c.tuoi,0)/cs.length).toFixed(1):0;return r});
  const cols=[{k:'kv',l:'Khu vực',t:'set',r:r=>`<b>${r.kv}</b>`,m:'title'},{k:'tong',l:'Tổng tồn',t:'num',al:'r',m:'amt'},...TUOI.map(t=>({k:'t'+t.a,l:t.l,t:'num',al:'r'})),{k:'cgt',l:'Cần GT',t:'num',al:'r',r:r=>`<b style="color:var(--coral-600)">${r.cgt}</b>`,m:'meta'},{k:'da',l:'Đã GT hôm nay',t:'num',al:'r',m:'meta'},{k:'tb',l:'Tuổi tồn TB',t:'num',al:'r',m:'meta'}];
  return `<div class="card"><h3>Tồn theo khu vực</h3>${colChart(rows.map(r=>({l:r.kv.replace('Hà Nội','HN'),v:[r.tong,r.cgt]})),[{c:'#0071e3',n:'Tổng tồn'},{c:'#ff3b30',n:'Cần giải trình'}])}</div>
  ${T('tonbc',cols,rows,{title:'Bảng báo cáo tồn',tren:1,click:r=>{TS.ton.F={kv:[r.kv]};go('ton')},foot:rs=>cols.map(c=>`<td class="${c.al||''}"><b>${c.k==='kv'?'Cộng':c.k==='tb'?'':sl(rs.reduce((s,r)=>s+(+r[c.k]||0),0))}</b></td>`).join('')})}`}};
SCR['ton-dong']={title:'Ca đã đóng',sub:'dữ liệu ca đóng đọc từ bản lưu (R2) + bộ nhớ máy',body(){
  return T('dong',[...colsCa().filter(c=>!['tuoi','nhom','gt','lydo','khGt'].includes(c.k)),{k:'ngayDong',l:'Ngày đóng',t:'date',m:'meta'}],DONGCA,{title:'Ca đã đóng',tren:1,click:r=>go('ca',r.id)})}};

/* ---------- CHI TIẾT CA (thay popup) ---------- */
const NK=c=>{const ev=[['kh','Tạo ca từ CRM','Hệ thống',-c.tuoi-1],['kh','Phân công KTV '+c.ktv,'Trạm '+c.tram.split('Trạm ')[1],-c.tuoi],['lh','Xác nhận lịch hẹn','KTV',-Math.max(0,c.tuoi-1)],['gt','Giải trình: '+(c.lydo||'Chờ linh kiện'),ME,-1],['tc','Ghi chú: "KH hẹn chiều mai"','CSKH Lê Thu',0]];
  const MAU={kh:'#2fb350',lh:'#0071e3',gt:'#ff9500',tc:'#af52de'};return ev.map(([n,t,a,d])=>`<div class="ev"><i style="background:${MAU[n]}"></i><div><b style="font-weight:600">${t}</b><div class="w">${a} · ${fmt(addD(d))} ${String(rint(8,17)).padStart(2,'0')}:${String(rint(0,59)).padStart(2,'0')}</div></div></div>`).reverse().join('')};
function flowCa(c){const idx=c.dong&&c.buoc===8?8:c.buoc-1;return BUOC.map((b,i)=>{const done=i<idx,cur=i===idx,han=addD(-c.tuoi+i);const tre=cur&&c.tuoi>4;
  return `<div class="st ${done?'done':cur?'cur':''}" data-tip="${b.k} · ${b.l}|${done?'Xong '+fmtN(han):cur?'Đang xử lý · '+b.ai:'Chưa tới'}"><div class="dot">${done?'✓':i+1}${tre?'<span class="ex">!</span>':''}</div><div class="k">${b.k}</div><div class="nm">${b.k} · ${b.l}</div><div class="dl tnum">${done?fmtN(han):cur?'Hạn '+fmtN(addD(1)):''}</div>${done||cur?`<span class="tg ${tre?'late':cur?'wait':'ok'}">${tre?'Quá hạn '+(c.tuoi-4)+' ngày':cur?'Đang xử lý':'Đúng hạn'}</span>`:''}</div>`}).join('')}
const caOf=()=>CA[S.id-1]||CA[0];
SCR.ca={title:'',back:1,tabs(){const c=caOf();return [{k:'tt',l:'Thông tin case'},{k:'gt',l:'GT tồn',c:c.gt==='CHUA'?'':2,red:c.gt!=='DA'},{k:'tc',l:'Tranh chấp',c:c.tc?1:'',red:c.tc},{k:'vp',l:'Vi phạm · KS'},{k:'lk',l:'Linh kiện',c:c.buoc>=3?2:''},{k:'lh',l:'Lịch hẹn',c:2},{k:'nk',l:'Nhật ký',c:5}]},
 body(){const c=caOf(),t=S.tab||'tt',idx=c.buoc-1,cur=BUOC[idx];
  const head=`<div class="card" style="padding:16px 18px 12px"><div class="fhead"><h3>Tiến trình 8 bước</h3>${c.dong?'<span class="badge b-ok">✓ Đã đóng ca</span>':`<span class="badge b-warn">Đang ở ${cur.k} · ${cur.l}</span>`}${badgeGt(c.gt)}${CB.ceo(c)&&!c.dong?'<span class="badge b-err">🚩 Cảnh báo cấp 2 (CEO)</span>':''}<div class="sp"></div><button class="lnk" id="vbtn">▾ Xem chi tiết</button></div>
    <div class="flow">${flowCa(c)}</div>${!c.dong?`<div class="fsum"><b>${cur.k} · ${cur.l}</b><span>${cur.ai} · hạn ${fmtN(addD(1))}</span>${c.tuoi>4?`<span class="tg late">Quá hạn ${c.tuoi-4} ngày</span>`:'<span class="tg ok">Đúng hạn</span>'}</div>`:''}
    <div class="vdetail" id="vdetail"><ul class="vlist">${BUOC.map((b,i)=>`<li><b>${b.k}</b><span>${b.l}</span><span class="tnum">${i<idx?'Xong '+fmt(addD(-c.tuoi+i)):i===idx?'Đang xử lý':'—'}</span><span>${i<=idx?b.ai:''}</span><span></span></li>`).join('')}</ul></div></div>
   <div class="sec">Tổng hợp</div><div class="g3">
    <div class="box"><h4>1. Khách hàng & sản phẩm</h4><dl><dt>Khách hàng</dt><dd>${c.kh}</dd><dt>Điện thoại</dt><dd class="tnum">${c.sdt}</dd><dt>Nhóm KH</dt><dd>${badgeNkh(c.nkh)}</dd><dt>Hãng · model</dt><dd>${c.hang} · ${c.model}</dd><dt class="k">Serial</dt><dd class="k mono">${c.serial}</dd></dl></div>
    <div class="box"><h4>2. Tồn & SLA</h4><dl><dt>Tiếp nhận</dt><dd>${fmt(c.ngay)}</dd><dt>Loại yêu cầu</dt><dd>${c.lyc}</dd><dt>SLA</dt><dd>${slaB(c.sla)}</dd><dt>Lý do tồn</dt><dd>${c.lydo||'—'}</dd><dt class="k rs">Tuổi tồn</dt><dd class="k big rs ${c.tuoi>=5?'red':''}">${c.tuoi} ngày</dd></dl></div>
    <div class="box"><h4>3. Phụ trách</h4><dl><dt>Khu vực</dt><dd>${c.kv}</dd><dt>Trạm</dt><dd>${c.tram}</dd><dt>KTV</dt><dd>${c.ktv} <button class="lnk" style="padding:2px 6px" data-tool="sdtktv">☎</button></dd><dt>Giám sát</dt><dd>${ME}</dd><dt class="k">ID CRM</dt><dd class="k mono">${c.ma}</dd></dl></div></div>`;
  let tb='';
  if(t==='tt')tb=`<div class="sec">Thông tin case</div><div class="box"><dl>${[['Mô tả lỗi','Máy không lên nguồn, đèn báo nháy đỏ'],['Địa chỉ','Số '+rint(2,200)+' ngõ '+rint(2,90)+', '+c.kv],['Ngày mua',fmt(addD(-rint(30,500)))],['Đối tác','KAROFI'],['Ghi chú CSKH','KH muốn KTV gọi trước 30 phút']].map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>`;
  if(t==='gt')tb=T('ca-gt',[{k:'ngay',l:'Ngày',t:'date',m:'meta'},{k:'ly',l:'Lý do',t:'set',m:'title'},{k:'nd',l:'Nội dung',t:'text',m:'sub'},{k:'ai',l:'Người giải trình',t:'set',m:'meta'},{k:'kh',l:'Kế hoạch',t:'date',m:'meta'}],[{id:1,ngay:addD(-1),ly:c.lydo||'Chờ linh kiện',nd:'Đã đặt bo mạch, kho hẹn giao thứ 6',ai:ME,kh:addD(2)},{id:2,ngay:addD(-3),ly:'KH hẹn lại lịch',nd:'KH đi công tác, hẹn lại đầu tuần',ai:'Lê Đức Bình (KTV)',kh:addD(-1)}],{title:'Lịch sử giải trình tồn',noq:1,tools:'<button class="btn sm" data-tool="suaso">✎ Sửa số GT</button>'});
  if(t==='tc')tb=c.tc?T('ca-tc',[{k:'ma',l:'Mã',t:'text',m:'title'},{k:'pl',l:'Phân loại',t:'set',m:'sub'},{k:'md',l:'Mức độ',t:'set',r:r=>`<span class="badge ${r.md==='Bình thường'?'':'b-err'}">${r.md}</span>`,m:'badge'},{k:'tt',l:'Trạng thái',t:'set',m:'badge'},{k:'nguoi',l:'Người xử lý',t:'set',m:'meta'}],TC.filter(x=>x.caId===c.id),{title:'Tranh chấp / khiếu nại của ca',noq:1}):'<div class="sec">Tranh chấp</div><div class="card"><div class="empty">Ca chưa có tranh chấp / khiếu nại. Tạo mới ở thanh dưới (⋯).</div></div>';
  if(t==='vp')tb=`<div class="sec">Vi phạm · Khảo sát</div><div class="g2"><div class="box"><h4>Khảo sát CSKH</h4><dl><dt>Kết quả</dt><dd><span class="badge b-ok">Hài lòng</span></dd><dt>Người gọi</dt><dd>Lê Thu</dd><dt>Ngày gọi</dt><dd>${fmt(addD(-1))}</dd></dl></div><div class="box"><h4>Vi phạm</h4><dl><dt>Lỗi</dt><dd>—</dd><dt>QC chốt</dt><dd>—</dd></dl></div></div>`;
  if(t==='lk')tb=T('ca-lk',[{k:'ma',l:'Mã LK',t:'text',r:r=>`<b>${r.ma}</b>`,m:'title'},{k:'ten',l:'Tên linh kiện',t:'text',m:'sub'},{k:'kho',l:'Kho',t:'set',m:'meta'},{k:'sl',l:'SL',t:'num',al:'r',m:'amt'},{k:'tt',l:'Trạng thái',t:'set',r:r=>`<span class="badge ${r.tt==='Đã giao KTV'?'b-ok':'b-warn'}">${r.tt}</span>`,m:'badge'},{k:'don',l:'Đơn đặt',t:'text',m:'meta'}],[{id:1,ma:'LK-BCS-221',ten:'Bo mạch công suất',kho:'Kho HN',sl:1,tt:'Chờ hàng',don:'DLK-2612-031'},{id:2,ma:'LK-LOC-105',ten:'Lõi lọc số 1',kho:'Kho HN',sl:2,tt:'Đã giao KTV',don:'DLK-2612-029'}],{title:'Linh kiện của ca',noq:1});
  if(t==='lh')tb=`<div class="sec">Lịch hẹn</div><div class="card">${mini(['Lần','Ngày hẹn','Người hẹn','Kết quả'],[['1',fmt(addD(-c.tuoi)),'KTV '+c.ktv,'KH hẹn lại'],['2',fmt(addD(1)),'CSKH Lê Thu','Đã xác nhận']])}</div>`;
  if(t==='nk')tb=`<div class="sec">Nhật ký xử lý</div><div class="card" style="padding:6px 18px 10px">${NK(c)}<div class="cmt" style="padding:12px 0 4px;border:0"><input class="inp" placeholder="Viết ghi chú…"><button class="btn pri sm">Gửi</button></div></div>`;
  const jr=t!=='nk'&&S.jr?`<aside class="jr"><div class="hd">Nhật ký xử lý<span style="flex:1"></span><button class="icb" data-jr="0" title="Ẩn nhật ký">×</button></div><div class="bd">${NK(c)}</div><div class="cmt"><input class="inp" placeholder="Ghi chú…"><button class="btn pri sm">Gửi</button></div></aside>`:'';
  return `<div class="wrapd ${jr?'jr-on':''}"><div style="min-width:0">${head}${tb}</div>${jr}</div>`},
 dock(){const c=caOf(),cur=BUOC[c.buoc-1];
  const more=[['Giải trình thay','',()=>openGT([c])],['🛒 Đặt mua linh kiện','',()=>toast('Mở tạo đơn đặt linh kiện cho ca '+c.ma+' (demo)')],['⚖ Tạo yêu cầu tranh chấp / KN','',()=>toast('Mở tạo tranh chấp (demo)')],['🔁 Đánh giá lặp','',()=>toast('Mở đánh giá ca lặp (demo)')],['+ Tạo vi phạm thủ công','',()=>toast('(demo)')],['🔗 Mở CRM','',()=>toast('Mở CRM ca '+c.ma+' (demo)')],['Khôi phục theo CRM','',()=>toast('(demo)')],['Hủy ca','warn-o',()=>toast('Hủy ca cần xác nhận (demo)')]];
  if(c.dong)return {step:'✓ Đã đóng ca',role:'Hoàn tất',msg:'Ca đã đóng — xem lại tiến trình, giải trình, khảo sát',main:['Mở CRM ›',()=>toast('(demo)')],more};
  if(c.gt!=='DA')return {step:`Bước ${cur.k} · ${cur.l}`,role:'Giám sát — bạn',msg:`Tồn ${c.tuoi} ngày · ${GTT[c.gt][0].toLowerCase()} — chốt số lúc 17:30`,main:['Giải trình ›',()=>openGT([c])],more};
  return {step:`Bước ${cur.k} · ${cur.l}`,role:cur.ai,msg:'Đã giải trình hôm nay — theo dõi bước hiện tại',main:['Thêm giải trình ›',()=>openGT([c])],more}}};

/* ---------- TRANH CHẤP ---------- */
SCR.tc={title:'Tranh chấp, KN',sub:'Quản lý tiến trình',body(){
  const cols=[{k:'ma',l:'Mã',t:'text',r:r=>`<b>${r.ma}</b>`,m:'title'},{k:'ca',l:'ID ca',t:'text',r:r=>`<span class="lk mono">${r.ca}</span>`,m:'sub'},{k:'kh',l:'Khách hàng',t:'text',m:'sub'},{k:'kv',l:'Khu vực',t:'set',m:'meta'},
    {k:'pl',l:'Phân loại',t:'set'},{k:'md',l:'Mức độ',t:'set',r:r=>`<span class="badge ${r.md==='Bình thường'?'':r.md==='Cao'?'b-warn':'b-err'}">${r.md}</span>`,m:'badge'},
    {k:'tt',l:'Trạng thái',t:'set',r:r=>`<span class="badge ${r.tt==='Đã kết thúc'?'b-ok':r.tt==='Chờ xử lý'?'b-warn':'b-info'}">${r.tt}</span>`,m:'badge'},{k:'nguoi',l:'Người đang xử lý',t:'set',m:'meta'},{k:'han',l:'Hạn',t:'date',m:'meta'},{k:'capNhat',l:'Cập nhật cuối',t:'date'}];
  return `<div class="g4">${kpi('Đang mở',TC.filter(t=>t.tt!=='Đã kết thúc').length,'')}${kpi('Quá hạn',TC.filter(t=>t.tt!=='Đã kết thúc'&&t.han<iso(TODAY)).length,'','red')}${kpi('Quá hạn cập nhật ≥ 3 ngày',TC.filter(t=>t.capNhat<addD(-3)).length,'','cam')}${kpi('Được nhắc tên bạn',TC.filter(t=>t.nguoi===ME).length,'')}</div>
   ${T('tc',cols,TC,{title:'Hồ sơ tranh chấp / KN',tren:1,sel:1,bulk:1,click:r=>go('ca',r.caId,'tc')})}`},
 dock(){return {step:'Tranh chấp · KN',role:'TBP CSKH',msg:`${TC.filter(t=>t.tt==='Chờ xử lý').length} hồ sơ chờ tiếp nhận`,main:['Tiếp nhận xử lý ›',()=>toast('Mở tiếp nhận xử lý (demo)')],more:[['+ Thêm log','',()=>toast('(demo)')],['Sửa phân loại / mức độ','',()=>toast('(demo)')],['⇪ Import tranh chấp','',()=>toast('(demo)')],['✉ Đọc mail đổi trả','',()=>toast('(demo)')]]}}};

/* ---------- KHẢO SÁT ---------- */
SCR.ks={title:'Quản lý khảo sát',body(){const f=S.scr.split(':')[1];const M={can:k=>['Cần gọi','Chưa gọi lần nào'].includes(k.tt),lai:k=>k.tt==='Chờ gọi lại',qh:k=>k.tt==='Quá hạn khảo sát'};
  const rs=f?KS.filter(M[f]):KS;
  const cols=[{k:'ca',l:'ID ca',t:'text',r:r=>`<span class="lk mono">${r.ca}</span>`,m:'title'},{k:'kh',l:'Khách hàng',t:'text',m:'sub'},{k:'sdt',l:'Điện thoại',t:'text',r:r=>`<span class="tnum">${r.sdt}</span>`},{k:'kv',l:'Khu vực',t:'set',m:'meta'},{k:'ktv',l:'KTV',t:'set'},{k:'nguon',l:'Nguồn CRM',t:'set'},
    {k:'tt',l:'Trạng thái',t:'set',r:r=>`<span class="badge ${r.tt==='Quá hạn khảo sát'?'b-err':r.tt==='Đã xử lý xong'?'b-ok':'b-warn'}">${r.tt}</span>`,m:'badge'},{k:'lan',l:'Lần gọi',t:'num',al:'r',m:'amt'},{k:'cskh',l:'CSKH',t:'set',m:'meta'},{k:'han',l:'Hạn khảo sát',t:'date',m:'meta'}];
  return T('ks',cols,rs,{title:labelOf(S.scr)||'Ca khảo sát',tren:1,sel:1,bulk:1,click:r=>go('ca',r.caId,'vp')})},
 dock(){return {step:'Khảo sát CSKH',role:'CSKH',msg:'Gọi lần lượt theo hàng đợi — ghi kết quả ngay sau mỗi cuộc',main:['🎧 Vào chế độ gọi ›',()=>tool('goiks')],more:[['⇄ Gán CSKH hàng loạt','',()=>toast('(demo)')],['⇪ Nhập Excel khảo sát','',()=>toast('(demo)')],['☎ Báo cáo cuộc gọi','',()=>toast('(demo)')],['↻ Làm mới hàng đợi','',()=>toast('(demo)')]]}}};

/* ---------- màn chưa chuyển trong demo: dẫn về bảng kiểm ---------- */
const MA_KIEM={'bc-dt':'REV-01…02','bc-lk':'LK-01…05','bc-vp':'VP-01…04','bc-kpi':'KPI-01','tc-ai':'TC-01, TC-03','tc-dt':'TC-05','tc-td':'TC-01','tc-dm':'TC-01','tc-bq':'TC-01','ks-bc':'KS-08','ks-ls':'KS-01','ks-lt':'KS-06','ks-vp':'KS-05',
  'lk-thieu':'TLK-01…06','lk-dat':'DM-01…07','lk-tra':'DM-01…07','lk-dm':'DML-01…03','gas':'GAS-01…03','lap':'LAP-01…04','nskx':'NS-01…06','dst':'DST-01…02','sdt':'SDT-01…04','imp':'IMP-01…03','set':'SET-01…06','usr':'USR-01…04','cn':'CN-01…02'};
function scrDefDvbh(){const k=S.scr.split(':')[0];if(SCR[k])return SCR[k];
  return {title:labelOf(S.scr)||'Màn hình',body(){return `<div class="card" style="max-width:720px"><h3>${labelOf(S.scr)}</h3><div class="note blue">Màn này giữ nguyên chức năng của bản hiện tại và được chuyển sang khung mới ở đợt sau. Mã chức năng phải còn đủ: <b>${MA_KIEM[S.scr]||'—'}</b> (xem <span class="mono">docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md</span>).</div>
    <div class="muted" style="margin-top:10px;font-size:13px">Trong demo này chỉ dựng đủ: Tổng quát · Quản lý tồn (danh sách, báo cáo, ca đã đóng, các nhóm cảnh báo) · Chi tiết ca · Tranh chấp · Khảo sát.</div></div>`}}}

/* Công cụ bảng chính (o.tren) lên thanh trên — máy tính ≥ 980px; chip đang lọc ở lại ngay trên bảng (luật 03–04/12/2026) */
function lenTren(){if(isMob())return;const id=Object.keys(TD).find(k=>TD[k].o.tren);if(!id)return;
  const mf=document.getElementById('mf-'+id),tb=mf&&mf.previousElementSibling;if(!tb||!tb.classList.contains('tbar'))return;
  const ch=document.getElementById('chips-'+id),row=document.createElement('div');row.className='chiprow';mf.before(row);if(ch)row.appendChild(ch);
  tb.classList.add('tren');
  /* màn ≥ 1400px: chen ngay sau tiêu đề; màn < 1400px hoặc màn có tab chữ: dải mỏng thứ 2 dưới thanh trên (không cho header xuống dòng) */
  if(innerWidth>=1400&&!document.querySelector('#top .tabs')){document.querySelector('#top .ttl').after(tb);return}
  const h2=document.createElement('div');h2.className='tb2';h2.appendChild(tb);document.getElementById('top').after(h2)}

/* bulk (đang tick nhiều dòng) */
function BULK(bt){const n=TS[bt].sel.size,ds=TD[bt].rows.filter(r=>TS[bt].sel.has((TD[bt].o.key||(r=>r.id))(r)));
  const base=[['Bỏ chọn','warn-o',()=>{TS[bt].sel.clear();drawT(bt)}],['↓ Xuất Excel các mục đã chọn','',()=>toast('Đã xuất (demo)')]];
  if(bt==='tc')return {step:`Đã chọn ${n}`,stepCls:'blue',role:'Hồ sơ tranh chấp',msg:'Thao tác áp cho mọi hồ sơ đã chọn',main:['Tiếp nhận '+n+' hồ sơ ›',()=>toast('(demo)')],more:base};
  if(bt==='ks')return {step:`Đã chọn ${n}`,stepCls:'blue',role:'Ca khảo sát',msg:'Gán người gọi cho các ca đã chọn',main:['Gán CSKH ›',()=>toast(`Gán CSKH cho ${n} ca (demo)`)],more:base};
  return {step:`Đã chọn ${n}`,stepCls:'blue',role:'Ca tồn',msg:'Giải trình 1 nội dung cho mọi ca đã chọn',main:['Giải trình '+n+' ca ›',()=>openGT(ds)],more:[['⊘ Loại trừ khỏi lũy kế','',()=>tool('loaitru')],...base]}}

/* công cụ riêng DVBH */
const TOOL_DVBH={
  thongbao:()=>sheet('Thông báo',`<div style="display:flex;justify-content:flex-end;gap:6px;margin-bottom:8px"><button class="btn sm">🔔 Bật thông báo trên máy này</button><button class="btn sm">Đánh dấu đã đọc hết</button></div>
   ${[['Bạn được nhắc tên trong tranh chấp TC-2612-013','10 phút trước',1],[`${nCB('gt3')} ca khu vực Hà Nội 1 chưa giải trình quá 3 ngày`,'1 giờ trước',1],['Đơn đặt LK DLK-2612-031 đã có hàng về kho','3 giờ trước',0],['Thông tin từ Giám đốc: lịch họp giao ban DVBH','hôm qua',0]].map(([t,w,m])=>`<div class="card" style="padding:10px 14px;margin-bottom:8px;${m?'background:#eef5fd':''}" ${t.startsWith('Thông tin')?'data-tool="cuaso"':''}><b style="font-weight:${m?650:500}">${t}</b><div class="muted" style="font-size:12px">${w}</div></div>`).join('')}`),
  cuaso:()=>sheet('Thông tin từ Giám đốc',`<div class="card" style="padding:16px"><b style="font-size:16px">Lịch họp giao ban DVBH</b><div style="margin-top:8px;font-size:14px;line-height:1.6">Thứ 2 hằng tuần 8:30. Giám sát chuẩn bị số tồn và giải trình theo khu vực.</div></div><div class="muted" style="font-size:12.5px;margin-top:8px">Cửa sổ này hiện mỗi lần mở app tới khi Giám đốc gỡ (eOffice).</div>`,'Đã đọc'),
  huongdan:()=>sheet('Hướng dẫn sử dụng theo vai trò',['Giám sát — tồn, giải trình, ca lặp','CSKH — khảo sát, tranh chấp','QC — chốt vi phạm, ca lặp','TBP DVBH / CSKH — báo cáo, cảnh báo','Admin — import, cài đặt, phân quyền'].map(x=>`<div class="card" style="padding:12px 14px;margin-bottom:8px;display:flex;align-items:center"><span style="flex:1">📘 ${x}</span><button class="lnk">Mở ›</button></div>`).join('')),
  giaithich:()=>sheet('Giải thích số liệu',`<div class="box"><dl>${[['Tuổi tồn','Số ngày từ lúc CSKH tiếp nhận tới hôm nay (giờ Việt Nam)'],['Cần giải trình','Ca tồn chưa có giải trình hôm nay, cần tái giải trình hoặc lỡ kế hoạch'],['Đã GT hôm nay','Chốt số lúc 17:30 — trước giờ đó là số tạm tính'],['Cảnh báo cấp 2 (CEO)','Tồn > 20 ngày, VIP/SVIP ≥ 4 ngày, tranh chấp ≥ 5 ngày…'],['SLA','Tính theo giờ hành chính; SLA cũ có loại trừ yếu tố khách quan']].map(([a,b])=>`<dt><b style="color:var(--ink)">${a}</b></dt><dd style="text-align:left;font-weight:400;color:var(--ink6)">${b}</dd>`).join('')}</dl></div>`),
  taikhoan:()=>sheet('Tài khoản',`<div style="display:flex;gap:12px;align-items:center"><span class="av" style="width:46px;height:46px;font-size:16px">${MEI}</span><div><b style="font-size:16px">${ME}</b><div class="muted">${VAI}</div><div class="muted" style="font-size:12.5px">Tài khoản Google công ty</div></div></div>
   <div class="sec">Giao diện</div><span class="seg"><button class="on">Giao diện mới</button><button onclick="toast('Chuyển về giao diện cũ — lưu theo máy này (demo)')">Giao diện cũ</button></span><div class="muted" style="font-size:12.5px;margin-top:6px">Bản cũ giữ tới khi mọi màn chuyển xong. Gam màu / phông cá nhân chỉ áp dụng cho bản cũ.</div>
   <div class="sec">Ngôn ngữ</div><span class="seg"><button class="on">Tiếng Việt</button><button>English</button></span>
   <div class="sec">Phạm vi</div><span class="seg"><button class="on">Khu vực của tôi</button><button>Toàn hệ thống</button></span>
   <div class="muted" style="margin-top:14px;font-size:12.5px">Demo khung giao diện — dữ liệu giả</div>`,'Đăng xuất',()=>toast('Đã đăng xuất (demo)'),{okCls:'warn'}),
  boloc:()=>sheet('Bộ lọc',`<div class="muted" style="font-size:12.5px;margin-bottom:10px">Chọn nhiều giá trị (HOẶC trong 1 ô, VÀ giữa các ô). Lọc theo từng cột nằm trên tiêu đề bảng.</div>
   ${fld('Khu vực',`<div style="display:flex;gap:6px;flex-wrap:wrap">${KV.map(k=>`<label class="badge" style="padding:6px 12px"><input type="checkbox" style="accent-color:var(--brand-h)"> ${k}</label>`).join('')}</div>`)}
   <div style="height:10px"></div>${fld('Hãng',`<div style="display:flex;gap:6px;flex-wrap:wrap">${HANG.map(h=>`<label class="badge" style="padding:6px 12px"><input type="checkbox" style="accent-color:var(--brand-h)"> ${h[0]}</label>`).join('')}</div>`)}
   <div style="height:10px"></div>${fld('Nhóm KH',`<div style="display:flex;gap:6px;flex-wrap:wrap">${['Thường','VIP','SVIP','B2B'].map(k=>`<label class="badge" style="padding:6px 12px"><input type="checkbox" style="accent-color:var(--brand-h)"> ${k}</label>`).join('')}</div>`)}
   <div style="height:10px"></div>${g2(fld('Quốc gia',selc(['Việt Nam','Lào','Campuchia'])),fld('Địa giới',selc(['Tỉnh mới (sau sáp nhập)','Tỉnh cũ'])),fld('Từ ngày tiếp nhận',inpt('','','date')),fld('Đến ngày',inpt('','','date')))}
   <label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-size:13.5px"><input type="checkbox" style="accent-color:var(--brand-h)"> SLA cũ (có loại trừ yếu tố khách quan)</label>`,'Áp dụng',null,{left:'<button class="btn warn-o">Xoá hết lọc</button>'}),
  loaitru:()=>sheet('Loại trừ khu vực / ngày khỏi lũy kế',`${g2(fld('Khu vực',selc(KV),1),fld('Ngày',inpt(iso(TODAY),'','date'),1))}<div style="height:10px"></div>${fld('Lý do',tarea('Vd: mất điện diện rộng, bão…',2),1)}`,'Loại trừ'),
  suaso:()=>sheet('Sửa số đã giải trình',`<div class="note">Chỉ TBP DVBH / Admin. Mọi lần sửa ghi nhật ký.</div><div style="height:10px"></div>${g2(fld('Khu vực',selc(KV)),fld('Ngày',inpt(iso(TODAY),'','date')),fld('Số đã GT',inpt('42','','number')),fld('Tổng cần GT',inpt('57','','number')))}`,'Lưu'),
  sdtktv:()=>sheet('Số điện thoại kỹ thuật viên',`<div class="box"><dl><dt>KTV</dt><dd>${caOf().ktv}</dd><dt>Điện thoại</dt><dd class="tnum">0912 *** 456 <button class="lnk" style="padding:2px 6px" onclick="toast('Đã sao chép (demo)')">⧉</button></dd></dl></div>`),
  goiks:()=>{const k=KS.find(x=>x.tt!=='Đã xử lý xong')||KS[0];sheet('Chế độ gọi khảo sát · ca '+k.ca,`<div class="g3" style="grid-template-columns:repeat(3,1fr);gap:10px">${kpi('Hàng đợi',KS.filter(x=>x.tt!=='Đã xử lý xong').length)}${kpi('Đã gọi hôm nay',12,'','ok')}${kpi('Chờ gọi lại',KS.filter(x=>x.tt==='Chờ gọi lại').length,'','cam')}</div>
    <div class="box" style="margin-top:12px"><dl><dt>Khách hàng</dt><dd>${k.kh}</dd><dt>Điện thoại</dt><dd class="tnum">${k.sdt}</dd><dt>KTV</dt><dd>${k.ktv}</dd></dl></div>
    <div class="sec">Kết quả cuộc gọi</div><span class="seg"><button class="on">✅ Liên hệ thành công</button><button>📵 Không nghe máy</button><button>🚫 Số sai</button><button>➖ Không cần KS</button></span>
    <div class="sec">Lỗi</div><span class="seg"><button class="on">Không lỗi</button><button>Lỗi</button></span><div style="height:10px"></div>${fld('Ghi chú',tarea('Ý kiến khách hàng…',2))}`,'Lưu & ca tiếp ›',null,{left:'<button class="btn">◀ Ca trước</button><button class="btn">Bỏ qua ⏭</button>'})},
};
