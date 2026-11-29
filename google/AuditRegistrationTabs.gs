// 在「特會查詢專用」Apps Script 編輯器手動執行。只讀取試算表，結果只寫入執行記錄。
function auditRegistrationTabs() {
  const id = PropertiesService.getScriptProperties().getProperty("ROSTER_SHEET_ID");
  if (!id) throw Error("查詢專案尚未設定 ROSTER_SHEET_ID。");
  const book = SpreadsheetApp.openById(id);
  const zone = book.getSpreadsheetTimeZone();
  const problems = new Map();
  const messages = [];
  const text = v => String(v == null ? "" : v).trim();
  const compact = v => text(v).replace(/\s+/g, "");
  const asTime = value => value instanceof Date
    ? Utilities.formatDate(value, zone, "MM/dd HH:mm") : text(value);
  const sum = (rows, col) => rows.reduce((s, r) => s + Number(r[col]), 0);
  const amount = value => {
    const s = text(value);
    return /^(?:NT\$\s*)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\s*元)?$/.test(s)
      ? Number(s.replace(/[^\d]/g, "")) : NaN;
  };
  function issue(kind, location) {
    if (!problems.has(kind)) problems.set(kind, {count:0, examples:[]});
    const item = problems.get(kind);
    item.count++;
    if (item.examples.length < 5) item.examples.push(location);
  }
  function requireTab(label) {
    const matches = book.getSheets().filter(s => s.getName().endsWith(label));
    if (matches.length !== 1) throw Error("找不到唯一的「" + label + "」，請確認正式分頁名稱。");
    return matches[0];
  }
  function header(rows, columns, tab) {
    const n = rows.findIndex(row => Object.keys(columns).every(k => text(row[k]) === columns[k]));
    if (n < 0) throw Error("「" + tab + "」欄位已變更，該版無法完整核對。");
    return n;
  }
  function key(values) { return JSON.stringify(values.map(text)); }
  function equalRows(label, wanted, found) {
    // Include multiplicity: different split rows may have exactly the same public data.
    const diff = new Map();
    for (const [sign, rows] of [[1,wanted],[-1,found]]) {
      for (const row of rows) {
        const k = key(row);
        diff.set(k, (diff.get(k) || 0) + sign);
      }
    }
    let missing = 0, extra = 0;
    for (const value of diff.values()) {
      missing += Math.max(value, 0);
      extra += Math.max(-value, 0);
    }
    if (missing || extra) issue(label, "缺 " + missing + " 列，多 " + extra + " 列");
  }
  const pick = (r, cols) => cols.map(i => r[i]);
  const names = ["統計總覽","費用與統計明細","各大組名單與費用","遊覽車各站名單","異常與待確認清單","應繳金額查詢表","表單回覆 1"];
  const tabs = names.map(requireTab);
  for (const sheet of book.getSheets()) {
    if (!tabs.some(t => t.getSheetId() === sheet.getSheetId())) issue("另有尚未核對的分頁", sheet.getName());
  }
  const [ov, detail, roster, buses, exceptions, bills, form] = tabs.map(t => t.getDataRange().getValues());
  function check(label, test, location) { if (!test) issue(label, location); }
  const detailCols = ["原始列號","拆分序號","資料狀態","填報時間","所屬大組","所屬小區","報名姓名","手機號碼","同行兒童姓名","登錄學齡童","登錄學齡前","不重複總人數","週六交通方式/站點","週六報名大人","週六學齡兒童","週六學齡前兒童","週六報名總人數","週六需入場券數","週六搭車大人","週六兒童佔車位","週六兒童抱坐","週六搭車需車位數","週六葷便當","週六素便當","主日交通方式/站點","主日報名大人","主日學齡兒童","主日學齡前兒童","主日報名總人數","主日需入場券數","主日搭車大人","主日兒童佔車位","主日兒童抱坐","主日搭車需車位數","主日葷便當","主日素便當","主日回程分流","週六車資","週六餐費","主日車資","主日餐費","💰 應繳總金額","費用計算明細","其他備註"];
  const dh = header(detail, detailCols, names[1]);
  const rawHeads = form[0].map(compact);
  const children = [1,2,3].map(n => rawHeads.indexOf("【兒童"+n+"】姓名"));
  if (children.includes(-1) || !/時間戳記/.test(rawHeads[0]) || !/姓名/.test(rawHeads[1]) || !/所屬大組/.test(rawHeads[2])) throw Error("原始回覆欄位已變更。");
  const all = [], valid = [], byForm = new Map(), nums = new Set();
  let lastDetail = 0;
  detail.slice(dh + 1).forEach((r, i) => {
    if (!r.some(v => text(v))) return;
    const line = dh+i+2, raw = Number(r[0]), ref = "明細第 "+line+" 列";
    lastDetail = line;
    all.push(r);
    if (!byForm.has(raw)) byForm.set(raw, []);
    byForm.get(raw).push(r);
    const splitKey = key([r[0],r[1]]);
    check("拆單識別重複或無效", !nums.has(splitKey) && Number.isInteger(raw) && raw >= 2 && Number.isInteger(Number(r[1])) && Number(r[1]) >= 1, ref);
    nums.add(splitKey);
    const fr = form[raw-1];
    check("原始回覆無對應或大組、時間不同", !!fr && !!fr[0] && text(fr[2])===text(r[4]) && (fr[0] instanceof Date && r[3] instanceof Date ? Math.abs(fr[0]-r[3])<=1000 : asTime(fr[0])===asTime(r[3])), ref);
    if (r[2] !== "有效") {
      check("未識別的明細狀態", text(r[2]).startsWith("排除"), ref);
      return;
    }
    valid.push(r);
    for (const start of [13,25]) {
      const fields = r.slice(start,start+11);
      check("人數或數量缺漏", fields.every(v => typeof v==="number" && Number.isSafeInteger(v) && v>=0), ref);
      check("單日人數／車位加總", r[start+3]===r[start]+r[start+1]+r[start+2] && r[start+8]===r[start+5]+r[start+6], ref);
      const iFee = start===13 ? 37 : 39;
      check("未出席當天仍有收費或數量", r[start+3]>0 || [r[start+8],r[start+9],r[start+10],r[iFee],r[iFee+1]].every(v=>v===0), ref);
      check("車資或餐費不符 400 元／150 元", r[iFee]===400*r[start+8] && r[iFee+1]===150*(r[start+9]+r[start+10]), ref);
    }
    check("四項費用與應繳合計不同", r[41]===r[37]+r[38]+r[39]+r[40], ref);
  });
  const formKeys = new Map();
  form.slice(1).forEach((r,i) => {
    if (!r[0]) return;
    const line=i+2;
    // Google TEXT and Excel export can round a subsecond timestamp into the next minute.
    const times=new Set([asTime(r[0])]);
    if (r[0] instanceof Date) times.add(asTime(new Date(Math.round(r[0].getTime()/1000)*1000)));
    for (const t of times) {
      const k=key([t,r[2],r[1]]);
      if (!formKeys.has(k)) formKeys.set(k, []);
      formKeys.get(k).push(line);
    }
    const matches = byForm.get(line) || [];
    check("表單回覆未進明細", matches.length>0, "回覆第 "+line+" 列");
    const childList=children.map(c=>compact(r[c])).join("");
    check("同行兒童在拆單前後不同，請核對歸屬", matches.map(m=>compact(m[8])).join("")===childList, "回覆第 "+line+" 列");
  });

  const gh=header(roster,{0:"所屬大組",1:"所屬小區",2:"報名姓名",4:"同行兒童姓名",18:"應繳總金額",19:"費用計算明細"},names[2]);
  const selection=gh>0 ? text(roster[gh-1][4]) : "";
  const groupRows=selection==="全部大組" ? valid : valid.filter(r=>r[4]===selection);
  if (selection!=="全部大組") issue("各大組名單有篩選，無法在此分頁核對全部大組","請在該表選全部大組後重跑");
  const fc=[4,5,6,8,16,28,12,21,24,33,36,37,38,39,40,41,42];
  const gc=[0,1,2,4,5,6,7,8,10,11,13,14,15,16,17,18,19];
  equalRows("各大組逐筆名單、同行者或費用", groupRows.map(r=>pick(r,fc)),roster.slice(gh+1).filter(r=>text(r[2])).map(r=>pick(r,gc)));

  const oh=header(ov,{0:"所屬大組",4:"週六總人數",9:"主日總人數",11:"兩天不重複總人數"},names[0]);
  const of=header(ov,{0:"所屬大組",4:"週六需車位",10:"主日需車位",13:"應繳總金額"},names[0]);
  const groups=Array.from("一二三四五六七八",n=>"第"+n+"大組");
  check("有效明細出現其他大組",valid.every(r=>groups.includes(r[4])),"費用與統計明細");
  function compareGroups(table,h,indices,label) {
    for(const name of [...groups,"合計"]) {
      const ds=name==="合計"? valid : valid.filter(r=>r[4]===name);
      const i=table.findIndex((r,j)=>j>h && j<=h+groups.length+1 && r[0]===name);
      if(i<0 || indices.some((c,j)=>table[i][j+1]!==sum(ds,c))) issue(label,name);
    }
  }
  compareGroups(ov,oh,[13,14,15,16,17,25,26,27,28,29,11],"總覽各大組出席／入場券");
  compareGroups(ov,of,[18,19,20,21,22,23,30,31,32,33,34,35,41],"總覽各大組搭車／便當／金額");
  const kpi=ov.findIndex(r=>r.some(v=>compact(v)==="兩天不重複報名總人數"));
  if(kpi<0 || !ov[kpi+1]) throw Error("統計總覽的全召會人數欄位已變更。");
  const formulas=tabs[0].getRange(kpi+2,1,1,ov[kpi].length).getFormulas()[0];
  for (const [label,col] of [[/^第一天.*總人數$/,16],[/^第二天.*總人數$/,28],[/^兩天不重複報名總人數$/,11]]) {
    const c=ov[kpi].findIndex(v=>label.test(compact(v)));
    check("全召會人數與有效明細不同", c>=0 && ov[kpi+1][c]===sum(valid,col), "總覽第 "+(kpi+2)+" 列／"+detailCols[col]);
    if (c<0) continue;
    const refs=[...String(formulas[c]).matchAll(/'[^']*費用與統計明細'!\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?(\d+)\b/g)];
    if (refs.some(m=>Number(m[1])<lastDetail)) issue("總覽人數公式的範圍早於最後一筆明細",String.fromCharCode(65+c)+(kpi+2)+"；明細到第 "+lastDetail+" 列");
  }

  const bh=header(buses,{0:"上車地點",3:"姓名",6:"需車位數",10:"上車地點",14:"姓名",17:"需車位數"},names[3]);
  const sh=header(buses,{0:"上車地點 / 站名",1:"週六需車位",5:"主日需車位"},names[3]);
  const stops=[];
  for (const r of buses.slice(sh+1,bh)) {
    if (!r[0] || r[0]==="合計") break;
    stops.push(text(r[0]));
  }
  if(!stops.length) throw Error("遊覽車站名清單缺漏。");
  for (const [day,ad,stop,seats,cols] of [["週六",18,12,21,[0,1,2,3,6]],["主日",30,24,33,[10,12,13,14,17]]]) {
    const wanted=valid.filter(r=>r[ad]>0).map(r=>{
      const stations=stops.filter(s=>text(r[stop]).includes(s));
      return [stations.length===1 ? stations[0] : "站名待核對",r[4],r[5],r[6],r[seats]];
    });
    equalRows(day+"搭車站點、名單或車位",wanted,buses.slice(bh+1).filter(r=>text(r[cols[3]])).map(r=>pick(r,cols)));
  }

  const eh=header(exceptions,{0:"原始列號",1:"排除類別",7:"原始列號",8:"拆分序號",15:"原始列號",22:"其他備註"},names[4]);
  const ex=exceptions.slice(eh+1);
  for (const [label,source,from,to] of [
    ["排除名單",all.filter(r=>text(r[2]).startsWith("排除")),[0,2,4,6],[0,1,3,4]],
    ["拆分名單及同行歸屬",all.filter(r=>byForm.get(Number(r[0])).length>1),[0,1,2,4,6,8,41],[7,8,9,10,11,12,13]],
    ["特殊備註／跨日換站",valid.filter(r=>(text(r[43]) && text(r[43])!=="無") || (r[18]===1 && r[30]===1 && r[12]!==r[24])),[0,4,5,6,12,24,43],[15,16,17,18,20,21,22]]
  ]) equalRows(label,source.map(r=>pick(r,from)),ex.filter(r=>text(r[to[0]])).map(r=>pick(r,to)));

  const ph=header(bills,{0:"填報時間",1:"所屬大組",3:"報名姓名",8:"💰 應繳總金額（元）"},names[5]);
  const seen=new Set();
  bills.slice(ph+1).forEach((r,i)=>{
    if (!text(r[3]) && !text(r[1])) return;
    const line="金額查詢表 I"+(ph+i+2);
    const ids=formKeys.get(key([asTime(r[0]),r[1],r[3]])) || [];
    if (ids.length!==1 || seen.has(ids[0])) {issue("應繳金額查詢表無唯一對應的原始回覆",line);return;}
    seen.add(ids[0]);
    const list=byForm.get(ids[0]) || [];
    if (!list.length) {issue("金額查詢表缺對應明細",line);return;}
    const active=list.filter(v=>v[2]==="有效");
    const expected=sum(active,41), shown=amount(r[8]);
    if (shown===expected) return;
    const reference = line+"／原始回覆第 "+ids[0]+" 列";
    const billAmount = Number.isFinite(shown) ? shown+" 元" : "非金額";
    if (active.length > 1) {
      const fees = active.map(row => row[41]);
      if (fees.every(fee => fee === shown)) {
        messages.push(reference+"：查詢表 "+billAmount+" 與每一筆有效拆單相符。"+
          active.length+" 筆各 "+billAmount+"，合計 "+expected+" 元。");
      } else {
        issue("拆單金額需逐筆核對", reference+"：查詢表 "+billAmount+
          "，各筆有效明細 "+fees.join("、")+" 元，合計 "+expected+" 元");
      }
      return;
    }
    issue(active.length ? "有效報名兩表金額不同" : "已排除回覆在查詢表仍列金額",
      reference+"：查詢表 "+billAmount+"，有效明細 "+expected+" 元");
  });
  for (const r of byForm.keys()) if (!seen.has(r)) issue("原始回覆未在金額查詢表唯一對應","回覆第 "+r+" 列");
  messages.unshift("讀取 "+tabs.length+" 個已知分頁，明細 "+all.length+" 列，有效 "+valid.length+" 列。");
  for (const [kind,item] of problems) messages.push(kind+"（"+item.count+"）："+item.examples.join("｜"));
  if (!problems.size) messages.push("本次核對項目未發現差異。");
  messages.forEach(m=>console.log(m));
}

