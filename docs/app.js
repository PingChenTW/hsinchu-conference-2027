"use strict";
const byId = (id) => document.getElementById(id);
const group = byId("group"), filters = byId("filters"), result = byId("results");
const statusLine = byId("status"), retry = byId("retry");
const dayFilters = {
  allSat: row => Boolean(row.sat),
  allSun: row => Boolean(row.sun)
};
const dollars = (amount) => "NT$" + amount.toLocaleString("zh-TW");
const seatFare = 400, mealFare = 150;
const subsidyView = "subsidies";
let rows = [], sequence = 0;
let availableGroups = [], activeRequest, indexRequest;
const viewButtons = filters.querySelectorAll("button[data-view]");
let selectedView = "allSat";
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
async function read(groupId, signal) {
  const endpoint = window.ROSTER_ENDPOINT;
  if (!endpoint) throw Error("Google 查詢服務尚未設定");
  const url = new URL(endpoint);
  if (groupId) url.searchParams.set("group", groupId);
  const response = await fetch(url,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal});
  if (!response.ok) throw Error("unavailable");
  const data = await response.json();
  if (data.error) throw Error("invalid response");
  if (groupId && Array.isArray(data.rows)) attachAttendanceNotes(groupId, data.rows);
  return data;
}
function readGroupIndex() {
  if (!indexRequest) {
    indexRequest = read("").then(data => {
      if (!Array.isArray(data.groups)) throw Error("invalid index");
      const options = data.groups.map(item => {
        if (!/^g[1-8]$/.test(item.id)) throw Error("invalid group");
        return new Option(item.label, item.id);
      });
      const selected = group.value;
      availableGroups = data.groups;
      group.replaceChildren(new Option("請選擇查詢名單", ""), new Option("得少補助名單（全部大組）", subsidyView), ...options);
      group.disabled = options.length === 0;
      group.value = selected;
      return data;
    }).finally(() => { indexRequest = undefined; });
  }
  return indexRequest;
}
const attendanceDates = {sat:"2/20 週六",sun:"2/21 主日",both:"2/20、2/21"};
function registrationName(note, day) {
  if (note.days !== "both" && note.days !== day) return "";
  return note.systemNames ? note.systemNames[day] : note.systemName;
}
function appendAttendanceNotes(parent, notes, dayFilter) {
  for (const note of notes || []) {
    const label = note.holder ? "同行者 "+note.name+" 的點名系統報名姓名" : "點名系統報名姓名";
    const days = note.systemNames ? ["sat","sun"] : [note.days];
    for (const day of days) {
      if (dayFilter === "allSat" && day === "sun") continue;
      if (dayFilter === "allSun" && day === "sat") continue;
      parent.append(el("p",label+"："+registrationName(note, day)+"（"+attendanceDates[day]+"）","attendance-note"));
    }
  }
}

function renderAssignmentTable(title, headers, records) {
  statusLine.textContent = group.selectedOptions[0].textContent + " · " + title + " · " + records.length + " 位";
  if (!records.length) {
    result.append(el("p", "目前沒有這個大組的" + title + "。", "muted"));
    return;
  }
  const table = el("table", undefined, "roster-table");
  table.setAttribute("aria-label", group.selectedOptions[0].textContent + title);
  const header = table.createTHead().insertRow();
  for (const text of headers) {
    const cell = el("th", text);
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const record of records) {
    const row = body.insertRow();
    for (const value of record) row.insertCell().textContent = value;
  }
  result.append(table);
}
function subsidyAmount(row) {
  if (Number.isSafeInteger(row.subsidy) && row.subsidy >= 0) return row.subsidy;
  // The deployed service validates that gross fees minus 得少補助 equals the payable total.
  // Its earlier response omits the subsidy field but includes those validated fee components.
  const gross = [row.sat, row.sun].reduce((sum, day) =>
    day ? sum + day[0] * seatFare + day[1] * mealFare : sum, 0);
  return gross - row.total;
}
function breakdown(row, subsidy) {
  const panel = el("div",undefined,"breakdown");
  for (const [day,name,meal] of [["sat","週六 2/20","晚餐"],["sun","主日 2/21","午餐"]]) {
    const fees = row[day];
    if (!fees) continue;
    const section = el("section"); section.append(el("h3",name));
    const trip = row.transport?.[day];
    if (trip || fees[0] > 0) {
      const info = el("dl", undefined, "bus-details");
      info.append(el("dt","上車地點"), el("dd",trip?.stop || "資料暫未提供"));
      if (day === "sun") {
        info.append(el("dt","主日回程"), el("dd",trip?.returnTrip || "資料暫未提供"));
      }
      section.append(info);
    }
    for (const [label,count,price,unit] of [["車位",fees[0],seatFare,"個"],[meal+"便當",fees[1],mealFare,"份"]]) {
      const line = el("div",undefined,"line");
      line.append(el("span",label+" "+count+" "+unit+" × "+price+" 元"),el("span",dollars(count*price)));
      section.append(line);
    }
    panel.append(section);
  }
  if (subsidy > 0) {
    const line = el("div", undefined, "line subsidy-deduction");
    line.append(el("span", "得榮少年補助折抵"), el("span", "−" + dollars(subsidy)));
    panel.append(line);
  }
  const total = el("div",undefined,"subtotal"); total.append(el("strong",subsidy > 0 ? "折抵後應繳" : "合計"),el("strong",dollars(row.total))); panel.append(total);
  return panel;
}
function render() {
  result.replaceChildren();
  if (selectedView === "proxies") {
    const entries = (confirmedAttendanceByGroup[group.value] || []).map(note => [
      note.district, note.name, registrationName(note,"sat") || "—", registrationName(note,"sun") || "—"
    ]);
    renderAssignmentTable("代報名單（兩日）", ["小區","實際參加者","週六代報姓名","主日代報姓名"], entries);
    byId("source").textContent = "資料來源：已核對的代報紀錄。「—」表示當天沒有代報。";
    return;
  }
  if (selectedView === "reserves") {
    const entries = (confirmedReservesByGroup[group.value] || []).map(note => [
      note.district, note.name, note.days === "sun" ? "—" : "已報名", note.days === "sat" ? "—" : "已報名"
    ]);
    renderAssignmentTable("備用名單", ["小區","備用姓名","2/20 週六","2/21 主日"], entries);
    byId("source").textContent = "資料來源：官方點名系統已報名的臨時備用名額。";
    return;
  }
  byId("source").textContent = "名單來源：Google 試算表";
  const visible = rows.filter(dayFilters[selectedView]);
  const dayLabel = selectedView === "allSat" ? "週六名單" : "主日名單";
  statusLine.textContent = group.selectedOptions[0].textContent+" · "+dayLabel+" · "+visible.length+" 筆報名";
  if (!visible.length) {result.append(el("p","這個大組在此日期沒有報名資料。","muted"));return;}
  const labels = el("div",undefined,"table-header");labels.setAttribute("aria-hidden","true");
  for (const [s,c] of [["小區",""],["姓名",""],["應繳金額","money"],["明細",""]]) labels.append(el("span",s,c));
  result.append(labels);
  visible.forEach((row,i) => {
    const entry=el("article",undefined,"entry"), summary=el("div",undefined,"summary");
    const subsidy = subsidyAmount(row);
    const toggle=el("button","展開","detail-button"), panel=breakdown(row, subsidy);
    panel.id="fees-"+i;panel.hidden=true;toggle.type="button";toggle.setAttribute("aria-controls",panel.id);
    function sync() {toggle.textContent=panel.hidden?"展開":"收合";toggle.setAttribute("aria-expanded",String(!panel.hidden));toggle.setAttribute("aria-label",toggle.textContent+row.name+"的費用明細");}
    toggle.addEventListener("click",()=>{panel.hidden=!panel.hidden;sync();});sync();
    summary.append(el("span",row.district),el("strong",row.name),el("strong",dollars(row.total),"money"),toggle);
    entry.append(summary);
    if (subsidy > 0) entry.append(el("p", "本筆含得少補助", "subsidy-note"));
    if (Array.isArray(row.companions) && row.companions.length) {
      entry.append(el("p", "同行者：" + row.companions.join("、"), "companions"));
    }
    appendAttendanceNotes(entry, row.attendanceNotes, selectedView);
    entry.append(panel);
    result.append(entry);
  });
}
async function readSubsidies(signal) {
  const entries = [];
  // Limit simultaneous Apps Script executions, and retain the order of the group selector.
  for (let i = 0; i < availableGroups.length; i += 3) {
    const batch = availableGroups.slice(i, i + 3);
    const responses = await Promise.all(batch.map(group => read(group.id, signal)));
    responses.forEach((data, index) => {
      if (!Array.isArray(data.rows)) throw Error("invalid group");
      for (const row of data.rows) {
        const amount = subsidyAmount(row);
        if (amount > 0) entries.push({group:batch[index].label, district:row.district, name:row.name, amount, payable:row.total, attendanceNotes:row.attendanceNotes});
      }
    });
  }
  return entries;
}
function renderSubsidies(entries) {
  const sum = entries.reduce((total, entry) => total + entry.amount, 0);
  statusLine.textContent = "得少補助名單 · " + entries.length + " 筆報名 · 補助合計 " + dollars(sum);
  if (!entries.length) {
    result.append(el("p", "目前沒有含得少補助的報名。", "muted"));
    return;
  }
  const table = el("table", undefined, "roster-table subsidy-table");
  table.setAttribute("aria-label", "各大組得少補助名單");
  const header = table.createTHead().insertRow();
  for (const title of ["大組／小區", "報名姓名", "補助金額", "折抵後應繳"]) {
    const cell = el("th", title); cell.scope = "col"; header.append(cell);
  }
  const body = table.createTBody();
  for (const entry of entries) {
    const tr = body.insertRow();
    tr.insertCell().append(el("span", entry.group), el("small", entry.district));
    const nameCell = tr.insertCell();
    nameCell.textContent = entry.name;
    appendAttendanceNotes(nameCell, entry.attendanceNotes);
    tr.insertCell().textContent = dollars(entry.amount);
    tr.insertCell().textContent = dollars(entry.payable);
  }
  result.append(table);
}
function showHeadcounts(scope, counts) {
  const keys = ["unique", "sat", "sun"];
  const valid = counts != null && keys.every(key =>
    Number.isSafeInteger(counts[key]) && counts[key] >= 0
  );
  byId("headcount-title").textContent = scope + "報名人數";
  if (valid) {
    for (const key of keys) {
      byId("people-" + key).textContent = counts[key].toLocaleString("zh-TW");
    }
  }
  byId("headcount-values").hidden = !valid;
  byId("headcount-note").hidden = valid;
  byId("headcounts").hidden = false;
}

async function loadScope() {
  const id = group.value, request = ++sequence;
  if (activeRequest) activeRequest.abort();
  activeRequest = new AbortController();
  const signal = activeRequest.signal;
  rows = [];
  result.replaceChildren();
  filters.hidden = true;
  retry.hidden = true;
  byId("headcounts").hidden = true;
  byId("source").textContent = "";
  if (!window.ROSTER_ENDPOINT) {
    statusLine.textContent = "Google 試算表查詢服務尚未啟用。";
    return;
  }
  statusLine.textContent = id === subsidyView ? "正在彙整各大組的得少補助名單…" : id ? "正在讀取名單與人數…" : "正在讀取全召會人數…";
  try {
    if (id === subsidyView) {
      const entries = await readSubsidies(signal);
      if (request === sequence) renderSubsidies(entries);
      return;
    }
    const data = id ? await read(id, signal) : await readGroupIndex();
    if (request !== sequence) return;
    if (!id) {
      showHeadcounts("全召會", data.headcounts);
      statusLine.textContent = availableGroups.length ? "請選擇查詢名單。" : "目前沒有有效報名。";
      byId("source").textContent = "名單來源：Google 試算表";
    } else {
      if (!Array.isArray(data.rows)) throw Error("invalid group");
      rows = data.rows;
      showHeadcounts(group.selectedOptions[0].textContent, data.headcounts);
      filters.hidden = false;
      render();
    }
  } catch {
    if (request !== sequence) return;
    statusLine.textContent = id === subsidyView ? "部分大組讀取失敗，請重新讀取完整補助名單。" : id ? "名單暫時無法讀取。" : "大組清單暫時無法讀取。";
    retry.hidden = false;
  }
}
group.addEventListener("change", loadScope);
for (const button of viewButtons) {
  button.addEventListener("click", () => {
    selectedView = button.dataset.view;
    for (const item of viewButtons) item.setAttribute("aria-pressed", String(item === button));
    render();
  });
}
retry.addEventListener("click", loadScope);
if (window.location?.hash === "#proxies") {
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}
loadScope();
