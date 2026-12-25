// Public fields for the 2027 Hsinchu conference registration lookup.
const GROUP_NAMES = Array.from("一二三四五六七八", n => "第"+n+"大組");
const REQUIRED = ["資料狀態","所屬大組","所屬小區","報名姓名","週六報名總人數","主日報名總人數","週六搭車需車位數","週六葷便當","週六素便當","主日搭車需車位數","主日葷便當","主日素便當","週六車資","週六餐費","主日車資","主日餐費","💰 應繳總金額",
  "週六交通方式/站點","主日交通方式/站點","主日回程分流","週六兒童抱坐","主日兒童抱坐"];
const BUS_STOPS = [
  "工研院光復院區站牌", "清大南大校區", "大學加油站往光復路前方100公尺",
  "中央路親水公園", "大鵬新城", "清大化學館圓環", "湳雅公園"
];

function publicBoardingStop(value) {
  const label = String(value || "").normalize("NFKC").replace(/\s+/g, "");
  const stop = label.replace(/^搭乘遊覽車[—–-]/, "").replace(/上車(?:\(\d+元\))?$/, "");
  return BUS_STOPS.includes(stop) ? stop : "待確認";
}

function publicSundayReturn(value) {
  const label = String(value || "").normalize("NFKC").replace(/\s+/g, "");
  // Publish only a recognized choice and the time/service actually recorded on that row.
  const choice = /^(參加|不參加)福音大會(?:\(((?:[01]\d|2[0-3]):[0-5]\d)(原車|加派)\))?$/.exec(label);
  if (!choice) return "待確認";
  return choice[1]+"福音大會"+(choice[2] ? "（"+choice[2]+" "+choice[3]+"）" : "");
}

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
function cleanCompanion(value) {
  return String(value == null ? "" : value).normalize("NFKC").trim().replace(/\s+/g, " ");
}

function isListedName(name) {
  return !/^(?:[—–-]*|0|無|否|沒有|不適用|無同行(?:者|兒童|小孩)?|N\/?A)$/i.test(name);
}

// CJK names may be space-separated. Keep spaces inside an English name.
function listedNames(value) {
  return String(value || "").split(/[、，；;\r\n]+/).flatMap(part => {
    const name = cleanCompanion(part);
    if (!isListedName(name)) return [];
    const words = name.split(/[ ,]+/);
    return words.every(word => /^\p{Script=Han}{2,}$/u.test(word)) ? words : [name];
  });
}

function childNamesOnRow(value, count, sourceRow, readNames) {
  const combined = cleanCompanion(value);
  if (!isListedName(combined)) return [];
  const parts = listedNames(value);
  if (parts.length === count) return parts;
  // Ambiguous spaces can separate names or be part of a name. Check the
  // original fields only when their joined text matches this specific fee row.
  const named = Number.isSafeInteger(sourceRow) && sourceRow >= 2 && readNames
    ? readNames(sourceRow).map(cleanCompanion).filter(Boolean) : [];
  return named.length && named.join(" ") === combined ? named.filter(isListedName) : ["待核對"];
}

function publicCompanions(lists) {
  const seen = new Set(), masked = [];
  for (const list of lists) {
    for (const name of list) {
      if (seen.has(name)) continue;
      const valid = name !== "待核對" && /^[\p{L}][\p{L}\p{M} .'’·,-]*$/u.test(name);
      masked.push(valid ? maskName(name) : "待核對");
    }
    // Repeated mentions in another field refer to the same written name.
    // Keep entries in this field distinct even if their public masks match.
    for (const name of list) seen.add(name);
  }
  return masked;
}

function formChildNameReader(book) {
  let readRow;
  return sourceRow => {
    if (!readRow) {
      readRow = () => [];
      const form = book.getSheetByName("表單回覆 1");
      if (form && form.getLastRow() >= 2) {
        const headers = form.getRange(1, 1, 1, form.getLastColumn()).getDisplayValues()[0];
        const columns = headers.flatMap((label, i) =>
          /^【兒童[1-3]】姓名$/.test(String(label).replace(/\s/g, "")) ? [i] : []);
        if (columns.length) {
          const first = Math.min(...columns), last = Math.max(...columns);
          const names = form.getRange(2, first + 1, form.getLastRow() - 1, last - first + 1).getDisplayValues();
          readRow = number => {
            const row = names[number - 2];
            return row ? columns.map(column => row[column - first]) : [];
          };
        }
      }
    }
    return readRow(sourceRow);
  };
}

function project(values,requestedGroup,readNames) {
  if (!values.length) throw Error("缺少欄名");
  const positions=Object.fromEntries(REQUIRED.map(h=>[h,values[0].indexOf(h)]));
  if (Object.values(positions).includes(-1)) throw Error("費用工作表欄位有變更");
  const headers = values[0];
  const subsidyCol = headers.indexOf("得少補助");
  const groupNamesCol = headers.indexOf("同行者姓名"), adultCol = headers.indexOf("同行成人姓名");
  const childCol = headers.indexOf("同行兒童姓名"), sourceCol = headers.indexOf("原始列號");
  const schoolCol = headers.indexOf("登錄學齡童"), preschoolCol = headers.indexOf("登錄學齡前");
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
    const rawSubsidy = subsidyCol < 0 ? null : row[subsidyCol];
    const subsidy = rawSubsidy == null || String(rawSubsidy).trim() === "" ? 0 : Number(rawSubsidy);
    if (!Number.isSafeInteger(subsidy) || subsidy < 0) throw Error("補助金額需核對");
    if ((!sat && !sun) || sum(sat) + sum(sun) - subsidy !== total) throw Error("日期或應繳金額需核對");
    const childCount = Number(row[schoolCol]) + Number(row[preschoolCol]);
    const companions = publicCompanions([
      listedNames(row[groupNamesCol]),
      listedNames(row[adultCol]),
      childNamesOnRow(row[childCol], childCount, Number(row[sourceCol]), readNames)
    ]);
    function busTrip(day, amounts) {
      if (!amounts || (amounts[0] === 0 && numeric(day+"兒童抱坐") === 0)) return null;
      const trip = {stop: publicBoardingStop(get(day+"交通方式/站點"))};
      if (day === "主日") trip.returnTrip = publicSundayReturn(get("主日回程分流"));
      return trip;
    }
    const transport = {sat: busTrip("週六", sat), sun: busTrip("主日", sun)};
    rows.push({district:publicDistrict(get("所屬小區")),name:maskName(get("報名姓名")),sat,sun,total,subsidy,companions,transport});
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
    const result = project(sheet.getDataRange().getValues(), group, formChildNameReader(book));
    result.headcounts = readOverviewHeadcounts(book, group);
    return reply(result);
  } catch (_) {return reply({error:"名單暫時無法讀取"});}
}
