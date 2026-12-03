// سجل الإنتاج والمبيعات: عرض جميع السجلات مع التعديل والحذف.
(() => {
  const sizes = ["صغير", "متوسط", "كبير"];
  const $ = id => document.getElementById(id);
  let busy = false;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    }[c]));
  }
  function sorted(records) {
    return records.sort((a,b) =>
      String(b.date || "").localeCompare(String(a.date || "")) ||
      Number(b.id || 0) - Number(a.id || 0)
    );
  }
  function sizeOptions(selected) {
    return sizes.map(s => `<option value="${esc(s)}" ${s===selected?"selected":""}>${esc(s)}</option>`).join("");
  }
  function card(type, r) {
    const isSale = type === "sales";
    const title = isSale ? "مبيعات" : "إنتاج";
    const detail = `${esc(r.date)} · ${esc(r.size)} · ${Number(r.qty)||0} رغيف`;
    const amount = isSale ? `<div class="history-meta">ثمن الوحدة: ${Number(r.price||0).toFixed(2)} DH — الإجمالي: ${Number(r.total ?? (r.qty*r.price) ?? 0).toFixed(2)} DH</div>` : "";
    return `<article class="history-card" data-record-type="${type}" data-record-id="${Number(r.id)}">
      <div class="history-card-head"><span class="history-card-title">${title} — ${detail}</span></div>
      ${amount}
      <div class="history-actions">
        <button type="button" class="secondary" data-action="edit">تعديل</button>
        <button type="button" class="danger" data-action="delete">حذف</button>
      </div>
    </article>`;
  }
  function editor(type, r) {
    const isSale = type === "sales";
    return `<div class="history-edit-grid">
      <label>التاريخ<input data-field="date" type="date" value="${esc(r.date||"")}"></label>
      <label>الحجم<select data-field="size">${sizeOptions(r.size)}</select></label>
      <label>العدد<input data-field="qty" type="number" min="1" step="1" value="${Number(r.qty)||1}"></label>
      ${isSale ? `<label>ثمن الوحدة (DH)<input data-field="price" type="number" min="0" step="0.01" value="${Number(r.price)||0}"></label>` : ""}
    </div>
    <div class="history-actions">
      <button type="button" class="primary" data-action="save-edit">حفظ التعديل</button>
      <button type="button" class="secondary" data-action="cancel-edit">إلغاء</button>
    </div>`;
  }

  async function render(type) {
    const host = $(type === "production" ? "productionHistory" : "salesHistory");
    if (!host) return;
    const records = sorted(await allRecords(type));
    const list = host.querySelector(".history-list");
    if (!records.length) {
      list.innerHTML = '<div class="history-empty">لا توجد سجلات بعد.</div>';
      return;
    }
    list.innerHTML = records.map(r => card(type,r)).join("");
  }
  async function renderAll() {
    try { await Promise.all([render("production"), render("sales")]); }
    catch (e) { console.error(e); }
  }

  async function handleClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button || busy) return;
    const cardEl = button.closest("[data-record-type][data-record-id]");
    if (!cardEl) return;
    const type = cardEl.dataset.recordType;
    const id = Number(cardEl.dataset.recordId);
    const action = button.dataset.action;
    busy = true;
    button.disabled = true;
    try {
      const record = await getRecord(type,id);
      if (!record) { await render(type); return; }

      if (action === "edit") {
        cardEl.insertAdjacentHTML("beforeend", editor(type,record));
        button.closest(".history-actions").classList.add("hidden");
        return;
      }
      if (action === "cancel-edit") { await render(type); return; }
      if (action === "delete") {
        if (!confirm("هل تريد حذف هذا السجل نهائياً؟")) return;
        await deleteRecord(type,id);
        await refresh();
        await render(type);
        return;
      }
      if (action === "save-edit") {
        const date = cardEl.querySelector('[data-field="date"]').value;
        const size = cardEl.querySelector('[data-field="size"]').value;
        const qty = Number(cardEl.querySelector('[data-field="qty"]').value);
        if (!date || !sizes.includes(size) || !Number.isInteger(qty) || qty <= 0) {
          alert("تحقق من التاريخ والحجم وأدخل عدداً صحيحاً أكبر من صفر.");
          return;
        }
        const updated = {...record,date,size,qty};
        if (type === "sales") {
          const price = Number(cardEl.querySelector('[data-field="price"]').value);
          if (!Number.isFinite(price) || price < 0) {
            alert("أدخل ثمناً صحيحاً يساوي صفراً أو أكثر.");
            return;
          }
          updated.price = price;
          updated.total = qty * price;
        }
        await putRecord(type,updated);
        await refresh();
        await render(type);
      }
    } catch (e) {
      console.error(e);
      alert("تعذر تنفيذ العملية. حاول مرة أخرى.");
    } finally {
      busy = false;
    }
  }

  document.addEventListener("click", handleClick);
  document.addEventListener("production-updated", () => render("production"));
  document.addEventListener("sales-updated", () => render("sales"));
  renderAll();
})();
