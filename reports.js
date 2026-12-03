/* تقارير مخبزة تشبورت - قراءة فقط من قاعدة البيانات المحلية */
(()=>{
 const $=id=>document.getElementById(id);
 const money=n=>(Number(n)||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const sum=(a,fn)=>a.reduce((s,x)=>s+(Number(fn(x))||0),0);
 const dateNow=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 function rangeFor(mode){const now=new Date(),today=dateNow();let start=today,end=today;if(mode==='week'){const d=new Date(now);const day=(d.getDay()+6)%7;d.setDate(d.getDate()-day);start=iso(d);const sunday=new Date(d);sunday.setDate(sunday.getDate()+6);end=iso(sunday);}else if(mode==='month'){start=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;}else if(mode==='year'){start=`${now.getFullYear()}-01-01`;}return {start,end};}
 function inRange(x,start,end){return !!x&&x>=start&&x<=end;}
 function table(headers,rows){return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.join(''):`<tr><td colspan="${headers.length}">لا توجد بيانات خلال هذه الفترة.</td></tr>`}</tbody></table></div>`;}
 function metric(label,value,note=''){return `<div class="card report-metric"><small>${label}</small><div class="value">${value}</div>${note?`<div class="muted">${note}</div>`:''}</div>`;}
 async function buildReport(){
  const start=$('reportStart').value,end=$('reportEnd').value;
  if(!start||!end||start>end){alert('تحقق من تاريخ البداية والنهاية.');return;}
  const names=['production','sales','shopSales','shopPayments','expenses','expensePayments','materials','materialPurchases','materialUsages','workers','workerAttendance','workerAdvances','workerPayments','shops'];
  const data={};await Promise.all(names.map(async n=>data[n]=await allRecords(n)));
  const pick=(key)=>data[key].filter(x=>inRange(x.date,start,end));
  const prod=pick('production'),retail=pick('sales'),ss=pick('shopSales'),sp=pick('shopPayments'),ex=pick('expenses'),ep=pick('expensePayments'),purchases=pick('materialPurchases'),usages=pick('materialUsages'),attendance=pick('workerAttendance').filter(x=>x.present),advances=pick('workerAdvances'),workerPays=pick('workerPayments');
  const retailRevenue=sum(retail,x=>x.total??(Number(x.qty)*Number(x.price)));
  const shopRevenue=sum(ss,x=>x.total);
  const shopCollected=sum(sp,x=>x.amount);
  const expenseValue=sum(ex,x=>x.amount);
  const expensePaid=sum(ex,x=>x.initialPaid)+sum(ep,x=>x.amount);
  const materialCost=sum(purchases,x=>x.totalCost);
  const productionQty=sum(prod,x=>x.qty);
  const retailQty=sum(retail,x=>x.qty);
  const shopQty=ss.reduce((s,x)=>s+sum(Object.values(x.qty||{}),n=>n),0);
  const earnedByAttendance=attendance.reduce((s,a)=>{const wage=Number(a.wage)||0;if(a.cycle==='weekly')return s+wage/7;if(a.cycle==='monthly'){const [y,m]=String(a.date).split('-').map(Number);return s+wage/(new Date(y,m,0).getDate()||30);}return s+wage;},0);
  const currentShopDebt=sum(data.shopSales,x=>x.total)-sum(data.shopPayments,x=>x.amount);
  const currentExpenseDebt=sum(data.expenses,x=>x.amount)-sum(data.expenses,x=>x.initialPaid)-sum(data.expensePayments,x=>x.amount);
  const currentWorkerAccounts=(()=>{const earnedAll=data.workerAttendance.filter(x=>x.present).reduce((s,a)=>{const w=Number(a.wage)||0;if(a.cycle==='weekly')return s+w/7;if(a.cycle==='monthly'){const [y,m]=String(a.date).split('-').map(Number);return s+w/(new Date(y,m,0).getDate()||30);}return s+w;},0);return earnedAll-sum(data.workerAdvances,x=>x.amount)-sum(data.workerPayments,x=>x.amount);})();
  const purchaseQty=sum(purchases,x=>x.quantityGrams),usageQty=sum(usages,x=>x.quantityGrams);
  const cashIn=retailRevenue+shopCollected;
  const cashOut=expensePaid+materialCost+sum(advances,x=>x.amount)+sum(workerPays,x=>x.amount);
  const materialRows=data.materials.filter(m=>m.active!==false).map(m=>{const bought=sum(data.materialPurchases.filter(x=>x.materialId===m.id),x=>x.quantityGrams),used=sum(data.materialUsages.filter(x=>x.materialId===m.id),x=>x.quantityGrams);return `<tr><td>${esc(m.name)}</td><td>${(bought/1000).toFixed(3)} كغ</td><td>${(used/1000).toFixed(3)} كغ</td><td>${((bought-used)/1000).toFixed(3)} كغ</td></tr>`;});
  const shopList=[...data.shops].sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ar'));
  const shopsForReport=shopList.length?shopList:[...new Map(ss.map(x=>[x.shopId,{id:x.shopId,name:x.shopName||'محل غير معروف'}])).values()];
  const shopQtyRows=shopsForReport.map(shop=>{const records=ss.filter(x=>String(x.shopId)===String(shop.id));const small=sum(records,x=>x.qty?.small),medium=sum(records,x=>x.qty?.medium),large=sum(records,x=>x.qty?.large);return {name:shop.name||shop.shopName||'—',small,medium,large,total:small+medium+large};});
  const shopQtyGrand={small:sum(shopQtyRows,x=>x.small),medium:sum(shopQtyRows,x=>x.medium),large:sum(shopQtyRows,x=>x.large),total:sum(shopQtyRows,x=>x.total)};
  const shopQtyTable=table(['المحل','خبز صغير','خبز متوسط','خبز كبير','المجموع'],[...shopQtyRows.map(x=>`<tr><td>${esc(x.name)}</td><td>${x.small}</td><td>${x.medium}</td><td>${x.large}</td><td><strong>${x.total}</strong></td></tr>`),`<tr class="report-total-row"><th>مجموع جميع المحلات</th><th>${shopQtyGrand.small}</th><th>${shopQtyGrand.medium}</th><th>${shopQtyGrand.large}</th><th>${shopQtyGrand.total}</th></tr>`]);
  const reportPreset=$('reportPreset').value;
  const shopQtyHeading=reportPreset==='week'?'تقرير الخبز المستلم لكل محل — الأسبوع من الاثنين إلى الأحد':'تفصيل الخبز المستلم حسب المحل خلال الفترة';
  const report=`<div class="report-print-head"><h2>مخبزة تشبورت — تقرير النشاط</h2><p>الفترة: ${esc(start)} إلى ${esc(end)} · تاريخ الإنشاء: ${dateNow()}</p></div>
  <h3>ملخص النشاط</h3><div class="summary report-summary">${metric('كمية الإنتاج',`${productionQty} قطعة`)}${metric('المبيعات العادية',`${money(retailRevenue)} DH`,`${retailQty} قطعة`)}${metric('مبيعات المحلات المسجلة',`${money(shopRevenue)} DH`,`${shopQty} قطعة`)}${metric('مبالغ المحلات المحصلة خلال الفترة',`${money(shopCollected)} DH`)}${metric('المصاريف المسجلة',`${money(expenseValue)} DH`)}${metric('المدفوع من المصاريف خلال الفترة',`${money(expensePaid)} DH`)}${metric('مشتريات المواد',`${money(materialCost)} DH`,`${(purchaseQty/1000).toFixed(3)} كغ`)}${metric('استهلاك المواد',`${(usageQty/1000).toFixed(3)} كغ`)}${metric('أجور مكتسبة حسب الحضور',`${money(earnedByAttendance)} DH`,`${attendance.length} يوم حضور`)}${metric('السلف خلال الفترة',`${money(sum(advances,x=>x.amount))} DH`)}${metric('دفعات أجور خلال الفترة',`${money(sum(workerPays,x=>x.amount))} DH`)}</div>
  <h3>حركة النقد خلال الفترة (مؤشر تقريبي)</h3><div class="summary report-summary">${metric('المتحصلات المسجلة',`${money(cashIn)} DH`,'المبيعات العادية + دفعات المحلات')}${metric('المدفوعات المسجلة',`${money(cashOut)} DH`,'المصاريف المدفوعة + مشتريات المواد + سلف ودفعات الأجور')}${metric('الفرق النقدي المسجل',`${money(cashIn-cashOut)} DH`,'ليس ربحاً صافياً ولا يشمل كل التسويات المحتملة')}</div>
  <h3>الإنتاج حسب الحجم</h3>${table(['الحجم','الكمية'],['small','medium','large'].map((k,i)=>`<tr><td>${['صغير','متوسط','كبير'][i]}</td><td>${sum(prod,x=>x.size===k?x.qty:0)}</td></tr>`))}
  <h3>المبيعات العادية</h3>${table(['التاريخ','الحجم','الكمية','الثمن','المجموع'],retail.sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(({small:'صغير',medium:'متوسط',large:'كبير'})[x.size]||x.size)}</td><td>${Number(x.qty)||0}</td><td>${money(x.price)} DH</td><td>${money(x.total??(x.qty*x.price))} DH</td></tr>`))}
  <h3>${shopQtyHeading}</h3><p>الكميات محسوبة من عمليات تسليم الخبز المسجلة لكل محل خلال الفترة، ولا تعتمد على الدفعات المالية.</p>${shopQtyTable}
  <h3>مبيعات المحلات ودفعاتها</h3>${table(['التاريخ','المحل','المبيعات','المبلغ المؤدى مباشرة'],ss.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.shopName)}</td><td>${money(x.total)} DH</td><td>${money(x.paidImmediately)} DH</td></tr>`))}${table(['التاريخ','المحل','الدفعة'],sp.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.shopName)}</td><td>${money(x.amount)} DH</td></tr>`))}
  <h3>المصاريف ودفعاتها</h3>${table(['التاريخ','النوع','التفاصيل','المبلغ'],ex.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.categoryLabel||x.category)}</td><td>${esc(x.description||'—')}</td><td>${money(x.amount)} DH</td></tr>`))}${table(['تاريخ الدفعة','رقم المصروف','المبلغ'],ep.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.expenseId)}</td><td>${money(x.amount)} DH</td></tr>`))}
  <h3>المخزون حسب المادة (الرصيد الحالي)</h3>${table(['المادة','المشتريات','الاستهلاك','الرصيد'],materialRows)}
  <h3>العمال خلال الفترة</h3>${table(['العامل','أيام الحضور','الأجر المكتسب'],data.workers.map(w=>{const a=attendance.filter(x=>x.workerId===w.id);const earned=a.reduce((s,x)=>{const v=Number(x.wage)||0;if(x.cycle==='weekly')return s+v/7;if(x.cycle==='monthly'){const [y,m]=String(x.date).split('-').map(Number);return s+v/(new Date(y,m,0).getDate()||30);}return s+v;},0);return `<tr><td>${esc(w.name)}</td><td>${a.length}</td><td>${money(earned)} DH</td></tr>`;}))}
  <h3>الأرصدة الحالية (كل الفترات)</h3><div class="summary report-summary">${metric('ديون المحلات الحالية',`${money(currentShopDebt)} DH`)}${metric('المصاريف المتبقية حالياً',`${money(currentExpenseDebt)} DH`)}${metric('رصيد حسابات العمال الحالي',`${money(currentWorkerAccounts)} DH`,'المكتسب الكلي حسب الحضور ناقص السلف والدفعات')}</div>
  <p class="report-footnote">ملاحظة: التقرير يعتمد على السجلات الموجودة على هذا الجهاز. المبيعات المسجلة للمحلات تمثل مبالغ مستحقة، أما الدفعات فتمثل التحصيل. لا يعتبر الفرق النقدي ربحاً صافياً أو قائمة محاسبية معتمدة.</p>`;
  $('reportOutput').innerHTML=report;$('reportOutput').classList.remove('hidden');$('reportPeriodLabel').textContent=`${start} — ${end}`;
 }
 $('reportPreset').addEventListener('change',()=>{if($('reportPreset').value==='custom')return;const r=rangeFor($('reportPreset').value);$('reportStart').value=r.start;$('reportEnd').value=r.end;});
 $('generateReport').addEventListener('click',()=>buildReport().catch(e=>{console.error(e);alert('تعذر إعداد التقرير. تحقق من بيانات التطبيق ثم أعد المحاولة.');}));
 $('printReport').addEventListener('click',()=>{if(!$('reportOutput').innerHTML.trim())return alert('أنشئ التقرير أولاً.');window.print();});
 document.querySelector('.tile[data-panel="reports"]').addEventListener('click',()=>{if(!$('reportOutput').innerHTML.trim())buildReport().catch(console.error);});
 const initial=rangeFor('month');$('reportStart').value=initial.start;$('reportEnd').value=initial.end;
})();
