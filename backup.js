(()=>{
  "use strict";
  const DB_NAME_BACKUP="tchbort_bakery";
  const FORMAT="tchbort-bakery-backup";
  const $b=id=>document.getElementById(id);
  const status=(message,isError=false)=>{
    const el=$b("backupStatus");
    if(el){el.textContent=message;el.style.color=isError?"#a33b32":"#237a4b";}
  };
  function openBackupDB(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME_BACKUP);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error("تعذر فتح قاعدة البيانات."));
      req.onblocked=()=>reject(new Error("قاعدة البيانات مشغولة. أغلق النسخ الأخرى من التطبيق ثم أعد المحاولة."));
    });
  }
  function readAll(db,store){
    return new Promise((resolve,reject)=>{
      const req=db.transaction(store,"readonly").objectStore(store).getAll();
      req.onsuccess=()=>resolve(req.result||[]);
      req.onerror=()=>reject(req.error||new Error("تعذرت قراءة السجلات: "+store));
    });
  }
  const pad=n=>String(n).padStart(2,"0");
  function stamp(){const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;}
  function downloadBlob(blob,name){
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download=name;a.style.display="none";
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function exportBackup(){
    const button=$b("createBackup");if(button.disabled)return;
    button.disabled=true;status("جارٍ جمع جميع البيانات…");
    let db;
    try{
      db=await openBackupDB();
      const stores=Array.from(db.objectStoreNames);
      const data={};
      for(const store of stores)data[store]=await readAll(db,store);
      const total=Object.values(data).reduce((n,rows)=>n+rows.length,0);
      const backup={format:FORMAT,formatVersion:1,dbName:DB_NAME_BACKUP,dbVersion:db.version,createdAt:new Date().toISOString(),app:"مخبزة تشبورت",storeNames:stores,recordCount:total,data};
      const blob=new Blob([JSON.stringify(backup)],{type:"application/json;charset=utf-8"});
      const fileName=`Makhbzat-Tachabort-Backup-${stamp()}.json`;
      let shared=false;
      try{
        if(navigator.share&&navigator.canShare){
          const file=new File([blob],fileName,{type:"application/json"});
          if(navigator.canShare({files:[file]})){await navigator.share({files:[file],title:"نسخة احتياطية - مخبزة تشبورت"});shared=true;}
        }
      }catch(err){if(err&&err.name==="AbortError"){status("تم إلغاء مشاركة الملف. يمكنك الضغط على الزر مرة أخرى لحفظ النسخة.",true);return;}}
      if(!shared)downloadBlob(blob,fileName);
      const size=(blob.size/1024).toFixed(1);
      status(`تم تجهيز النسخة بنجاح: ${total} سجلّاً في ${stores.length} أقسام، الحجم ${size} KB. احفظ الملف خارج التطبيق.`,false);
    }catch(err){console.error(err);status("تعذر إنشاء النسخة الاحتياطية: "+(err.message||err),true);}
    finally{if(db)db.close();button.disabled=false;}
  }
  function validateBackup(backup,db){
    if(!backup||typeof backup!=="object"||backup.format!==FORMAT||backup.formatVersion!==1)throw new Error("هذا الملف ليس نسخة احتياطية معتمدة من مخبزة تشبورت.");
    if(backup.dbName!==DB_NAME_BACKUP)throw new Error("النسخة لا تخص قاعدة بيانات هذا التطبيق.");
    if(!backup.data||typeof backup.data!=="object"||Array.isArray(backup.data))throw new Error("محتوى النسخة غير صالح.");
    const current=Array.from(db.objectStoreNames).sort();
    const incoming=Object.keys(backup.data).sort();
    const missing=current.filter(s=>!incoming.includes(s));
    const extra=incoming.filter(s=>!current.includes(s));
    if(missing.length||extra.length)throw new Error("مكونات النسخة لا تطابق إصدار التطبيق الحالي. الأقسام الناقصة: "+(missing.join("، ")||"لا يوجد")+". الأقسام غير المعروفة: "+(extra.join("، ")||"لا يوجد"));
    let count=0;
    for(const store of current){
      const rows=backup.data[store];
      if(!Array.isArray(rows))throw new Error("بيانات القسم غير سليمة: "+store);
      for(const row of rows){
        if(!row||typeof row!=="object"||Array.isArray(row)||!Object.prototype.hasOwnProperty.call(row,"id"))throw new Error("يوجد سجل غير صالح في القسم: "+store);
      }
      count+=rows.length;
    }
    if(Number.isFinite(backup.recordCount)&&backup.recordCount!==count)throw new Error("عدد السجلات لا يطابق محتوى ملف النسخة.");
    return {stores:current,count};
  }
  async function restoreBackup(){
    const button=$b("restoreBackup"),input=$b("backupFile"),file=input.files&&input.files[0];
    if(!file){alert("اختر ملف النسخة الاحتياطية أولاً.");return;}
    if(file.size>100*1024*1024){alert("حجم الملف أكبر من الحد المسموح (100 MB).");return;}
    if(!confirm("تنبيه مهم: ستُستبدل جميع البيانات الموجودة حالياً على هذا الجهاز ببيانات الملف المختار. هل أنشأت نسخة احتياطية حديثة من بياناتك الحالية، وهل تريد المتابعة؟"))return;
    if(!confirm("تأكيد أخير: الاستعادة لا يمكن التراجع عنها من داخل التطبيق. هل أنت متأكد؟"))return;
    button.disabled=true;status("جارٍ فحص ملف النسخة…",false);
    let db;
    try{
      const text=await file.text();
      let backup;try{backup=JSON.parse(text);}catch{throw new Error("تعذر قراءة الملف. تأكد أنه ملف JSON كامل وغير تالف.");}
      db=await openBackupDB();
      const {stores,count}=validateBackup(backup,db);
      status("تم التحقق من الملف. جارٍ استعادة البيانات…",false);
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(stores,"readwrite");
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error||new Error("فشلت عملية الاستعادة."));
        tx.onabort=()=>reject(tx.error||new Error("تم إلغاء عملية الاستعادة."));
        for(const store of stores){
          const objectStore=tx.objectStore(store);objectStore.clear();
          for(const row of backup.data[store])objectStore.put(row);
        }
      });
      status(`اكتملت الاستعادة بنجاح: ${count} سجلّاً من نسخة ${backup.createdAt?new Date(backup.createdAt).toLocaleString("ar-MA"):"احتياطية"}. أعد تحميل التطبيق قبل مواصلة العمل.`,false);
      alert("تمت استعادة البيانات بنجاح. سيُعاد تحميل التطبيق الآن.");
      location.reload();
    }catch(err){console.error(err);status("لم تكتمل الاستعادة: "+(err.message||err),true);alert("تعذرت الاستعادة: "+(err.message||err));}
    finally{if(db)db.close();button.disabled=false;}
  }
  $b("createBackup")?.addEventListener("click",exportBackup);
  $b("restoreBackup")?.addEventListener("click",restoreBackup);
})();
