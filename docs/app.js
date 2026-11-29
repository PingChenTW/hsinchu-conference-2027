"use strict";
const byId = (id) => document.getElementById(id);
const group = byId("group"), filters = byId("filters"), result = byId("results");
const statusLine = byId("status"), retry = byId("retry");
const dayName = {sat:"只參加週六",both:"週六、主日都參加",sun:"只參加主日"};
const dollars = (amount) => "NT$" + amount.toLocaleString("zh-TW");
let rows = [], sequence = 0;
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
async function read(groupId) {
  const endpoint = window.ROSTER_ENDPOINT;
  if (!endpoint) throw Error("Google 查詢服務尚未設定");
  const url = new URL(endpoint);
  if (groupId) url.searchParams.set("group", groupId);
  const response = await fetch(url,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
  if (!response.ok) throw Error("unavailable");
  const data = await response.json();
  if (data.error) throw Error("invalid response");
  return data;
}
function breakdown(row) {
  const panel = el("div",undefined,"breakdown");
  for (const [name,fees,meal] of [["週六 2/20",row.sat,"晚餐"],["主日 2/21",row.sun,"午餐"]]) {
    if (!fees) continue;
    const section = el("section"); section.append(el("h3",name));
    for (const [label,count,price,unit] of [["車位",fees[0],400,"個"],[meal+"便當",fees[1],150,"份"]]) {
      const line = el("div",undefined,"line");
      line.append(el("span",label+" "+count+" "+unit+" × "+price+" 元"),el("span",dollars(count*price)));
      section.append(line);
    }
    panel.append(section);
  }
  const total = el("div",undefined,"subtotal"); total.append(el("strong","合計"),el("strong",dollars(row.total))); panel.append(total);
  return panel;
}
function render() {
  result.replaceChildren();
  const day = document.querySelector('input[name="day"]:checked').value;
  const visible = rows.filter(r => (r.sat && r.sun ? "both" : r.sat ? "sat" : "sun") === day);
  statusLine.textContent = group.selectedOptions[0].textContent+" · "+dayName[day]+" · "+visible.length+" 筆報名";
  if (!visible.length) {result.append(el("p","這個大組在此日期沒有報名資料。","muted"));return;}
  const labels = el("div",undefined,"table-header");labels.setAttribute("aria-hidden","true");
  for (const [s,c] of [["小區",""],["姓名",""],["應繳金額","money"],["明細",""]]) labels.append(el("span",s,c));
  result.append(labels);
  visible.forEach((row,i) => {
    const entry=el("article",undefined,"entry"), summary=el("div",undefined,"summary");
    const toggle=el("button","展開","detail-button"), panel=breakdown(row);
    panel.id="fees-"+i;panel.hidden=true;toggle.type="button";toggle.setAttribute("aria-controls",panel.id);
    function sync() {toggle.textContent=panel.hidden?"展開":"收合";toggle.setAttribute("aria-expanded",String(!panel.hidden));toggle.setAttribute("aria-label",toggle.textContent+row.name+"的費用明細");}
    toggle.addEventListener("click",()=>{panel.hidden=!panel.hidden;sync();});sync();
    summary.append(el("span",row.district),el("strong",row.name),el("strong",dollars(row.total),"money"),toggle);
    entry.append(summary,panel);result.append(entry);
  });
}
async function loadGroup() {
  const id = group.value, request = ++sequence;
  rows=[];result.replaceChildren();filters.hidden=true;retry.hidden=true;
  if (!id) {statusLine.textContent="請先選擇大組。";return;}
  statusLine.textContent="正在讀取名單…";
  try {
    const data=await read(id);
    if(request!==sequence)return;
    if (!Array.isArray(data.rows)) throw Error("invalid group");
    rows=data.rows;filters.hidden=false;render();
  } catch {if(request===sequence){statusLine.textContent="名單暫時無法讀取。";retry.hidden=false;}}
}
async function init() {
  retry.hidden=true;
  if (!window.ROSTER_ENDPOINT) {
    statusLine.textContent="Google 試算表查詢服務尚未啟用。";return;
  }
  try {
    const index=await read("");
    if (!Array.isArray(index.groups) || !index.groups.length) throw Error("invalid index");
    for (const item of index.groups) {
      if (!/^g[1-8]$/.test(item.id)) throw Error("invalid group");
      group.add(new Option(item.label,item.id));
    }
    byId("source").textContent="名單來源：Google 試算表";
    group.disabled=false;statusLine.textContent="請先選擇大組。";
  } catch {statusLine.textContent="大組清單暫時無法讀取。";retry.hidden=false;}
}
group.addEventListener("change",loadGroup);
document.querySelectorAll('input[name="day"]').forEach(input=>input.addEventListener("change",render));
retry.addEventListener("click",()=>group.disabled?init():loadGroup());init();
