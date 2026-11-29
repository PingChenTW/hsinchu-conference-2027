// Public fields for the 2027 Hsinchu conference registration lookup.
const GROUP_NAMES = Array.from("一二三四五六七八", n => "第"+n+"大組");
const REQUIRED = ["資料狀態","所屬大組","所屬小區","報名姓名","週六報名總人數","主日報名總人數","週六搭車需車位數","週六葷便當","週六素便當","主日搭車需車位數","主日葷便當","主日素便當","週六車資","週六餐費","主日車資","主日餐費","💰 應繳總金額"];
function maskName(value) {
  const name=Array.from(String(value||"").normalize("NFC").replace(/[^\p{L}]/gu,""));
  if (!name.length) return "待核對";
  if (name.length===1) return "O";
  if (name.length===2) return name[0]+"O";
  return name[0]+"O".repeat(Math.min(2,name.length-2))+name[name.length-1];
}
function publicDistrict(value) {
  const s=String(value||"").normalize("NFKC").replace(/\s/g,"");
  return /^(?:\d{1,3}區?|青[一二三四五六七八]區?|[一二三四五六七八]大組)$/.test(s)?s:"待核對";
}
function project(values,requestedGroup) {
  if (!values.length) throw Error("缺少欄名");
  const positions=Object.fromEntries(REQUIRED.map(h=>[h,values[0].indexOf(h)]));
  if (Object.values(positions).includes(-1)) throw Error("費用工作表欄位有變更");
  const available = new Set();
  const rows = [];
  for (const row of values.slice(1)) {
    const get=(h)=>row[positions[h]];
    if (get("資料狀態")!=="有效") continue;
    const numeric=(h)=>{
      const raw=get(h);
      if (raw==null || String(raw).trim()==="") throw Error("缺少人數或金額");
      const n=Number(raw);
      if (!Number.isSafeInteger(n)||n<0) throw Error("人數或金額格式需核對");
      return n;
    };
    const groupIndex=GROUP_NAMES.indexOf(get("所屬大組"));
    if(groupIndex<0)throw Error("有未識別的大組");
    const id="g"+(groupIndex+1);
    available.add(id);
    if(id!==requestedGroup)continue;
    function fees(day){
      const people=numeric(day+"報名總人數"), seats=numeric(day+"搭車需車位數");
      const meals=numeric(day+"葷便當")+numeric(day+"素便當");
      if(seats*400!==numeric(day+"車資") || meals*150!==numeric(day+"餐費") || (!people && (seats||meals))) throw Error("每日費用需核對");
      return people ? [seats,meals] : null;
    }
    const sat=fees("週六"),sun=fees("主日"),total=numeric("💰 應繳總金額");
    const sum=p=>p?p[0]*400+p[1]*150:0;
    if ((!sat&&!sun) || sum(sat)+sum(sun)!==total)throw Error("日期或應繳金額需核對");
    rows.push({district:publicDistrict(get("所屬小區")),name:maskName(get("報名姓名")),sat,sun,total});
  }
  if (requestedGroup) {
    rows.sort((a,b)=>a.district.localeCompare(b.district,"zh-Hant",{numeric:true})||a.name.localeCompare(b.name,"zh-Hant"));
    return {rows};
  }
  return {groups: GROUP_NAMES.map((label,i)=>({id:"g"+(i+1),label})).filter(g=>available.has(g.id))};
}

// Read the three figures already calculated by the official overview.
function overviewHeadcounts(values, group) {
  const compact = value => String(value == null ? "" : value).replace(/\s/g, "");
  const groupLabel = group ? GROUP_NAMES[Number(group.slice(1)) - 1] : "";
  if (group && !groupLabel) return null;

  for (let i = 0; i < values.length; i++) {
    const headers = values[i].map(compact);
    let row, unique, sat, sun;
    if (!group) {
      unique = headers.indexOf("兩天不重複報名總人數");
      sat = headers.findIndex(label => /^第一天.*總人數$/.test(label));
      sun = headers.findIndex(label => /^第二天.*總人數$/.test(label));
      if ([unique, sat, sun].includes(-1)) continue;
      row = values[i + 1];
    } else {
      const groupColumn = headers.indexOf("所屬大組");
      unique = headers.indexOf("兩天不重複總人數");
      sat = headers.indexOf("週六總人數");
      sun = headers.indexOf("主日總人數");
      if ([groupColumn, unique, sat, sun].includes(-1)) continue;
      // Only consider the contiguous rows in this headcount table.
      for (let j = i + 1; j < values.length; j++) {
        const label = compact(values[j][groupColumn]);
        if (!GROUP_NAMES.includes(label)) break;
        if (label === groupLabel) {
          row = values[j];
          break;
        }
      }
    }
    if (!row) return null;
    const counts = [unique, sat, sun].map(column => {
      const value = row[column];
      if (typeof value === "number") return value;
      if (typeof value !== "string" || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\s*人)?$/.test(value.trim())) return NaN;
      return Number(value.trim().replace(/[,\s人]/g, ""));
    });
    if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) return null;
    return {unique:counts[0], sat:counts[1], sun:counts[2]};
  }
  return null;
}

function readOverviewHeadcounts(book, group) {
  const overview = book.getSheetByName("📊 統計總覽") || book.getSheetByName("統計總覽");
  if (!overview) return null;
  return overviewHeadcounts(overview.getDataRange().getValues(), group);
}

/** Run once in the Apps Script project bound to the original Google spreadsheet. */
function connectRegistrationSheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw Error("請從正式 Google 試算表的「擴充功能 → Apps Script」開啟。");
  const sheet = book.getSheetByName("💰 費用與統計明細");
  if (!sheet) throw Error("正式試算表缺少「💰 費用與統計明細」。請先確認工作表名稱與用途。");
  const headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if(REQUIRED.some(h=>!headers.includes(h))) throw Error("正式試算表欄位與費用明細不相符。");
  PropertiesService.getScriptProperties().setProperty("ROSTER_SHEET_ID",book.getId());
}
function doGet(event) {
  const reply = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
  try {
    const group = (event && event.parameter || {}).group || "";
    if (group && !/^g[1-8]$/.test(group)) return reply({error:"查無此大組"});
    const sourceId = PropertiesService.getScriptProperties().getProperty("ROSTER_SHEET_ID");
    if (!sourceId) return reply({error:"查詢服務尚未設定"});
    const book = SpreadsheetApp.openById(sourceId);
    const sheet = book.getSheetByName("💰 費用與統計明細");
    const result = project(sheet.getDataRange().getValues(), group);
    result.headcounts = readOverviewHeadcounts(book, group);
    return reply(result);
  } catch (_) {return reply({error:"名單暫時無法讀取"});}
}
