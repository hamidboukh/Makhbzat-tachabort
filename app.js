const DB_NAME="tchbort_bakery", DB_VERSION=3;
const sizes=["صغير","متوسط","كبير"];
const sizeKeys=["small","medium","large"];
const $=id=>document.getElementById(id);
function localDate(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function money(n){return (Number(n)||0).toFixed(2);}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{const db=r.result;const stores=["production","sales","shops","shopSales","shopPayments","settings","materials","materialPurchases","materialUsages"];for(const s of stores)if(!db.objectStoreNames.contains(s))db.createObjectStore(s,{keyPath:"id",autoIncrement:true});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function addRecord(store,record){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).add(record);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
async function putRecord(store,record){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).put(record);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
async function allRecords(store){const db=await openDB();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function getRecord(store,id){const db=await openDB();return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).get(Number(id));r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function latestSettings(){const a=await allRecords("settings");return a.sort((x,y)=>y.id-x.id)[0]||{retail:{small:0,medium:0,large:0},wholesale:{small:0,medium:0,large:0}};}
function setTodayFields(){["pDate","sDate","shopSaleDate","paymentDate","purchaseDate","usageDate"].forEach(id=>$(id).value=localDate());}
document.querySelectorAll(".tile").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".panel").forEach(p=>p.classList.remove("active"));$(b.dataset.panel).classList.add("active");$(b.dataset.panel).scrollIntoView({behavior:"smooth",block:"start"});}));
$("saveProduction").addEventListener("click",async()=>{const qty=Number($("pQty").value);if(!Number.isInteger(qty)||qty<=0||!$("pDate").value)return alert("أدخل التاريخ وعدداً صحيحاً أكبر من صفر.");await addRecord("production",{date:$("pDate").value,size:$("pSize").value,qty});$("pQty").value="";await refresh();alert("تم حفظ الإنتاج على هذا الهاتف.");});
$("saveSale").addEventListener("click",async()=>{const qty=Number($("sQty").value),price=Number($("sPrice").value);if(!Number.isInteger(qty)||qty<=0||!Number.isFinite(price)||price<0||!$("sDate").value)return alert("تحقق من التاريخ والعدد والثمن.");await addRecord("sales",{date:$("sDate").value,size:$("sSize").value,qty,price,total:qty*price});$("sQty").value="";$("sPrice").value="";await refresh();alert("تم حفظ المبيعات على هذا الهاتف.");});

$("showShopForm").addEventListener("click",()=>{resetShopForm();$("shopForm").classList.remove("hidden");$("shopName").focus();});
$("cancelShop").addEventListener("click",()=>{$("shopForm").classList.add("hidden");resetShopForm();});
function resetShopForm(){$("shopEditId").value="";$("shopFormTitle").textContent="بيانات المحل";$("shopName").value="";$("shopPhone").value="";$("shopAddress").value="";$("shopCycle").value="daily";}
$("saveShop").addEventListener("click",async()=>{const name=$("shopName").value.trim();if(!name)return alert("يرجى إدخال اسم المحل.");const id=$("shopEditId").value;const shop={id:id?Number(id):undefined,name,phone:$("shopPhone").value.trim(),address:$("shopAddress").value.trim(),cycle:$("shopCycle").value,active:true,updatedAt:new Date().toISOString()};if(id)await putRecord("shops",shop);else{shop.createdAt=new Date().toISOString();await addRecord("shops",shop);}resetShopForm();$("shopForm").classList.add("hidden");await refreshShops();alert(id?"تم تحديث بيانات المحل.":"تم تسجيل المحل بنجاح.");});
$("shopSaleShop").addEventListener("change",updateShopSaleTotal);
["shopQtySmall","shopQtyMedium","shopQtyLarge"].forEach(id=>$(id).addEventListener("input",updateShopSaleTotal));
async function updateShopSaleTotal(){const settings=await latestSettings();const q=[Number($("shopQtySmall").value)||0,Number($("shopQtyMedium").value)||0,Number($("shopQtyLarge").value)||0];const total=q.reduce((sum,n,i)=>sum+n*(Number(settings.wholesale[sizeKeys[i]])||0),0);$("shopSaleTotal").textContent=money(total);}
$("saveShopSale").addEventListener("click",async()=>{const shopId=Number($("shopSaleShop").value);if(!shopId)return alert("اختر المحل أولاً.");const shop=await getRecord("shops",shopId);if(!shop)return alert("المحل غير موجود.");const qty={small:Number($("shopQtySmall").value)||0,medium:Number($("shopQtyMedium").value)||0,large:Number($("shopQtyLarge").value)||0};if(Object.values(qty).some(n=>!Number.isInteger(n)||n<0)||Object.values(qty).every(n=>n===0))return alert("أدخل كمية صحيحة لحجم واحد على الأقل.");const settings=await latestSettings();const prices={small:Number(settings.wholesale.small)||0,medium:Number(settings.wholesale.medium)||0,large:Number(settings.wholesale.large)||0};if(Object.values(prices).some(p=>p<=0)&&Object.entries(qty).some(([k,n])=>n>0&&prices[k]<=0))return alert("يرجى ضبط أسعار أصحاب المحلات في قسم الإعدادات أولاً.");const total=Object.entries(qty).reduce((s,[k,n])=>s+n*prices[k],0);const paid=Number($("shopImmediatePayment").value)||0;if(paid<0||paid>total)return alert("المبلغ المؤدى يجب ألا يتجاوز المبلغ الإجمالي.");const date=$("shopSaleDate").value;if(!date)return alert("أدخل تاريخ العملية.");const sale={shopId,shopName:shop.name,date,qty,prices,total,paidImmediately:paid,note:$("shopSaleNote").value.trim(),createdAt:new Date().toISOString()};await addRecord("shopSales",sale);if(paid>0)await addRecord("shopPayments",{shopId,shopName:shop.name,date,amount:paid,method:$("shopImmediateMethod").value,note:"دفعة مباشرة مع عملية بيع"+(sale.note?" - "+sale.note:""),saleId:sale.id||null,createdAt:new Date().toISOString()});["shopQtySmall","shopQtyMedium","shopQtyLarge"].forEach(id=>$(id).value=0);$("shopImmediatePayment").value="0";$("shopSaleNote").value="";await updateShopSaleTotal();await refresh();await refreshShops();alert("تم تسجيل كمية الخبز كمبلغ مستحق، وتسجيل الدفعة المباشرة بشكل مستقل إن وُجدت.");});
$("savePayment").addEventListener("click",async()=>{const shopId=Number($("paymentShop").value),amount=Number($("paymentAmount").value),date=$("paymentDate").value;if(!shopId)return alert("اختر المحل.");if(!Number.isFinite(amount)||amount<=0||!date)return alert("أدخل تاريخاً ومبلغاً صحيحاً.");const shop=await getRecord("shops",shopId);if(!shop)return alert("المحل غير موجود.");const [sales,payments]=await Promise.all([allRecords("shopSales"),allRecords("shopPayments")]);const due=sales.filter(x=>x.shopId===shopId).reduce((s,x)=>s+x.total,0)-payments.filter(x=>x.shopId===shopId).reduce((s,x)=>s+x.amount,0);if(amount>due+0.0001)return alert("المبلغ أكبر من الدين المتبقي ("+money(Math.max(0,due))+" DH).");await addRecord("shopPayments",{shopId,shopName:shop.name,date,amount,method:$("paymentMethod").value,note:$("paymentNote").value.trim(),createdAt:new Date().toISOString()});$("paymentAmount").value="";$("paymentNote").value="";await refresh();await refreshShops();alert("تم حفظ الدفعة بنجاح.");});
async function shopBalances(){const [shops,sales,payments]=await Promise.all([allRecords("shops"),allRecords("shopSales"),allRecords("shopPayments")]);return shops.map(shop=>{const ss=sales.filter(x=>x.shopId===shop.id),pp=payments.filter(x=>x.shopId===shop.id);const charged=ss.reduce((s,x)=>s+x.total,0),paid=pp.reduce((s,x)=>s+x.amount,0);return {...shop,charged,paid,balance:charged-paid,sales:ss,payments:pp};});}
function cycleLabel(v){return ({daily:"يومي",weekly:"أسبوعي",monthly:"شهري"})[v]||"يومي";}
function methodLabel(v){return ({cash:"نقداً",transfer:"تحويل بنكي",other:"أخرى"})[v]||v;}
async function refreshShops(){const balances=await shopBalances();const active=balances.filter(x=>x.active!==false);const opts='<option value="">— اختر المحل —</option>'+active.map(s=>`<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");$("shopSaleShop").innerHTML=opts;$("paymentShop").innerHTML=opts;$("shopList").innerHTML=active.length?active.map(s=>`<div class="shop-item"><div class="row"><div><h3>${escapeHtml(s.name)}</h3><div class="muted">${escapeHtml(s.phone||"لا يوجد هاتف")} · تسديد ${cycleLabel(s.cycle)}</div><div class="muted">${escapeHtml(s.address||"")}</div></div><div><div class="muted">الرصيد المتبقي</div><div class="${s.balance>0.001?"balance":"paid"}">${money(s.balance)} DH</div></div></div><div class="actions"><button class="secondary" data-ledger="${s.id}">كشف الحساب</button><button class="secondary" data-edit="${s.id}">تعديل البيانات</button></div></div>`).join(""):'<p class="muted">لا توجد محلات مسجلة بعد. اضغط «إضافة محل جديد» للبدء.</p>';$("shopList").querySelectorAll("[data-ledger]").forEach(b=>b.addEventListener("click",()=>showLedger(Number(b.dataset.ledger))));$("shopList").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>editShop(Number(b.dataset.edit))));}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function editShop(id){const s=await getRecord("shops",id);if(!s)return;$("shopEditId").value=s.id;$("shopFormTitle").textContent="تعديل بيانات المحل";$("shopName").value=s.name;$("shopPhone").value=s.phone||"";$("shopAddress").value=s.address||"";$("shopCycle").value=s.cycle||"daily";$("shopForm").classList.remove("hidden");$("shopForm").scrollIntoView({behavior:"smooth"});}
async function showLedger(id){const s=await getRecord("shops",id);if(!s)return;const [sales,payments]=await Promise.all([allRecords("shopSales"),allRecords("shopPayments")]);const ss=sales.filter(x=>x.shopId===id).sort((a,b)=>b.date.localeCompare(a.date));const pp=payments.filter(x=>x.shopId===id).sort((a,b)=>b.date.localeCompare(a.date));const charged=ss.reduce((n,x)=>n+x.total,0),paid=pp.reduce((n,x)=>n+x.amount,0);const rows=[...ss.map(x=>({date:x.date,type:"خبز مستلم",detail:`ص ${x.qty.small} · م ${x.qty.medium} · ك ${x.qty.large}`,amount:x.total})),...pp.map(x=>({date:x.date,type:"دفعة ("+methodLabel(x.method)+")",detail:x.note||"—",amount:-x.amount}))].sort((a,b)=>b.date.localeCompare(a.date));$("shopLedger").classList.remove("hidden");$("shopLedger").innerHTML=`<div class="row"><h3>كشف حساب: ${escapeHtml(s.name)}</h3><button class="secondary" id="closeLedger">إغلاق</button></div><div class="summary"><div class="card"><small>إجمالي المستحق</small><div class="value">${money(charged)} DH</div></div><div class="card"><small>إجمالي المدفوع</small><div class="value">${money(paid)} DH</div></div></div><p class="${charged-paid>0.001?"balance":"paid"}">الرصيد المتبقي: ${money(charged-paid)} DH</p><div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>العملية</th><th>التفاصيل</th><th>المبلغ (DH)</th></tr></thead><tbody>${rows.length?rows.map(r=>`<tr><td>${r.date}</td><td>${r.type}</td><td>${escapeHtml(r.detail)}</td><td>${money(r.amount)}</td></tr>`).join(""):'<tr><td colspan="4">لا توجد عمليات بعد.</td></tr>'}</tbody></table></div>`;$("closeLedger").addEventListener("click",()=>$("shopLedger").classList.add("hidden"));$("shopLedger").scrollIntoView({behavior:"smooth"});}
$("savePrices").addEventListener("click",async()=>{const retail={},wholesale={};for(let i=0;i<3;i++){retail[sizeKeys[i]]=Number($("retail"+["Small","Medium","Large"][i]).value)||0;wholesale[sizeKeys[i]]=Number($("wholesale"+["Small","Medium","Large"][i]).value)||0;}if(Object.values(retail).some(x=>x<0)||Object.values(wholesale).some(x=>x<0))return alert("تحقق من الأسعار.");await addRecord("settings",{retail,wholesale,updatedAt:new Date().toISOString()});await updateShopSaleTotal();alert("تم حفظ الأسعار. ستُحفظ الأسعار الجديدة مع العمليات القادمة فقط.");});
async function loadPrices(){const s=await latestSettings();["Small","Medium","Large"].forEach((n,i)=>{$("retail"+n).value=s.retail?.[sizeKeys[i]]??"";$("wholesale"+n).value=s.wholesale?.[sizeKeys[i]]??"";});}
async function refresh(){const [sales,prod,shopSales,balances]=await Promise.all([allRecords("sales"),allRecords("production"),allRecords("shopSales"),shopBalances()]);const date=localDate();const daySales=sales.filter(x=>x.date===date),dayProd=prod.filter(x=>x.date===date),dayShop=shopSales.filter(x=>x.date===date);$("salesTotal").textContent=money(daySales.reduce((s,x)=>s+x.total,0))+" DH";$("loavesTotal").textContent=dayProd.reduce((s,x)=>s+x.qty,0);$("shopSalesToday").textContent=money(dayShop.reduce((s,x)=>s+x.total,0))+" DH";$("shopDebtTotal").textContent=money(balances.reduce((s,x)=>s+x.balance,0))+" DH";}

// المواد الأولية والمخزون: الكميات الداخلية موحدة بالغرام.
const defaultMaterials=["دقيق الفورص","دقيق القمح","السكر","البلبولة","النخالة","السميد","الخميرة","الملح","محسن الخبز"];
const gramsFor=(quantity,unit)=>Number(quantity)*(unit==="kg"?1000:1);
const quantityLabel=grams=>grams>=1000?`${money(grams/1000)} كغ`:`${money(grams)} غ`;
async function ensureDefaultMaterials(){
 const existing=await allRecords("materials");
 if(!existing.length){
  for(const name of defaultMaterials) await addRecord("materials",{name,createdAt:new Date().toISOString(),active:true});
 }
}
async function refreshMaterials(){
 await ensureDefaultMaterials();
 const [materials,purchases,usages]=await Promise.all([allRecords("materials"),allRecords("materialPurchases"),allRecords("materialUsages")]);
 const active=materials.filter(m=>m.active!==false);
 const options=active.map(m=>`<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
 const pSel=$("purchaseMaterial"),uSel=$("usageMaterial");
 const oldP=pSel.value,oldU=uSel.value;
 pSel.innerHTML=options;uSel.innerHTML=options;
 if(active.some(m=>String(m.id)===oldP))pSel.value=oldP;
 if(active.some(m=>String(m.id)===oldU))uSel.value=oldU;
 const stockRows=active.map(m=>{
  const pp=purchases.filter(x=>x.materialId===m.id),uu=usages.filter(x=>x.materialId===m.id);
  const bought=pp.reduce((s,x)=>s+x.quantityGrams,0),used=uu.reduce((s,x)=>s+x.quantityGrams,0);
  const cost=pp.reduce((s,x)=>s+x.totalCost,0),remaining=bought-used;
  const value=bought>0?Math.max(0,remaining)*(cost/bought):0;
  return {m,bought,used,remaining,value};
 });
 $("materialStock").innerHTML=stockRows.length?stockRows.map(x=>`<div class="shop-item"><div class="row"><div><h3>${escapeHtml(x.m.name)}</h3><div class="muted">مشتريات: ${quantityLabel(x.bought)} · مستهلك: ${quantityLabel(x.used)}</div></div><div><div class="muted">الرصيد المتبقي</div><div class="${x.remaining<0?"balance":"paid"}">${quantityLabel(x.remaining)}</div><div class="muted">قيمة تقديرية: ${money(x.value)} DH</div></div></div></div>`).join(""):'<p class="muted">لا توجد مواد مسجلة.</p>';
 const history=[
  ...purchases.map(x=>({date:x.date,name:x.materialName,type:"شراء",detail:`${quantityLabel(x.quantityGrams)} · ${money(x.totalCost)} DH`})),
  ...usages.map(x=>({date:x.date,name:x.materialName,type:"استهلاك",detail:`${quantityLabel(x.quantityGrams)}${x.note?" · "+escapeHtml(x.note):""}`}))
 ].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30);
 $("materialHistory").innerHTML=history.length?`<table><thead><tr><th>التاريخ</th><th>المادة</th><th>الحركة</th><th>الكمية / المبلغ</th></tr></thead><tbody>${history.map(x=>`<tr><td>${x.date}</td><td>${escapeHtml(x.name)}</td><td>${x.type}</td><td>${x.detail}</td></tr>`).join("")}</tbody></table>`:'<p class="muted">لا توجد مشتريات أو عمليات استهلاك بعد.</p>';
}
$("addMaterial").addEventListener("click",async()=>{
 const name=$("newMaterialName").value.trim();
 if(!name)return alert("أدخل اسم المادة.");
 const materials=await allRecords("materials");
 if(materials.some(m=>m.name.trim().toLowerCase()===name.toLowerCase()))return alert("هذه المادة مسجلة من قبل.");
 await addRecord("materials",{name,createdAt:new Date().toISOString(),active:true});
 $("newMaterialName").value="";
 await refreshMaterials();
 alert("تمت إضافة المادة.");
});
$("purchaseMode").addEventListener("change",()=>{
 const packages=$("purchaseMode").value==="package";
 $("packageFields").classList.toggle("hidden",!packages);
 $("bulkFields").classList.toggle("hidden",packages);
});
$("savePurchase").addEventListener("click",async()=>{
 const materialId=Number($("purchaseMaterial").value),date=$("purchaseDate").value;
 const material=await getRecord("materials",materialId);
 if(!material||!date)return alert("اختر المادة وأدخل تاريخ الشراء.");
 let quantityGrams,totalCost,mode=$("purchaseMode").value,details={};
 if(mode==="package"){
  const count=Number($("packageCount").value),weight=Number($("packageWeight").value),price=Number($("packagePrice").value);
  if(!Number.isInteger(count)||count<=0||!Number.isFinite(weight)||weight<=0||!Number.isFinite(price)||price<0)return alert("تحقق من عدد العبوات ووزن العبوة وثمنها.");
  quantityGrams=count*gramsFor(weight,$("packageUnit").value);totalCost=count*price;
  details={packageCount:count,packageWeight:weight,packageUnit:$("packageUnit").value,packagePrice:price};
 }else{
  const quantity=Number($("bulkQuantity").value),price=Number($("bulkPrice").value);
  if(!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(price)||price<0)return alert("تحقق من الكمية والثمن الإجمالي.");
  quantityGrams=gramsFor(quantity,$("bulkUnit").value);totalCost=price;
  details={bulkQuantity:quantity,bulkUnit:$("bulkUnit").value};
 }
 await addRecord("materialPurchases",{materialId,materialName:material.name,date,mode,quantityGrams,totalCost,...details,createdAt:new Date().toISOString()});
 $("packageCount").value="1";$("packageWeight").value="";$("packagePrice").value="";$("bulkQuantity").value="";$("bulkPrice").value="";
 await refreshMaterials();
 alert("تم حفظ المشتريات وتحديث المخزون.");
});
$("saveUsage").addEventListener("click",async()=>{
 const materialId=Number($("usageMaterial").value),date=$("usageDate").value,quantity=Number($("usageQuantity").value),unit=$("usageUnit").value;
 const material=await getRecord("materials",materialId);
 if(!material||!date||!Number.isFinite(quantity)||quantity<=0)return alert("اختر المادة وأدخل التاريخ والكمية بشكل صحيح.");
 const quantityGrams=gramsFor(quantity,unit);
 const [purchases,usages]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages")]);
 const bought=purchases.filter(x=>x.materialId===materialId).reduce((s,x)=>s+x.quantityGrams,0);
 const used=usages.filter(x=>x.materialId===materialId).reduce((s,x)=>s+x.quantityGrams,0);
 const remaining=bought-used;
 if(quantityGrams>remaining+0.0001)return alert(`الكمية المطلوبة أكبر من المخزون المتبقي (${quantityLabel(remaining)}). سجّل المشتريات أولاً.`);
 await addRecord("materialUsages",{materialId,materialName:material.name,date,quantityGrams,enteredQuantity:quantity,unit,note:$("usageNote").value.trim(),createdAt:new Date().toISOString()});
 $("usageQuantity").value="";$("usageNote").value="";
 await refreshMaterials();
 alert("تم حفظ الاستهلاك وتحديث المخزون.");
});

setTodayFields();
Promise.all([loadPrices(),refreshShops(),refresh(),refreshMaterials()]).then(updateShopSaleTotal).catch(e=>{console.error(e);alert("تعذر فتح قاعدة البيانات المحلية. أعد فتح التطبيق.");});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.error));
