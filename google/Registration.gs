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
function readCount(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function project(values,requestedGroup) {
  if (!values.length) throw Error("缺少欄名");
  const positions=Object.fromEntries(REQUIRED.map(h=>[h,values[0].indexOf(h)]));
  if (Object.values(positions).includes(-1)) throw Error("費用工作表欄位有變更");
  const uniqueColumn = values[0].indexOf("不重複總人數");
  let headcounts = uniqueColumn < 0 ? null : {unique:0, sat:0, sun:0};
  const available = new Set();
  const rows = [];
  for (const row of values.slice(1)) {
    const get=(h)=>row[positions[h]];
    if (get("資料狀態")!=="有效") continue;
    const numeric=(h)=>{
      const n = readCount(get(h));
      if (n === null) throw Error("人數或金額需核對");
      return n;
    };
    const groupIndex=GROUP_NAMES.indexOf(get("所屬大組"));
    if(groupIndex<0)throw Error("有未識別的大組");
    const id="g"+(groupIndex+1);
    available.add(id);
    if (requestedGroup && id !== requestedGroup) continue;
    if (headcounts) {
      const unique = readCount(row[uniqueColumn]);
      const sat = readCount(get("週六報名總人數"));
      const sun = readCount(get("主日報名總人數"));
      if (unique === null || sat === null || sun === null) {
        headcounts = null;
      } else {
        headcounts.unique += unique;
        headcounts.sat += sat;
        headcounts.sun += sun;
      }
    }
    if (!requestedGroup) continue;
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
    return {rows, headcounts};
  }
  return {headcounts, groups: GROUP_NAMES.map((label,i)=>({id:"g"+(i+1),label})).filter(g=>available.has(g.id))};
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
    const sheet = SpreadsheetApp.openById(sourceId).getSheetByName("💰 費用與統計明細");
    return reply(project(sheet.getDataRange().getValues(),group));
  } catch (_) {return reply({error:"名單暫時無法讀取"});}
}
