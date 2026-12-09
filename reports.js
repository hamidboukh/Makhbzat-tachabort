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
 function table(headers,rows){const body=Array.isArray(rows)?rows.join(''):String(rows??'');return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${body.trim()?body:`<tr><td colspan="${headers.length}">لا توجد بيانات خلال هذه الفترة.</td></tr>`}</tbody></table></div>`;}
 function metric(label,value,note=''){return `<div class="card report-metric"><small>${label}</small><div class="value">${value}</div>${note?`<div class="muted">${note}</div>`:''}</div>`;}
 async function buildReport(){
  const start=$('reportStart').value,end=$('reportEnd').value;
  if(!start||!end||start>end){alert('تحقق من تاريخ البداية والنهاية.');return;}
  const names=['production','sales','shopSales','shopPayments','expenses','expensePayments','materials','materialPurchases','materialUsages','stockAdjustments','workers','workerAttendance','workerAdvances','workerPayments','payments','shops'];
  const data={};await Promise.all(names.map(async n=>data[n]=await allRecords(n)));
  const pick=(key)=>data[key].filter(x=>inRange(x.date,start,end));
  const prod=pick('production'),retail=pick('sales'),ss=pick('shopSales'),sp=pick('shopPayments'),ex=pick('expenses'),ep=pick('expensePayments'),purchases=pick('materialPurchases'),usages=pick('materialUsages'),attendance=pick('workerAttendance').filter(x=>x.present),advances=pick('workerAdvances'),workerPays=pick('workerPayments'),unifiedPays=pick('payments');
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
  // حساب الربح حسب تكلفة المواد المستهلكة، وليس قيمة المشتريات أو الدفعات النقدية.
  // هذه هي نفس القاعدة المستعملة في قسم الربح الصافي داخل التطبيق.
  let consumedMaterialCost=0,unpricedUsageGrams=0;
  for(const use of usages){
   const prior=purchases.filter(p=>String(p.materialId)===String(use.materialId)&&p.date<=use.date);
   const boughtGrams=sum(prior,p=>p.quantityGrams);
   const boughtCost=sum(prior,p=>p.totalCost);
   const usedGrams=Number(use.quantityGrams)||0;
   if(boughtGrams>0)consumedMaterialCost+=usedGrams*(boughtCost/boughtGrams);
   else unpricedUsageGrams+=usedGrams;
  }
  const laborCost=earnedByAttendance;
  const totalRevenue=retailRevenue+shopRevenue;
  const totalOperatingCosts=consumedMaterialCost+expenseValue+laborCost;
  const estimatedNetProfit=totalRevenue-totalOperatingCosts;
  const profitMargin=totalRevenue>0?(estimatedNetProfit/totalRevenue)*100:0;

  const currentShopDebt=sum(data.shopSales,x=>x.total)-sum(data.shopPayments,x=>x.amount);
  const currentExpenseDebt=sum(data.expenses,x=>x.amount)-sum(data.expenses,x=>x.initialPaid)-sum(data.expensePayments,x=>x.amount);
  const currentWorkerAccounts=(()=>{const earnedAll=data.workerAttendance.filter(x=>x.present).reduce((s,a)=>{const w=Number(a.wage)||0;if(a.cycle==='weekly')return s+w/7;if(a.cycle==='monthly'){const [y,m]=String(a.date).split('-').map(Number);return s+w/(new Date(y,m,0).getDate()||30);}return s+w;},0);return earnedAll-sum(data.workerAdvances,x=>x.amount)-sum(data.workerPayments,x=>x.amount);})();
  const adjustments=data.stockAdjustments||[];const purchaseQty=sum(purchases,x=>x.quantityGrams),usageQty=sum(usages,x=>x.quantityGrams);
  const cashIn=retailRevenue+shopCollected;
  const cashOut=expensePaid+sum(unifiedPays,x=>x.type==="supplier"?x.amount:0)+sum(advances,x=>x.amount)+sum(workerPays,x=>x.amount);
  const materialRows=data.materials.filter(m=>m.active!==false).map(m=>{const bought=sum(data.materialPurchases.filter(x=>x.materialId===m.id),x=>x.quantityGrams),used=sum(data.materialUsages.filter(x=>x.materialId===m.id),x=>x.quantityGrams),adj=sum(adjustments.filter(x=>x.materialId===m.id),x=>x.deltaGrams);return `<tr><td>${esc(m.name)}</td><td>${(bought/1000).toFixed(3)} كغ</td><td>${(used/1000).toFixed(3)} كغ</td><td>${(adj/1000).toFixed(3)} كغ</td><td>${((bought-used+adj)/1000).toFixed(3)} كغ</td></tr>`;});
  const shopList=[...data.shops].sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ar'));
  const shopsForReport=shopList.length?shopList:[...new Map(ss.map(x=>[x.shopId,{id:x.shopId,name:x.shopName||'محل غير معروف'}])).values()];
  const shopQtyRows=shopsForReport.map(shop=>{const records=ss.filter(x=>String(x.shopId)===String(shop.id));const small=sum(records,x=>x.qty?.small),medium=sum(records,x=>x.qty?.medium),large=sum(records,x=>x.qty?.large);return {name:shop.name||shop.shopName||'—',small,medium,large,total:small+medium+large};});
  const shopQtyGrand={small:sum(shopQtyRows,x=>x.small),medium:sum(shopQtyRows,x=>x.medium),large:sum(shopQtyRows,x=>x.large),total:sum(shopQtyRows,x=>x.total)};
  const shopFinancialRows=shopsForReport.map(shop=>{const records=ss.filter(x=>String(x.shopId)===String(shop.id));const payments=sp.filter(x=>String(x.shopId)===String(shop.id));const charged=sum(records,x=>x.total),collected=sum(payments,x=>x.amount);return {name:shop.name||shop.shopName||'—',charged,collected,balance:sum(data.shopSales.filter(x=>String(x.shopId)===String(shop.id)),x=>x.total)-sum(data.shopPayments.filter(x=>String(x.shopId)===String(shop.id)),x=>x.amount)};});
  const shopFinancialTable=table(['المحل','مبيعات الفترة','دفعات الفترة','الرصيد الحالي المتبقي'],shopFinancialRows.map(x=>`<tr><td>${esc(x.name)}</td><td>${money(x.charged)} DH</td><td>${money(x.collected)} DH</td><td>${money(x.balance)} DH</td></tr>`));
  const shopQtyTable=table(['المحل','خبز صغير','خبز متوسط','خبز كبير','المجموع'],[...shopQtyRows.map(x=>`<tr><td>${esc(x.name)}</td><td>${x.small}</td><td>${x.medium}</td><td>${x.large}</td><td><strong>${x.total}</strong></td></tr>`),`<tr class="report-total-row"><th>مجموع جميع المحلات</th><th>${shopQtyGrand.small}</th><th>${shopQtyGrand.medium}</th><th>${shopQtyGrand.large}</th><th>${shopQtyGrand.total}</th></tr>`]);
  const reportPreset=$('reportPreset').value;
  const shopQtyHeading=reportPreset==='week'?'تقرير الخبز المستلم لكل محل — الأسبوع من الاثنين إلى الأحد':'تفصيل الخبز المستلم حسب المحل خلال الفترة';
  const report=`<div class="report-print-head"><h2>مخبزة تشبورت — تقرير النشاط</h2><p>الفترة: ${esc(start)} إلى ${esc(end)} · تاريخ الإنشاء: ${dateNow()}</p></div>
  <h3>ملخص النشاط</h3><div class="summary report-summary">${metric('كمية الإنتاج',`${productionQty} قطعة`)}${metric('المبيعات العادية',`${money(retailRevenue)} DH`,`${retailQty} قطعة`)}${metric('مبيعات المحلات المسجلة',`${money(shopRevenue)} DH`,`${shopQty} قطعة`)}${metric('مبالغ المحلات المحصلة خلال الفترة',`${money(shopCollected)} DH`)}${metric('المصاريف المسجلة',`${money(expenseValue)} DH`)}${metric('المدفوع من المصاريف خلال الفترة',`${money(expensePaid)} DH`)}${metric('مشتريات المواد',`${money(materialCost)} DH`,`${(purchaseQty/1000).toFixed(3)} كغ`)}${metric('استهلاك المواد',`${(usageQty/1000).toFixed(3)} كغ`)}${metric('أجور مكتسبة حسب الحضور',`${money(earnedByAttendance)} DH`,`${attendance.length} يوم حضور`)}${metric('السلف خلال الفترة',`${money(sum(advances,x=>x.amount))} DH`)}${metric('دفعات أجور خلال الفترة',`${money(sum(workerPays,x=>x.amount))} DH`)}</div>
  <h3>الملخص المالي والربح الصافي التقديري</h3>
  <div class="summary report-summary">
   ${metric('مجموع المداخيل',`${money(totalRevenue)} DH`,'مبيعات الزبائن + مبيعات المحلات المسجلة')}
   ${metric('تكلفة المواد المستهلكة',`${money(consumedMaterialCost)} DH`,'بحسب متوسط سعر الشراء المرجح')}
   ${metric('المصاريف التشغيلية',`${money(expenseValue)} DH`,'قيمة المصاريف المسجلة خلال الفترة')}
   ${metric('الأجور المكتسبة',`${money(laborCost)} DH`,'محسوبة حسب أيام الحضور')}
   ${metric('مجموع التكاليف',`${money(totalOperatingCosts)} DH`)}
   ${metric('هامش الربح',`${money(profitMargin)}%`)}
  </div>
  <div class="card report-metric" style="margin-top:10px;border:1px solid var(--line)">
   <small>الربح الصافي التقديري للفترة</small>
   <div class="value ${estimatedNetProfit<0?'balance':'paid'}">${money(estimatedNetProfit)} DH</div>
  </div>
  ${unpricedUsageGrams?`<p class="balance">تنبيه: ${money(unpricedUsageGrams)} غرام من المواد المستهلكة لم تتوفر لها مشتريات سابقة مسجلة بتاريخ الاستهلاك؛ لذلك لم تدخل تكلفتها في حساب الربح، وقد يكون الربح الظاهر أعلى من الحقيقي.</p>`:''}
  <p class="muted">طريقة الحساب: المداخيل المسجلة للمبيعات ناقص تكلفة المواد المستهلكة والمصاريف المسجلة والأجور المكتسبة حسب الحضور. لا تُخصم دفعات الموردين أو المصاريف أو الأجور مرة ثانية؛ لأنها تسديدات لالتزامات وليست تكاليف جديدة. الربح تقديري ويتأثر باكتمال تسجيل المشتريات والمخزون والمصاريف والحضور.</p>
  <h3>حركة النقد خلال الفترة (مؤشر تقريبي)</h3><div class="summary report-summary">${metric('المتحصلات المسجلة',`${money(cashIn)} DH`,'المبيعات العادية + دفعات المحلات')}${metric('المدفوعات المسجلة',`${money(cashOut)} DH`,'دفعات الموردين + المصاريف المدفوعة + سلف ودفعات الأجور')}${metric('الفرق النقدي المسجل',`${money(cashIn-cashOut)} DH`,'ليس ربحاً صافياً ولا يشمل كل التسويات المحتملة')}</div>
  <h3>الإنتاج حسب الحجم</h3>${table(['الحجم','الكمية'],['small','medium','large'].map((k,i)=>`<tr><td>${['صغير','متوسط','كبير'][i]}</td><td>${sum(prod,x=>x.size===k?x.qty:0)}</td></tr>`))}
  <h3>المبيعات العادية</h3>${table(['التاريخ','الحجم','الكمية','الثمن','المجموع'],retail.sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(({small:'صغير',medium:'متوسط',large:'كبير'})[x.size]||x.size)}</td><td>${Number(x.qty)||0}</td><td>${money(x.price)} DH</td><td>${money(x.total??(x.qty*x.price))} DH</td></tr>`))}
  <h3>${shopQtyHeading}</h3><p>الكميات محسوبة من عمليات تسليم الخبز المسجلة لكل محل خلال الفترة، ولا تعتمد على الدفعات المالية.</p>${shopQtyTable}
  <h3>الحساب المالي لجميع المحلات</h3>${shopFinancialTable}
  <h3>مبيعات المحلات ودفعاتها</h3>${table(['التاريخ','المحل','المبيعات','المبلغ المؤدى مباشرة'],ss.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.shopName)}</td><td>${money(x.total)} DH</td><td>${money(x.paidImmediately)} DH</td></tr>`))}${table(['التاريخ','المحل','الدفعة'],sp.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.shopName)}</td><td>${money(x.amount)} DH</td></tr>`))}
  <h3>المصاريف ودفعاتها</h3>${table(['التاريخ','النوع','التفاصيل','المبلغ'],ex.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.categoryLabel||x.category)}</td><td>${esc(x.description||'—')}</td><td>${money(x.amount)} DH</td></tr>`))}${table(['تاريخ الدفعة','رقم المصروف','المبلغ'],ep.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.expenseId)}</td><td>${money(x.amount)} DH</td></tr>`))}
  <h3>المخزون حسب المادة (الرصيد الحالي)</h3>${table(['المادة','المشتريات','الاستهلاك','التسويات','الرصيد'],materialRows)}
  <h3>العمال خلال الفترة</h3>${table(['العامل','أيام الحضور','الأجر المكتسب'],data.workers.map(w=>{const a=attendance.filter(x=>x.workerId===w.id);const earned=a.reduce((s,x)=>{const v=Number(x.wage)||0;if(x.cycle==='weekly')return s+v/7;if(x.cycle==='monthly'){const [y,m]=String(x.date).split('-').map(Number);return s+v/(new Date(y,m,0).getDate()||30);}return s+v;},0);return `<tr><td>${esc(w.name)}</td><td>${a.length}</td><td>${money(earned)} DH</td></tr>`;}))}
  <h3>الأرصدة الحالية (كل الفترات)</h3><div class="summary report-summary">${metric('ديون المحلات الحالية',`${money(currentShopDebt)} DH`)}${metric('المصاريف المتبقية حالياً',`${money(currentExpenseDebt)} DH`)}${metric('رصيد حسابات العمال الحالي',`${money(currentWorkerAccounts)} DH`,'المكتسب الكلي حسب الحضور ناقص السلف والدفعات')}</div>
  <p class="report-footnote">ملاحظة: التقرير يعتمد على السجلات الموجودة على هذا الجهاز. المبيعات المسجلة للمحلات تمثل مبالغ مستحقة، أما الدفعات فتمثل التحصيل. لا يعتبر الفرق النقدي ربحاً صافياً أو قائمة محاسبية معتمدة.</p>`;
  $('reportOutput').innerHTML=report;$('reportOutput').classList.remove('hidden');$('reportPeriodLabel').textContent=`${start} — ${end}`;
 }

 async function renderShopList(){
  const start=$('reportStart').value,end=$('reportEnd').value;
  const host=$('shopReportList'); if(!host)return;
  if(!start||!end||start>end){host.innerHTML='<p class="muted">حدد فترة صحيحة لعرض المحلات.</p>';return;}
  const [shops,sales]=await Promise.all([allRecords('shops'),allRecords('shopSales')]);
  const inferred=[...new Map(sales.filter(x=>x.shopId!==undefined&&x.shopId!==null).map(x=>[String(x.shopId),{id:x.shopId,name:x.shopName||'محل'}])).values()];
  const list=(shops.length?shops:inferred).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ar'));
  host.innerHTML=list.map(shop=>{
   const rows=sales.filter(x=>String(x.shopId)===String(shop.id)&&inRange(x.date,start,end));
   const qty=sum(rows,x=>sum(Object.values(x.qty||{}),v=>v));
   const total=sum(rows,x=>x.total);
   return `<div class="shop-report-row"><div class="shop-report-info"><strong>${esc(shop.name||shop.shopName||'محل')}</strong><span>${qty} خبزة · ${money(total)} DH</span></div><button type="button" class="secondary shop-one-report" data-shop-id="${esc(shop.id)}">طباعة تقرير</button></div>`;
  }).join('')||'<p class="muted">لا توجد محلات مسجلة.</p>';
 }
 $('shopReportList')?.addEventListener('click',async e=>{
  const btn=e.target.closest('.shop-one-report');if(!btn)return;
  $('shopReportSelect').value=btn.dataset.shopId;
  try{await renderShopReport();document.body.classList.add('print-shop-report');window.print();}
  catch(err){console.error(err);alert('تعذر إعداد تقرير المحل.');}
 });
 async function renderShopReport(){
  const start=$('reportStart').value,end=$('reportEnd').value,shopId=$('shopReportSelect').value;
  if(!start||!end||start>end){alert('تحقق من الفترة.');return;}
  const [storedShops,sales,payments]=await Promise.all([allRecords('shops'),allRecords('shopSales'),allRecords('shopPayments')]);
  // احتياطياً: إذا كانت قائمة المحلات الرئيسية فارغة أو لم تُحمّل بعد، استخرج أسماء المحلات من سجلات التسليم والدفعات.
  const inferred=[...new Map([...sales,...payments].filter(x=>x.shopId!==undefined&&x.shopId!==null).map(x=>[String(x.shopId),{id:x.shopId,name:x.shopName||'محل'}])).values()];
  const shops=storedShops.length?storedShops:inferred;
  const selected=shopId?shops.filter(x=>String(x.id)===String(shopId)):shops;
  if(!selected.length){alert('لم يتم العثور على محلات. تحقق من تسجيل المحلات في قسم أصحاب المحلات.');return;}
  const docs=selected.map(shop=>{
   const ss=sales.filter(x=>String(x.shopId)===String(shop.id)&&inRange(x.date,start,end));
   const ps=payments.filter(x=>String(x.shopId)===String(shop.id)&&inRange(x.date,start,end));
   const qty={small:sum(ss,x=>x.qty?.small),medium:sum(ss,x=>x.qty?.medium),large:sum(ss,x=>x.qty?.large)};
   const amount=sum(ss,x=>x.total),paid=sum(ps,x=>x.amount);
   const allDue=sum(sales.filter(x=>String(x.shopId)===String(shop.id)),x=>x.total)-sum(payments.filter(x=>String(x.shopId)===String(shop.id)),x=>x.amount);
   const rows=ss.sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(x=>`<tr><td>${esc(x.date)}</td><td>${x.qty?.small||0}</td><td>${x.qty?.medium||0}</td><td>${x.qty?.large||0}</td><td>${money(x.prices?.small)} / ${money(x.prices?.medium)} / ${money(x.prices?.large)} DH</td><td><strong>${money(x.total)} DH</strong></td></tr>`).join('');
   const previousBalance=allDue-amount+paid;
   const payable=allDue;
   return `<section class="shop-pdf-page"><div class="report-print-head"><div class="bakery-mark">🥖 مخبزة تشبورت</div><h2>كشف حساب المحل</h2><h3>${esc(shop.name)}</h3><p>الفترة: ${esc(start)} إلى ${esc(end)} · تاريخ الإصدار: ${dateNow()}</p></div><div class="summary report-summary">${metric('الخبز الصغير',qty.small)}${metric('الخبز المتوسط',qty.medium)}${metric('الخبز الكبير',qty.large)}${metric('إجمالي الخبز',qty.small+qty.medium+qty.large)}${metric('قيمة تسليمات الفترة',money(amount)+' DH')}${metric('الدفعات خلال الفترة',money(paid)+' DH')}</div><h3>تفاصيل الخبز المستلم يوماً بيوم</h3>${table(['التاريخ','صغير','متوسط','كبير','الأسعار (صغير/متوسط/كبير)','مجموع اليوم'],rows?rows:[`<tr><td colspan="6">لا توجد عمليات خلال الفترة.</td></tr>`])}<h3>الدفعات خلال الفترة</h3>${table(['التاريخ','المبلغ','طريقة الأداء'],ps.sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(x=>`<tr><td>${esc(x.date)}</td><td>${money(x.amount)} DH</td><td>${esc(x.method||'—')}</td></tr>`))}<div class="shop-final-balance"><div class="balance-lines"><div><span>الرصيد السابق قبل الفترة</span><strong>${money(previousBalance)} DH</strong></div><div><span>قيمة تسليمات الفترة</span><strong>${money(amount)} DH</strong></div><div><span>الأداءات خلال الفترة</span><strong>− ${money(paid)} DH</strong></div></div><div class="payable-box"><small>المبلغ المتبقي الذي سيؤديه صاحب المحل</small><strong>${money(payable)} DH</strong></div></div><p class="report-footnote">الرصيد النهائي محسوب من مجموع تسليمات المحل ودفعاته المسجلة في التطبيق حتى تاريخ التقرير.</p></section>`;
  });
  $('shopReportOutput').innerHTML=docs.join('<div class="page-break"></div>');$('shopReportOutput').classList.remove('hidden');
 }
 $('generateShopReport').addEventListener('click',async()=>{try{await populateShopReportSelect();await renderShopReport();}catch(e){console.error(e);alert('تعذر إعداد تقرير المحل.');}});
 $('printShopReport').addEventListener('click',()=>{
  if(!$('shopReportOutput').innerHTML.trim())return alert('أنشئ تقرير المحل أولاً.');
  const all=$('shopReportSelect').value==='';
  const pages=$('shopReportOutput').querySelectorAll('.shop-pdf-page');
  if(all&&pages.length>1){alert('لطباعة ملف مستقل لكل محل، اختر المحل ثم اطبع تقريره.');return;}
  // تفعيل نمط طباعة تقرير المحل؛ CSS يخفي بقية الصفحة ويُظهر هذا التقرير فقط.
  document.body.classList.add('print-shop-report');
  window.print();
});
window.addEventListener('afterprint',()=>document.body.classList.remove('print-shop-report'));
 $('printAllShopReports').addEventListener('click',async()=>{if(!$('shopReportSelect').value){await renderShopReport();alert('تم إعداد صفحات جميع المحلات. من نافذة الطباعة اختر حفظ PDF؛ وللحصول على ملفات مستقلة، اختر كل محل على حدة واطبع تقريره.');}else{alert('اختر "جميع المحلات" أولاً.');}});
 async function populateShopReportSelect(){
  const sel=$('shopReportSelect');if(!sel)return;
  const previous=sel.value;
  const [shops,sales,payments]=await Promise.all([allRecords('shops'),allRecords('shopSales'),allRecords('shopPayments')]);
  const inferred=[...new Map([...sales,...payments].filter(x=>x.shopId!==undefined&&x.shopId!==null).map(x=>[String(x.shopId),{id:x.shopId,name:x.shopName||'محل'}])).values()];
  const list=shops.length?shops:inferred;
  sel.innerHTML='<option value="">— جميع المحلات —</option>'+list.map(x=>`<option value="${x.id}">${esc(x.name||x.shopName||('محل '+x.id))}</option>`).join('');
  if(previous&&list.some(x=>String(x.id)===String(previous)))sel.value=previous;
 }
 document.querySelector('.tile[data-panel="reports"]').addEventListener('click',()=>{populateShopReportSelect().catch(e=>{console.error(e);alert('تعذر تحميل قائمة المحلات.');});renderShopList().catch(console.error);});

 $('reportPreset').addEventListener('change',()=>{if($('reportPreset').value==='custom')return;const r=rangeFor($('reportPreset').value);$('reportStart').value=r.start;$('reportEnd').value=r.end;renderShopList().catch(console.error);});
 $('reportStart').addEventListener('change',()=>renderShopList().catch(console.error));
 $('reportEnd').addEventListener('change',()=>renderShopList().catch(console.error));
 $('generateReport').addEventListener('click',()=>buildReport().catch(e=>{console.error(e);alert('تعذر إعداد التقرير. تحقق من بيانات التطبيق ثم أعد المحاولة.');}));
 $('printReport').addEventListener('click',()=>{if(!$('reportOutput').innerHTML.trim())return alert('أنشئ التقرير أولاً.');window.print();});
 document.querySelector('.tile[data-panel="reports"]').addEventListener('click',()=>{if(!$('reportOutput').innerHTML.trim())buildReport().catch(console.error);});
 const initial=rangeFor('month');$('reportStart').value=initial.start;$('reportEnd').value=initial.end;populateShopReportSelect().catch(console.error);renderShopList().catch(console.error);
})();
