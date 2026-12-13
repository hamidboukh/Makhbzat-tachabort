// إدارة التعديل والحذف لجميع سجلات المخبزة مع حماية الروابط والحسابات.
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let busy = false;
  const sizes = ["صغير", "متوسط", "كبير"];
  const select = (label, value, options) => ({label,value,type:"select",options});
  const text = (label,value,extra={}) => ({label,value,type:"text",...extra});
  const number = (label,value,extra={}) => ({label,value,type:"number",...extra});
  const date = (label,value) => ({label,value,type:"date"});

  function fieldsFor(store,r){
    switch(store){
      case "shops": return [text("اسم المحل",r.name),text("الهاتف",r.phone),text("العنوان",r.address),select("دورية التسديد",r.cycle,[['daily','يومي'],['weekly','أسبوعي'],['monthly','شهري']])];
      case "shopSales": return [date("التاريخ",r.date),number("كمية الخبز الصغير",r.qty?.small,{min:0,step:1}),number("كمية الخبز المتوسط",r.qty?.medium,{min:0,step:1}),number("كمية الخبز الكبير",r.qty?.large,{min:0,step:1}),number("ثمن الصغير (DH)",r.prices?.small,{min:0,step:.01}),number("ثمن المتوسط (DH)",r.prices?.medium,{min:0,step:.01}),number("ثمن الكبير (DH)",r.prices?.large,{min:0,step:.01}),text("ملاحظة",r.note)];
      case "shopPayments": return [date("تاريخ الدفع",r.date),number("المبلغ",r.amount,{min:.01,step:.01}),select("طريقة الدفع",r.method,[['cash','نقداً'],['transfer','تحويل بنكي'],['other','أخرى']]),text("ملاحظة",r.note)];
      case "materials": return [text("اسم المادة",r.name),number("السعر المرجعي للكيلوغرام (DH)",r.defaultPricePerKg,{min:0,step:.01}),number("الرصيد الصحيح الحالي (kg)",r._currentStockKg,{min:0,step:"any"}),date("تاريخ التسوية",r._adjustDate),text("سبب تعديل الرصيد (إلزامي عند تغيير الكمية)",r._adjustReason)];
      case "stockAdjustments": return [date("تاريخ التصحيح",r.date),number("فرق الكمية بالغرام (السالب للخصم)",r.deltaGrams,{step:"any"}),text("سبب التصحيح",r.reason)];
      case "materialPurchases": return [date("تاريخ الشراء",r.date),select("طريقة الشراء",r.mode,[['package','بالعبوة'],['bulk','بالكمية الإجمالية']]),number("عدد العبوات",r.packageCount,{min:1,step:1}),number("وزن العبوة",r.packageWeight,{min:.001,step:"any"}),select("وحدة وزن العبوة",r.packageUnit,[['kg','كيلوغرام'],['g','غرام']]),number("ثمن العبوة",r.packagePrice,{min:0,step:.01}),number("الكمية الإجمالية",r.bulkQuantity,{min:.001,step:"any"}),select("وحدة الكمية",r.bulkUnit,[['kg','كيلوغرام'],['g','غرام']]),number("الثمن الإجمالي",r.bulkPrice,{min:0,step:.01})];
      case "materialUsages": return [date("التاريخ",r.date),number("الكمية",r.enteredQuantity,{min:.001,step:"any"}),select("الوحدة",r.unit,[['kg','كيلوغرام'],['g','غرام']]),text("ملاحظة",r.note)];
      case "expenses": return [date("التاريخ",r.date),select("نوع المصروف",r.category,[['electricity','الكهرباء'],['water','الماء'],['gas','الغاز'],['maintenance','الصيانة'],['transport','النقل'],['repairs','الإصلاحات'],['other','مصاريف أخرى']]),text("التفاصيل",r.description),number("المبلغ الإجمالي",r.amount,{min:.01,step:.01}),number("المدفوع عند التسجيل",r.initialPaid,{min:0,step:.01})];
      case "expensePayments": return [date("تاريخ الدفعة",r.date),number("المبلغ",r.amount,{min:.01,step:.01}),text("ملاحظة",r.note)];
      case "workers": return [text("اسم العامل",r.name),select("دورية الأجر",r.cycle,[['daily','يومي'],['weekly','أسبوعي'],['monthly','شهري']]),number("الأجر المتفق عليه",r.wage,{min:.01,step:.01})];
      case "workerAttendance": return [date("تاريخ الحضور",r.date),select("دورية الأجر المسجلة",r.cycle,[['daily','يومي'],['weekly','أسبوعي'],['monthly','شهري']]),number("الأجر المعتمد لهذا اليوم",r.wage,{min:.01,step:.01})];
      case "workerAdvances": case "workerPayments": return [date("التاريخ",r.date),number("المبلغ",r.amount,{min:.01,step:.01}),text("ملاحظة",r.note)];
      case "settings": return [number("سعر الصغير للزبون العادي",r.retail?.small,{min:0,step:.01}),number("سعر المتوسط للزبون العادي",r.retail?.medium,{min:0,step:.01}),number("سعر الكبير للزبون العادي",r.retail?.large,{min:0,step:.01}),number("سعر الصغير للمحلات",r.wholesale?.small,{min:0,step:.01}),number("سعر المتوسط للمحلات",r.wholesale?.medium,{min:0,step:.01}),number("سعر الكبير للمحلات",r.wholesale?.large,{min:0,step:.01})];
      default:return [];
    }
  }
  function fieldHTML(f,i){
    const common=`data-edit-field="${i}"`;
    if(f.type==="select") return `<label>${esc(f.label)}<select ${common}>${f.options.map(([v,l])=>`<option value="${esc(v)}" ${v===f.value?'selected':''}>${esc(l)}</option>`).join("")}</select></label>`;
    return `<label>${esc(f.label)}<input ${common} type="${f.type}" value="${esc(f.value??"")}" ${f.type==='number'?`min="${f.min??0}" step="${f.step??'any'}"`:''}></label>`;
  }
  function ensureModal(){
    if($("universalCrudModal"))return;
    document.body.insertAdjacentHTML("beforeend",`<div id="universalCrudModal" class="crud-modal hidden"><div class="crud-dialog"><div class="row"><h3 id="crudModalTitle">تعديل السجل</h3><button class="secondary" type="button" id="crudModalClose">إغلاق</button></div><div id="crudModalFields" class="history-edit-grid"></div><div class="history-actions"><button class="primary" type="button" id="crudModalSave">حفظ التعديل</button><button class="secondary" type="button" id="crudModalCancel">إلغاء</button></div></div></div>`);
    $("crudModalClose").onclick=closeModal;$("crudModalCancel").onclick=closeModal;$("crudModalSave").onclick=saveModal;
  }
  let current=null;
  function closeModal(){ $("universalCrudModal")?.classList.add("hidden"); current=null; }
  async function editRecord(store,id){
    const r=await getRecord(store,id);if(!r)return alert("لم يتم العثور على السجل.");
    if(store==="materials"){
      const [purchases,usages,adjustments]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages"),allRecords("stockAdjustments")]);
      const bought=purchases.filter(x=>Number(x.materialId)===Number(id)).reduce((v,x)=>v+Number(x.quantityGrams||0),0);
      const used=usages.filter(x=>Number(x.materialId)===Number(id)).reduce((v,x)=>v+Number(x.quantityGrams||0),0);
      const adjusted=adjustments.filter(x=>Number(x.materialId)===Number(id)).reduce((v,x)=>v+Number(x.deltaGrams||0),0);
      r._currentStockKg=Math.max(0,(bought-used+adjusted)/1000);r._adjustDate=new Date().toISOString().slice(0,10);r._adjustReason="";
    }
    const fs=fieldsFor(store,r);if(!fs.length)return alert("لا تتوفر حقول تعديل لهذا السجل.");
    ensureModal();current={store,id,record:r,fields:fs};
    $("crudModalTitle").textContent="تعديل: "+({shops:"صاحب محل",shopSales:"بيع محل",shopPayments:"دفعة محل",materials:"مادة أولية",materialPurchases:"شراء مادة",materialUsages:"استهلاك مادة",stockAdjustments:"تصحيح مخزون",expenses:"مصروف",expensePayments:"دفعة مصروف",workers:"عامل",workerAttendance:"حضور عامل",workerAdvances:"سلفة عامل",workerPayments:"دفعة أجر",settings:"الأسعار"}[store]||"السجل");
    $("crudModalFields").innerHTML=fs.map(fieldHTML).join("");$("universalCrudModal").classList.remove("hidden");
  }
  async function saveModal(){
    if(!current||busy)return;busy=true;const btn=$("crudModalSave");btn.disabled=true;
    try{
      const {store,id,record:r,fields:fs}=current;const values=fs.map((f,i)=>$("crudModalFields").querySelector(`[data-edit-field="${i}"]`).value);
      const val=(i)=>values[i];let u={...r};
      const n=(i)=>Number(val(i));
      const requireDate=(i)=>{if(!val(i))throw Error("أدخل التاريخ بشكل صحيح.");};
      const requireAmount=(x,min=0)=>{if(!Number.isFinite(x)||x<min)throw Error("تحقق من الكميات والمبالغ المدخلة.");};
      if(store==="shops"){u.name=val(0).trim();if(!u.name)throw Error("اسم المحل مطلوب.");u.phone=val(1).trim();u.address=val(2).trim();u.cycle=val(3);}
      if(store==="shopSales"){
        requireDate(0);u.date=val(0);u.qty={small:n(1),medium:n(2),large:n(3)};if(Object.values(u.qty).some(x=>!Number.isInteger(x)||x<0)||Object.values(u.qty).every(x=>x===0))throw Error("أدخل كميات صحيحة، ويجب أن تكون كمية واحدة على الأقل أكبر من صفر.");u.prices={small:n(4),medium:n(5),large:n(6)};if(Object.values(u.prices).some(x=>!Number.isFinite(x)||x<0))throw Error("تحقق من أسعار الخبز.");u.note=val(7).trim();u.total=Object.entries(u.qty).reduce((sum,[k,q])=>sum+q*(Number(u.prices?.[k])||0),0);if(Number(r.paidImmediately||0)>u.total)throw Error("لا يمكن تخفيض قيمة البيع إلى أقل من الدفعة المباشرة المسجلة.");const [allSales,allPayments]=await Promise.all([allRecords("shopSales"),allRecords("shopPayments")]);const newTotal=allSales.filter(x=>x.shopId===r.shopId&&x.id!==id).reduce((sum,x)=>sum+Number(x.total||0),0)+u.total;const paidTotal=allPayments.filter(x=>x.shopId===r.shopId).reduce((sum,x)=>sum+Number(x.amount||0),0);if(paidTotal>newTotal+.0001)throw Error("لا يمكن تخفيض البيع لأن مجموع الدفعات سيصبح أكبر من إجمالي المبيعات للمحل.");
      }
      if(store==="shopPayments"){requireDate(0);u.date=val(0);u.amount=n(1);requireAmount(u.amount,.01);u.method=val(2);u.note=val(3).trim();const sales=await allRecords("shopSales"),payments=await allRecords("shopPayments");const due=sales.filter(x=>x.shopId===r.shopId).reduce((s,x)=>s+Number(x.total||0),0)-payments.filter(x=>x.shopId===r.shopId&&x.id!==id).reduce((s,x)=>s+Number(x.amount||0),0);if(u.amount>due+.0001)throw Error("المبلغ أكبر من الدين المتبقي بعد استبعاد هذه الدفعة.");}
      let materialStockAdjustment=null;
      if(store==="materials"){
        u.name=val(0).trim();if(!u.name)throw Error("اسم المادة مطلوب.");
        const price=n(1),targetKg=n(2);requireAmount(price,0);requireAmount(targetKg,0);
        const all=await allRecords("materials");if(all.some(x=>x.id!==id&&String(x.name||"").trim().toLowerCase()===u.name.toLowerCase()))throw Error("هذه المادة موجودة من قبل.");
        const [purchases,usages,adjustments]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages"),allRecords("stockAdjustments")]);
        const bought=purchases.filter(x=>Number(x.materialId)===Number(id)).reduce((v,x)=>v+Number(x.quantityGrams||0),0);
        const used=usages.filter(x=>Number(x.materialId)===Number(id)).reduce((v,x)=>v+Number(x.quantityGrams||0),0);
        const adjusted=adjustments.filter(x=>Number(x.materialId)===Number(id)).reduce((v,x)=>v+Number(x.deltaGrams||0),0);
        const currentGrams=bought-used+adjusted,targetGrams=targetKg*1000,delta=targetGrams-currentGrams;
        if(Math.abs(delta)>.0001){
          const adjustDate=val(3),reason=val(4).trim();
          if(!adjustDate||!reason)throw Error("أدخل تاريخاً وسبباً لتصحيح كمية المخزون.");
          if(targetGrams<0)throw Error("الرصيد الجديد لا يمكن أن يكون سالباً.");
          materialStockAdjustment={materialId:id,materialName:u.name,date:adjustDate,deltaGrams:delta,reason,createdAt:new Date().toISOString(),source:"material-editor"};
        }
        const history=Array.isArray(r.editHistory)?[...r.editHistory]:[];
        if(String(r.name||"")!==u.name)history.push({date:new Date().toISOString(),field:"name",oldValue:r.name||"",newValue:u.name});
        if(Number(r.defaultPricePerKg||0)!==price)history.push({date:new Date().toISOString(),field:"defaultPricePerKg",oldValue:Number(r.defaultPricePerKg||0),newValue:price});
        u.defaultPricePerKg=price;u.editHistory=history;
        delete u._currentStockKg;delete u._adjustDate;delete u._adjustReason;
      }
      if(store==="materialPurchases"){
        requireDate(0);u.date=val(0);u.mode=val(1);if(u.mode==="package"){const count=n(2),weight=n(3),price=n(5);if(!Number.isInteger(count)||count<=0||weight<=0||price<0||!Number.isFinite(weight+price))throw Error("تحقق من عدد العبوات والوزن والثمن.");u.packageCount=count;u.packageWeight=weight;u.packageUnit=val(4);u.packagePrice=price;u.quantityGrams=count*weight*(u.packageUnit==="kg"?1000:1);u.totalCost=count*price;}else{const q=n(6),price=n(8);if(q<=0||price<0||!Number.isFinite(q+price))throw Error("تحقق من الكمية والثمن.");u.bulkQuantity=q;u.bulkUnit=val(7);u.quantityGrams=q*(u.bulkUnit==="kg"?1000:1);u.totalCost=price;}
        const [usages,purchases,adjustments]=await Promise.all([allRecords("materialUsages"),allRecords("materialPurchases"),allRecords("stockAdjustments")]);const adjusted=adjustments.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.deltaGrams||0),0);const bought=purchases.filter(x=>x.materialId===r.materialId&&x.id!==id).reduce((s,x)=>s+x.quantityGrams,0)+u.quantityGrams;const used=usages.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+x.quantityGrams,0);if(bought+adjusted<used-.0001)throw Error("لا يمكن تقليل المشتريات إلى أقل من الكمية المستهلكة بالفعل بعد احتساب تسويات المخزون.");
        const linked=(await allRecords("paymentObligations")).find(x=>x.sourcePurchaseId===id);if(linked){const [obs,pays]=await Promise.all([allRecords("paymentObligations"),allRecords("payments")]);const due=obs.filter(x=>x.itemId===linked.itemId&&x.id!==linked.id).reduce((s,x)=>s+Number(x.amount||0),0)+u.totalCost;const paid=pays.filter(x=>x.itemId===linked.itemId).reduce((s,x)=>s+Number(x.amount||0),0);if(paid>due+.0001)throw Error("لا يمكن تخفيض قيمة الشراء لأن دفعات المورد ستتجاوز مجموع مستحقاته.");}
      }
      if(store==="materialUsages"){requireDate(0);u.date=val(0);const q=n(1);requireAmount(q,.000001);u.enteredQuantity=q;u.unit=val(2);u.note=val(3).trim();u.quantityGrams=q*(u.unit==="kg"?1000:1);const [purchases,usages,adjustments]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages"),allRecords("stockAdjustments")]);const adjusted=adjustments.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.deltaGrams||0),0);const bought=purchases.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+x.quantityGrams,0),other=usages.filter(x=>x.materialId===r.materialId&&x.id!==id).reduce((s,x)=>s+x.quantityGrams,0);if(other+u.quantityGrams>bought+adjusted+.0001)throw Error("الكمية تتجاوز المخزون المتاح.");}
      if(store==="stockAdjustments"){requireDate(0);u.date=val(0);u.deltaGrams=n(1);if(!Number.isFinite(u.deltaGrams)||Math.abs(u.deltaGrams)<.000001)throw Error("أدخل فرق كمية غير صفري.");u.reason=val(2).trim();if(!u.reason)throw Error("سبب التصحيح مطلوب.");const [purchases,usages,adjustments]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages"),allRecords("stockAdjustments")]);const base=purchases.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.quantityGrams||0),0)-usages.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.quantityGrams||0),0)+adjustments.filter(x=>x.materialId===r.materialId&&x.id!==id).reduce((s,x)=>s+Number(x.deltaGrams||0),0);if(base+u.deltaGrams<-.0001)throw Error("لا يمكن أن يصبح رصيد المخزون سالباً.");}
      if(store==="expenses"){requireDate(0);u.date=val(0);u.category=val(1);u.categoryLabel=(r.paymentItemId&&u.category==="other")?r.categoryLabel:({electricity:"الكهرباء",water:"الماء",gas:"الغاز",maintenance:"الصيانة",transport:"النقل",repairs:"الإصلاحات",other:"مصاريف أخرى"})[u.category];u.description=val(2).trim();u.amount=n(3);u.initialPaid=n(4);requireAmount(u.amount,.01);requireAmount(u.initialPaid,0);const ps=await allRecords("expensePayments"),extra=ps.filter(x=>x.expenseId===id).reduce((s,x)=>s+x.amount,0);if(u.initialPaid+extra>u.amount+.0001)throw Error("المدفوع المسجل يتجاوز المبلغ الإجمالي الجديد.");}
      if(store==="expensePayments"){requireDate(0);u.date=val(0);u.amount=n(1);requireAmount(u.amount,.01);u.note=val(2).trim();const expenses=await allRecords("expenses"),payments=await allRecords("expensePayments"),expense=expenses.find(x=>x.id===r.expenseId);const others=payments.filter(x=>x.expenseId===r.expenseId&&x.id!==id).reduce((s,x)=>s+x.amount,0);if(!expense||Number(expense.initialPaid||0)+others+u.amount>expense.amount+.0001)throw Error("الدفعات تتجاوز المبلغ المتبقي للمصروف.");}
      if(store==="workers"){u.name=val(0).trim();if(!u.name)throw Error("اسم العامل مطلوب.");u.cycle=val(1);u.wage=n(2);requireAmount(u.wage,.01);}
      if(store==="workerAttendance"){requireDate(0);u.date=val(0);u.cycle=val(1);u.wage=n(2);requireAmount(u.wage,.01);const all=await allRecords("workerAttendance");if(all.some(x=>x.id!==id&&x.workerId===r.workerId&&x.date===u.date))throw Error("يوجد حضور مسجل لهذا العامل في التاريخ نفسه.");}
      if(store==="workerAdvances"||store==="workerPayments"){requireDate(0);u.date=val(0);u.amount=n(1);requireAmount(u.amount,.01);u.note=val(2).trim();}
      if(store==="settings"){const vals=values.map(Number);if(vals.some(x=>!Number.isFinite(x)||x<0))throw Error("تحقق من الأسعار.");u.retail={small:vals[0],medium:vals[1],large:vals[2]};u.wholesale={small:vals[3],medium:vals[4],large:vals[5]};u.updatedAt=new Date().toISOString();}
      u.updatedAt=new Date().toISOString();await putRecord(store,u);
      if(store==="materials"&&materialStockAdjustment)await addRecord("stockAdjustments",materialStockAdjustment);
      if(store==="expenses"&&r.paymentObligationId){const o=await getRecord("paymentObligations",r.paymentObligationId);if(o)await putRecord("paymentObligations",{...o,date:u.date,amount:u.amount,note:u.description||o.note});}
      if(store==="materialPurchases"){const os=await allRecords("paymentObligations"),o=os.find(x=>x.sourcePurchaseId===id);if(o)await putRecord("paymentObligations",{...o,date:u.date,amount:u.totalCost,note:"شراء "+(u.materialName||"مادة أولية")});}
      if(store==="expensePayments"&&r.unifiedPaymentId){const p=await getRecord("payments",r.unifiedPaymentId);if(p)await putRecord("payments",{...p,date:u.date,amount:u.amount,note:u.note,updatedAt:new Date().toISOString()});}
      if(store==="workerPayments"&&r.unifiedPayment){const ps=await allRecords("payments"),p=ps.find(x=>x.workerPaymentId===id);if(p)await putRecord("payments",{...p,date:u.date,amount:u.amount,note:u.note,updatedAt:new Date().toISOString()});}
      closeModal();await refreshEverything();alert("تم حفظ التعديل بنجاح.");
    }catch(e){alert(e.message||"تعذر حفظ التعديل.");}
    finally{busy=false;if($("crudModalSave"))$("crudModalSave").disabled=false;}
  }
  async function removeRecord(store,id){
    const r=await getRecord(store,id);if(!r)return;
    const related=async(s,fn)=> (await allRecords(s)).some(fn);
    if(store==="shops"&&(await related("shopSales",x=>x.shopId===id)||await related("shopPayments",x=>x.shopId===id)))return alert("لا يمكن حذف المحل لوجود مبيعات أو دفعات مرتبطة به. يمكنك تعديل بياناته بدلاً من ذلك.");
    if(store==="materials"&&(await related("materialPurchases",x=>x.materialId===id)||await related("materialUsages",x=>x.materialId===id)||await related("stockAdjustments",x=>x.materialId===id)))return alert("لا يمكن حذف المادة لوجود مشتريات أو استهلاك أو تسويات مخزون مرتبطة بها.");
    if(store==="workers"&&(await related("workerAttendance",x=>x.workerId===id)||await related("workerAdvances",x=>x.workerId===id)||await related("workerPayments",x=>x.workerId===id)))return alert("لا يمكن حذف العامل لوجود حضور أو سلف أو دفعات مرتبطة به.");
    if(store==="expenses"&&await related("expensePayments",x=>x.expenseId===id))return alert("لا يمكن حذف المصروف لوجود دفعات مرتبطة به. احذف الدفعات أولاً إذا كنت متأكداً.");
    if(store==="shopSales"){
      if(Number(r.paidImmediately||0)>0)return alert("لا يمكن حذف عملية بيع لها دفعة مباشرة؛ حتى لا تبقى الدفعة دون مرجع. يمكنك تعديل العملية.");
      const [sales,payments]=await Promise.all([allRecords("shopSales"),allRecords("shopPayments")]);const remainingSales=sales.filter(x=>x.shopId===r.shopId&&x.id!==id).reduce((s,x)=>s+Number(x.total||0),0);const paid=payments.filter(x=>x.shopId===r.shopId).reduce((s,x)=>s+Number(x.amount||0),0);if(paid>remainingSales+.0001)return alert("لا يمكن حذف عملية البيع لأنها ستجعل مجموع الدفعات أكبر من إجمالي المبيعات المسجلة لهذا المحل.");
    }
    if(store==="materialPurchases"){
      const linkedObligations=(await allRecords("paymentObligations")).filter(x=>x.sourcePurchaseId===id);
      if(linkedObligations.length){const allPayments=await allRecords("payments");const itemId=linkedObligations[0].itemId;const allObligations=await allRecords("paymentObligations");const remainingDue=allObligations.filter(x=>x.itemId===itemId&&x.id!==linkedObligations[0].id).reduce((s,x)=>s+Number(x.amount||0),0);const paid=allPayments.filter(x=>x.itemId===itemId).reduce((s,x)=>s+Number(x.amount||0),0);if(paid>remainingDue+.0001)return alert("لا يمكن حذف هذه المشتريات لأن دفعات المورد المسجلة ستتجاوز مستحقاته المتبقية.");}
      const [purchases,usages,adjustments]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages"),allRecords("stockAdjustments")]);const adjusted=adjustments.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.deltaGrams||0),0);const remaining=purchases.filter(x=>x.materialId===r.materialId&&x.id!==id).reduce((s,x)=>s+Number(x.quantityGrams||0),0);const used=usages.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.quantityGrams||0),0);if(remaining+adjusted<used-.0001)return alert("لا يمكن حذف هذه المشتريات لأنها ستجعل الاستهلاك أكبر من المخزون المتاح بعد التسويات.");
    }
    if(store==="stockAdjustments"){
      const [purchases,usages,adjustments]=await Promise.all([allRecords("materialPurchases"),allRecords("materialUsages"),allRecords("stockAdjustments")]);
      const balance=purchases.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.quantityGrams||0),0)-usages.filter(x=>x.materialId===r.materialId).reduce((s,x)=>s+Number(x.quantityGrams||0),0)+adjustments.filter(x=>x.materialId===r.materialId&&x.id!==id).reduce((s,x)=>s+Number(x.deltaGrams||0),0);
      if(balance<-.0001)return alert("لا يمكن حذف هذا التصحيح لأنه سيجعل رصيد المخزون سالباً.");
    }
    if(!confirm("هل تريد حذف هذا السجل نهائياً؟ لا يمكن التراجع عن الحذف."))return;
    await deleteRecord(store,id);
    if(store==="expenses"&&r.paymentObligationId)await deleteRecord("paymentObligations",r.paymentObligationId);
    if(store==="materialPurchases"){const os=await allRecords("paymentObligations");for(const o of os.filter(x=>x.sourcePurchaseId===id))await deleteRecord("paymentObligations",o.id);}
    if(store==="expensePayments"&&r.unifiedPaymentId)await deleteRecord("payments",r.unifiedPaymentId);
    if(store==="workerPayments"&&r.unifiedPayment){const ps=await allRecords("payments"),p=ps.find(x=>x.workerPaymentId===id);if(p)await deleteRecord("payments",p.id);}
    await refreshEverything();
  }
  async function refreshEverything(){
    if(typeof refresh==="function")await refresh();
    if(typeof refreshShops==="function")await refreshShops();
    if(typeof refreshMaterials==="function")await refreshMaterials();
    if(typeof refreshExpenses==="function")await refreshExpenses();
    if(typeof refreshWorkers==="function")await refreshWorkers();
    if(typeof refreshPayments==="function")await refreshPayments();
    if(typeof loadPrices==="function")await loadPrices();else if(typeof refreshSettingsHistory==="function")await refreshSettingsHistory();
    if($('shopLedger')&&!$('shopLedger').classList.contains('hidden')){const sid=Number($('shopLedger').dataset.shopId);if(sid&&typeof showLedger==='function')await showLedger(sid);}
    if($('workerLedger')&&!$('workerLedger').classList.contains('hidden')){const wid=Number($('workerLedger').dataset.workerId);if(wid&&typeof showWorkerLedger==='function')await showWorkerLedger(wid);}
    if($('expenseLedger')&&!$('expenseLedger').classList.contains('hidden')){const eid=Number($('expenseLedger').dataset.expenseId);if(eid&&typeof showExpenseLedger==='function')await showExpenseLedger(eid);}
    document.dispatchEvent(new Event("data-updated"));
  }
  document.addEventListener("click",async e=>{
    const b=e.target.closest("[data-crud-store][data-crud-id]");if(!b||busy)return;
    const store=b.dataset.crudStore,id=Number(b.dataset.crudId);if(!store||!Number.isFinite(id))return;
    e.preventDefault();
    if(b.hasAttribute("data-crud-edit")){await editRecord(store,id);return;}
    if(b.hasAttribute("data-crud-delete")){busy=true;b.disabled=true;try{await removeRecord(store,id);}catch(err){console.error(err);alert("تعذر تنفيذ الحذف.");}finally{busy=false;}}
  });

  // سجل الإنتاج والمبيعات.
  function card(type,r){const sale=type==="sales";return `<article class="history-card" data-record-type="${type}" data-record-id="${r.id}"><div class="history-card-title">${sale?'مبيعات':'إنتاج'} — ${esc(r.date)} · ${esc(r.size)} · ${Number(r.qty)||0} رغيف</div>${sale?`<div class="history-meta">ثمن الوحدة: ${Number(r.price||0).toFixed(2)} DH — الإجمالي: ${Number(r.total??r.qty*r.price??0).toFixed(2)} DH</div>`:''}<div class="history-actions"><button type="button" class="secondary" data-action="edit">✏️ تعديل</button><button type="button" class="danger" data-action="delete">🗑️ حذف</button></div></article>`;}
  async function render(type){const host=$(type==="production"?"productionHistory":"salesHistory");if(!host)return;const records=(await allRecords(type)).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))||b.id-a.id);host.querySelector('.history-list').innerHTML=records.length?records.map(r=>card(type,r)).join(""):'<div class="history-empty">لا توجد سجلات بعد.</div>';}
  async function renderAll(){try{await Promise.all([render('production'),render('sales')]);}catch(e){console.error(e);}}
  document.addEventListener("click",async e=>{const b=e.target.closest("button[data-action]");if(!b||busy)return;const c=b.closest("[data-record-type][data-record-id]");if(!c)return;const type=c.dataset.recordType,id=Number(c.dataset.recordId),action=b.dataset.action;busy=true;try{const r=await getRecord(type,id);if(!r)return;if(action==="delete"){if(!confirm("هل تريد حذف هذا السجل نهائياً؟"))return;await deleteRecord(type,id);await refreshEverything();await render(type);return;}if(action==="edit"){if(c.querySelector('[data-edit-inline]'))return;c.insertAdjacentHTML('beforeend',`<div data-edit-inline class="history-edit-grid"><label>التاريخ<input data-f="date" type="date" value="${esc(r.date)}"></label><label>الحجم<select data-f="size">${sizes.map(x=>`<option ${x===r.size?'selected':''}>${x}</option>`).join('')}</select></label><label>العدد<input data-f="qty" type="number" min="1" step="1" value="${r.qty}"></label>${type==='sales'?`<label>ثمن الوحدة<input data-f="price" type="number" min="0" step=".01" value="${r.price}"></label>`:''}<button class="primary" data-action="save">حفظ</button><button class="secondary" data-action="cancel">إلغاء</button></div>`);return;}if(action==="cancel"){await render(type);return;}if(action==="save"){const qty=Number(c.querySelector('[data-f="qty"]').value),dateValue=c.querySelector('[data-f="date"]').value,size=c.querySelector('[data-f="size"]').value;if(!dateValue||!sizes.includes(size)||!Number.isInteger(qty)||qty<=0)throw Error('تحقق من التاريخ والحجم والعدد.');const u={...r,date:dateValue,size,qty};if(type==='sales'){const price=Number(c.querySelector('[data-f="price"]').value);if(!Number.isFinite(price)||price<0)throw Error('تحقق من ثمن الوحدة.');u.price=price;u.total=qty*price;}await putRecord(type,u);await refreshEverything();await render(type);}}
    catch(err){alert(err.message||'تعذر تنفيذ العملية.');}finally{busy=false;}});
  document.addEventListener("production-updated",()=>render("production"));document.addEventListener("sales-updated",()=>render("sales"));renderAll();
})();
