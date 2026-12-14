/* تقارير مخبزة تشبورت المطور — قراءة فقط من قاعدة البيانات المحلية */
(() => {
  const $ = id => document.getElementById(id);
  const money = n => (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sum = (a, fn) => a.reduce((s, x) => s + (Number(fn(x)) || 0), 0);
  const dateNow = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  function rangeFor(mode) {
    const now = new Date(), today = dateNow();
    let start = today, end = today;
    if (mode === 'week') {
      const d = new Date(now);
      const day = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - day);
      start = iso(d);
      const sunday = new Date(d);
      sunday.setDate(sunday.getDate() + 6);
      end = iso(sunday);
    } else if (mode === 'month') {
      start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    } else if (mode === 'year') {
      start = `${now.getFullYear()}-01-01`;
    }
    return { start, end };
  }

  function inRange(x, start, end) {
    return !!x && x >= start && x <= end;
  }

  function table(headers, rows) {
    const body = Array.isArray(rows) ? rows.join('') : String(rows ?? '');
    return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body.trim() ? body : `<tr><td colspan="${headers.length}">لا توجد بيانات خلال هذه الفترة.</td></tr>`}</tbody></table></div>`;
  }

  function metric(label, value, note = '') {
    return `<div class="card report-metric"><small>${label}</small><div class="value">${value}</div>${note ? `<div class="muted">${note}</div>` : ''}</div>`;
  }

  function buildWhatsAppText(shop, start, end, qty, amount, paid, previousBalance, payable) {
    const lines = [
      `*🥖 مخبزة تشبورت — كشف حساب*`,
      `*المحل:* ${shop.name}`,
      `*الفترة:* من ${start} إلى ${end}`,
      `────────────────────`,
      `*📦 تفاصيل الخبز المستلم:*`,
      `• صغير: ${qty.small} رغيف`,
      `• متوسط: ${qty.medium} رغيف`,
      `• كبير: ${qty.large} رغيف`,
      `• *المجموع:* ${qty.small + qty.medium + qty.large} رغيف`,
      `────────────────────`,
      `*💰 الملخص المالي:*`,
      `• الرصيد السابق: ${money(previousBalance)} DH`,
      `• مبيعات الفترة: ${money(amount)} DH`,
      `• الدفعات المسجلة: ${money(paid)} DH`,
      `────────────────────`,
      `*✅ المبلغ المتبقي للأداء: ${money(payable)} DH*`,
      `_تاريخ الإصدار: ${dateNow()}_`
    ];
    return lines.join('\n');
  }

  function openWhatsApp(phone, text) {
    let cleanPhone = String(phone || '').replace(/[^\d+]/g, '');
    if (cleanPhone.startsWith('0') && cleanPhone.length === 10) {
      cleanPhone = '212' + cleanPhone.slice(1);
    } else if (cleanPhone.startsWith('+')) {
      cleanPhone = cleanPhone.slice(1);
    }
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function buildReport() {
    const start = $('reportStart').value, end = $('reportEnd').value;
    if (!start || !end || start > end) { alert('تحقق من تاريخ البداية والنهاية.'); return; }

    const names = ['production', 'sales', 'shopSales', 'shopPayments', 'expenses', 'expensePayments', 'materials', 'materialPurchases', 'materialUsages', 'stockAdjustments', 'workers', 'workerAttendance', 'workerAdvances', 'workerPayments', 'payments', 'shops'];
    const data = {};
    await Promise.all(names.map(async n => data[n] = await allRecords(n)));

    const pick = (key) => data[key].filter(x => inRange(x.date, start, end));
    const prod = pick('production'), retail = pick('sales'), ss = pick('shopSales'), sp = pick('shopPayments'),
          ex = pick('expenses'), ep = pick('expensePayments'), purchases = pick('materialPurchases'),
          usages = pick('materialUsages'), attendance = pick('workerAttendance').filter(x => x.present),
          advances = pick('workerAdvances'), workerPays = pick('workerPayments'), unifiedPays = pick('payments');

    const retailRevenue = sum(retail, x => x.total ?? (Number(x.qty) * Number(x.price)));
    const shopRevenue = sum(ss, x => x.total);
    const shopCollected = sum(sp, x => x.amount);
    const expenseValue = sum(ex, x => x.amount);
    const expensePaid = sum(ex, x => x.initialPaid) + sum(ep, x => x.amount);
    const materialCost = sum(purchases, x => x.totalCost);
    const productionQty = sum(prod, x => x.qty);
    const retailQty = sum(retail, x => x.qty);
    const shopQty = ss.reduce((s, x) => s + sum(Object.values(x.qty || {}), n => n), 0);

    const earnedByAttendance = attendance.reduce((s, a) => {
      const wage = Number(a.wage) || 0;
      if (a.cycle === 'weekly') return s + wage / 7;
      if (a.cycle === 'monthly') {
        const [y, m] = String(a.date).split('-').map(Number);
        return s + wage / (new Date(y, m, 0).getDate() || 30);
      }
      return s + wage;
    }, 0);

    let consumedMaterialCost = 0, unpricedUsageGrams = 0;
    for (const use of usages) {
      const prior = data.materialPurchases.filter(p => String(p.materialId) === String(use.materialId) && p.date <= use.date);
      const boughtGrams = sum(prior, p => p.quantityGrams);
      const boughtCost = sum(prior, p => p.totalCost);
      const usedGrams = Number(use.quantityGrams) || 0;
      if (boughtGrams > 0) consumedMaterialCost += usedGrams * (boughtCost / boughtGrams);
      else unpricedUsageGrams += usedGrams;
    }

    const laborCost = earnedByAttendance;
    const totalRevenue = retailRevenue + shopRevenue;
    const totalOperatingCosts = consumedMaterialCost + expenseValue + laborCost;
    const estimatedNetProfit = totalRevenue - totalOperatingCosts;
    const profitMargin = totalRevenue > 0 ? (estimatedNetProfit / totalRevenue) * 100 : 0;

    const sizeStats = [
      { key: 'small', label: 'صغير' },
      { key: 'medium', label: 'متوسط' },
      { key: 'large', label: 'كبير' }
    ].map(sz => {
      const pQty = sum(prod, x => x.size === sz.label ? x.qty : 0);
      const rRows = retail.filter(x => x.size === sz.label);
      const rQty = sum(rRows, x => x.qty);
      const rRev = sum(rRows, x => x.total ?? (Number(x.qty) * Number(x.price)));
      const sQty = sum(ss, x => x.qty?.[sz.key] || 0);
      const sRev = sum(ss, x => (Number(x.qty?.[sz.key]) || 0) * (Number(x.prices?.[sz.key]) || 0));
      const totalSoldQty = rQty + sQty;
      const totalSoldRev = rRev + sRev;
      return { ...sz, pQty, rQty, sQty, totalSoldQty, totalSoldRev };
    });
    const grandSoldQty = sum(sizeStats, x => x.totalSoldQty);
    const sizeAnalysisTable = table(
      ['الحجم', 'الإنتاج', 'مبيعات الزبائن', 'تسليمات المحلات', 'إجمالي المباع', 'نسبة الكمية', 'إجمالي المداخيل'],
      [
        ...sizeStats.map(x => {
          const share = grandSoldQty > 0 ? ((x.totalSoldQty / grandSoldQty) * 100).toFixed(1) : '0.0';
          return `<tr><td><strong>${x.label}</strong></td><td>${x.pQty}</td><td>${x.rQty}</td><td>${x.sQty}</td><td>${x.totalSoldQty}</td><td>${share}%</td><td>${money(x.totalSoldRev)} DH</td></tr>`;
        }),
        `<tr class="report-total-row"><th>المجموع</th><th>${productionQty}</th><th>${retailQty}</th><th>${shopQty}</th><th>${grandSoldQty}</th><th>100%</th><th>${money(totalRevenue)} DH</th></tr>`
      ]
    );

    const expenseByCatMap = new Map();
    for (const item of ex) {
      const cat = item.categoryLabel || item.category || 'أخرى';
      const cur = expenseByCatMap.get(cat) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += Number(item.amount) || 0;
      expenseByCatMap.set(cat, cur);
    }
    const expenseCatRows = [...expenseByCatMap.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .map(([cat, info]) => {
        const pct = expenseValue > 0 ? ((info.total / expenseValue) * 100).toFixed(1) : '0.0';
        return `<tr><td>${esc(cat)}</td><td>${info.count}</td><td>${money(info.total)} DH</td><td>${pct}%</td></tr>`;
      });

    const currentShopDebt = sum(data.shopSales, x => x.total) - sum(data.shopPayments, x => x.amount);
    const currentExpenseDebt = sum(data.expenses, x => x.amount) - sum(data.expenses, x => x.initialPaid) - sum(data.expensePayments, x => x.amount);
    const currentWorkerAccounts = (() => {
      const earnedAll = data.workerAttendance.filter(x => x.present).reduce((s, a) => {
        const w = Number(a.wage) || 0;
        if (a.cycle === 'weekly') return s + w / 7;
        if (a.cycle === 'monthly') {
          const [y, m] = String(a.date).split('-').map(Number);
          return s + w / (new Date(y, m, 0).getDate() || 30);
        }
        return s + w;
      }, 0);
      return earnedAll - sum(data.workerAdvances, x => x.amount) - sum(data.workerPayments, x => x.amount);
    })();

    const adjustments = data.stockAdjustments || [];
    const purchaseQty = sum(purchases, x => x.quantityGrams), usageQty = sum(usages, x => x.quantityGrams);
    const cashIn = retailRevenue + shopCollected;
    const cashOut = expensePaid + sum(unifiedPays, x => x.type === "supplier" ? x.amount : 0) + sum(advances, x => x.amount) + sum(workerPays, x => x.amount);

    const materialRows = data.materials.filter(m => m.active !== false).map(m => {
      const bought = sum(data.materialPurchases.filter(x => x.materialId === m.id), x => x.quantityGrams),
            used = sum(data.materialUsages.filter(x => x.materialId === m.id), x => x.quantityGrams),
            adj = sum(adjustments.filter(x => x.materialId === m.id), x => x.deltaGrams);
      return `<tr><td>${esc(m.name)}</td><td>${(bought / 1000).toFixed(3)} كغ</td><td>${(used / 1000).toFixed(3)} كغ</td><td>${(adj / 1000).toFixed(3)} كغ</td><td><strong>${((bought - used + adj) / 1000).toFixed(3)} كغ</strong></td></tr>`;
    });

    const shopList = [...data.shops].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
    const shopsForReport = shopList.length ? shopList : [...new Map(ss.map(x => [x.shopId, { id: x.shopId, name: x.shopName || 'محل غير معروف' }])).values()];

    const shopQtyRows = shopsForReport.map(shop => {
      const records = ss.filter(x => String(x.shopId) === String(shop.id));
      const small = sum(records, x => x.qty?.small), medium = sum(records, x => x.qty?.medium), large = sum(records, x => x.qty?.large);
      return { name: shop.name || shop.shopName || '—', small, medium, large, total: small + medium + large };
    });
    const shopQtyGrand = {
      small: sum(shopQtyRows, x => x.small),
      medium: sum(shopQtyRows, x => x.medium),
      large: sum(shopQtyRows, x => x.large),
      total: sum(shopQtyRows, x => x.total)
    };

    const shopFinancialRows = shopsForReport.map(shop => {
      const records = ss.filter(x => String(x.shopId) === String(shop.id));
      const payments = sp.filter(x => String(x.shopId) === String(shop.id));
      const charged = sum(records, x => x.total), collected = sum(payments, x => x.amount);
      const balance = sum(data.shopSales.filter(x => String(x.shopId) === String(shop.id)), x => x.total) - sum(data.shopPayments.filter(x => String(x.shopId) === String(shop.id)), x => x.amount);
      return { name: shop.name || shop.shopName || '—', charged, collected, balance };
    }).sort((a, b) => b.balance - a.balance);

    const shopFinancialTable = table(
      ['المحل', 'مبيعات الفترة', 'دفعات الفترة', 'الرصيد الحالي المتبقي'],
      shopFinancialRows.map(x => `<tr><td>${esc(x.name)}</td><td>${money(x.charged)} DH</td><td>${money(x.collected)} DH</td><td class="${x.balance > 0.001 ? 'balance' : 'paid'}"><strong>${money(x.balance)} DH</strong></td></tr>`)
    );

    const shopQtyTable = table(
      ['المحل', 'خبز صغير', 'خبز متوسط', 'خبز كبير', 'المجموع'],
      [
        ...shopQtyRows.map(x => `<tr><td>${esc(x.name)}</td><td>${x.small}</td><td>${x.medium}</td><td>${x.large}</td><td><strong>${x.total}</strong></td></tr>`),
        `<tr class="report-total-row"><th>مجموع جميع المحلات</th><th>${shopQtyGrand.small}</th><th>${shopQtyGrand.medium}</th><th>${shopQtyGrand.large}</th><th>${shopQtyGrand.total}</th></tr>`
      ]
    );

    const reportPreset = $('reportPreset').value;
    const shopQtyHeading = reportPreset === 'week' ? 'تقرير الخبز المستلم لكل محل — الأسبوع من الاثنين إلى الأحد' : 'تفصيل الخبز المستلم حسب المحل خلال الفترة';

    const report = `<div class="report-print-head"><h2>🥖 مخبزة تشبورت — تقرير النشاط الشامل</h2><p>الفترة: ${esc(start)} إلى ${esc(end)} · تاريخ الإنشاء: ${dateNow()}</p></div>
    <h3>ملخص النشاط</h3>
    <div class="summary report-summary">
      ${metric('كمية الإنتاج', `${productionQty} قطعة`)}
      ${metric('المبيعات العادية', `${money(retailRevenue)} DH`, `${retailQty} قطعة`)}
      ${metric('مبيعات المحلات المسجلة', `${money(shopRevenue)} DH`, `${shopQty} قطعة`)}
      ${metric('مبالغ المحلات المحصلة', `${money(shopCollected)} DH`)}
      ${metric('المصاريف المسجلة', `${money(expenseValue)} DH`)}
      ${metric('المدفوع من المصاريف', `${money(expensePaid)} DH`)}
      ${metric('مشتريات المواد', `${money(materialCost)} DH`, `${(purchaseQty / 1000).toFixed(3)} كغ`)}
      ${metric('استهلاك المواد', `${(usageQty / 1000).toFixed(3)} كغ`)}
      ${metric('أجور مكتسبة حسب الحضور', `${money(earnedByAttendance)} DH`, `${attendance.length} يوم حضور`)}
      ${metric('السلف خلال الفترة', `${money(sum(advances, x => x.amount))} DH`)}
      ${metric('دفعات أجور خلال الفترة', `${money(sum(workerPays, x => x.amount))} DH`)}
    </div>

    <h3>الملخص المالي والربح الصافي التقديري</h3>
    <div class="summary report-summary">
      ${metric('مجموع المداخيل', `${money(totalRevenue)} DH`, 'مبيعات الزبائن + مبيعات المحلات')}
      ${metric('تكلفة المواد المستهلكة', `${money(consumedMaterialCost)} DH`, 'بحسب متوسط سعر الشراء المرجح')}
      ${metric('المصاريف التشغيلية', `${money(expenseValue)} DH`, 'قيمة المصاريف المسجلة')}
      ${metric('الأجور المكتسبة', `${money(laborCost)} DH`, 'محسوبة حسب أيام الحضور')}
      ${metric('مجموع التكاليف', `${money(totalOperatingCosts)} DH`)}
      ${metric('هامش الربح', `${money(profitMargin)}%`)}
    </div>
    <div class="card report-metric" style="margin-top:10px;border:1px solid var(--line)">
      <small>الربح الصافي التقديري للفترة</small>
      <div class="value ${estimatedNetProfit < 0 ? 'balance' : 'paid'}">${money(estimatedNetProfit)} DH</div>
    </div>
    ${unpricedUsageGrams ? `<p class="balance">تنبيه: ${money(unpricedUsageGrams)} غرام من المواد المستهلكة لم تتوفر لها مشتريات سابقة مسجلة بتاريخ الاستهلاك؛ لذلك لم تدخل تكلفتها في حساب الربح.</p>` : ''}

    <h3>تحليل الإنتاج والمبيعات حسب حجم الخبز</h3>
    ${sizeAnalysisTable}

    <h3>حركة النقد خلال الفترة (مؤشر تقريبي)</h3>
    <div class="summary report-summary">
      ${metric('المتحصلات المسجلة', `${money(cashIn)} DH`, 'المبيعات العادية + دفعات المحلات')}
      ${metric('المدفوعات المسجلة', `${money(cashOut)} DH`, 'دفعات الموردين + المصاريف المدفوعة + سلف ودفعات الأجور')}
      ${metric('الفرق النقدي المسجل', `${money(cashIn - cashOut)} DH`, 'ليس ربحاً صافياً')}
    </div>

    <h3>${shopQtyHeading}</h3>
    <p>الكميات محسوبة من عمليات تسليم الخبز المسجلة لكل محل خلال الفترة.</p>
    ${shopQtyTable}

    <h3>الحساب المالي للمحلات (مرتبة حسب الدين المتبقي)</h3>
    ${shopFinancialTable}

    <h3>تحليل المصاريف حسب الفئة</h3>
    ${table(['نوع المصروف', 'عدد العمليات', 'المبلغ الإجمالي', 'النسبة'], expenseCatRows)}

    <h3>المبيعات العادية التفصيلية</h3>
    ${table(['التاريخ', 'الحجم', 'الكمية', 'الثمن', 'المجموع'], retail.sort((a, b) => a.date.localeCompare(b.date)).map(x => `<tr><td>${esc(x.date)}</td><td>${esc(({ small: 'صغير', medium: 'متوسط', large: 'كبير' })[x.size] || x.size)}</td><td>${Number(x.qty) || 0}</td><td>${money(x.price)} DH</td><td>${money(x.total ?? (x.qty * x.price))} DH</td></tr>`))}

    <h3>مبيعات المحلات ودفعاتها</h3>
    ${table(['التاريخ', 'المحل', 'المبيعات', 'المبلغ المؤدى مباشرة'], ss.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.shopName)}</td><td>${money(x.total)} DH</td><td>${money(x.paidImmediately)} DH</td></tr>`))}
    ${table(['التاريخ', 'المحل', 'الدفعة'], sp.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.shopName)}</td><td>${money(x.amount)} DH</td></tr>`))}

    <h3>تفاصيل المصاريف ودفعاتها</h3>
    ${table(['التاريخ', 'النوع', 'التفاصيل', 'المبلغ'], ex.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.categoryLabel || x.category)}</td><td>${esc(x.description || '—')}</td><td>${money(x.amount)} DH</td></tr>`))}
    ${table(['تاريخ الدفعة', 'رقم المصروف', 'المبلغ'], ep.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.expenseId)}</td><td>${money(x.amount)} DH</td></tr>`))}

    <h3>المخزون حسب المادة (الرصيد الحالي)</h3>
    ${table(['المادة', 'المشتريات', 'الاستهلاك', 'التسويات', 'الرصيد الحالي'], materialRows)}

    <h3>العمال خلال الفترة</h3>
    ${table(['العامل', 'أيام الحضور', 'الأجر المكتسب'], data.workers.map(w => {
      const a = attendance.filter(x => x.workerId === w.id);
      const earned = a.reduce((s, x) => {
        const v = Number(x.wage) || 0;
        if (x.cycle === 'weekly') return s + v / 7;
        if (x.cycle === 'monthly') {
          const [y, m] = String(x.date).split('-').map(Number);
          return s + v / (new Date(y, m, 0).getDate() || 30);
        }
        return s + v;
      }, 0);
      return `<tr><td>${esc(w.name)}</td><td>${a.length}</td><td>${money(earned)} DH</td></tr>`;
    }))}

    <h3>الأرصدة الحالية (كل الفترات)</h3>
    <div class="summary report-summary">
      ${metric('ديون المحلات الحالية', `${money(currentShopDebt)} DH`)}
      ${metric('المصاريف المتبقية حالياً', `${money(currentExpenseDebt)} DH`)}
      ${metric('رصيد حسابات العمال الحالي', `${money(currentWorkerAccounts)} DH`, 'المكتسب الكلي ناقص السلف والدفعات')}
    </div>
    <p class="report-footnote">ملاحظة: التقرير يعتمد على السجلات الموجودة على هذا الجهاز. المبيعات المسجلة للمحلات تمثل مبالغ مستحقة، أما الدفعات فتمثل التحصيل.</p>`;

    $('reportOutput').innerHTML = report;
    $('reportOutput').classList.remove('hidden');
    $('reportPeriodLabel').textContent = `${start} — ${end}`;
  }

  async function renderShopList() {
    const start = $('reportStart').value, end = $('reportEnd').value;
    const host = $('shopReportList');
    if (!host) return;
    if (!start || !end || start > end) { host.innerHTML = '<p class="muted">حدد فترة صحيحة لعرض المحلات.</p>'; return; }

    const [shops, sales, payments] = await Promise.all([allRecords('shops'), allRecords('shopSales'), allRecords('shopPayments')]);
    const inferred = [...new Map(sales.filter(x => x.shopId !== undefined && x.shopId !== null).map(x => [String(x.shopId), { id: x.shopId, name: x.shopName || 'محل' }])).values()];
    const list = (shops.length ? shops : inferred).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));

    host.innerHTML = list.map(shop => {
      const rows = sales.filter(x => String(x.shopId) === String(shop.id) && inRange(x.date, start, end));
      const qty = sum(rows, x => sum(Object.values(x.qty || {}), v => v));
      const total = sum(rows, x => x.total);
      const due = sum(sales.filter(x => String(x.shopId) === String(shop.id)), x => x.total) - sum(payments.filter(x => String(x.shopId) === String(shop.id)), x => x.amount);
      return `<div class="shop-report-row">
        <div class="shop-report-info">
          <strong>${esc(shop.name || shop.shopName || 'محل')}</strong>
          <span>${qty} خبزة · مبيعات الفترة: ${money(total)} DH · الرصيد الحالي: ${money(due)} DH</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="secondary shop-whatsapp-report" data-shop-id="${esc(shop.id)}">💬 واتساب</button>
          <button type="button" class="secondary shop-image-report" data-shop-id="${esc(shop.id)}">🖼 صورة</button>
          <button type="button" class="secondary shop-one-report" data-shop-id="${esc(shop.id)}">📄 PDF</button>
        </div>
      </div>`;
    }).join('') || '<p class="muted">لا توجد محلات مسجلة.</p>';
  }

  $('shopReportList')?.addEventListener('click', async e => {
    const printBtn = e.target.closest('.shop-one-report');
    if (printBtn) {
      $('shopReportSelect').value = printBtn.dataset.shopId;
      try {
        await renderShopReport();
        document.body.classList.add('print-shop-report');
        window.print();
      } catch (err) {
        console.error(err);
        alert('تعذر إعداد تقرير المحل.');
      }
      return;
    }

    const waBtn = e.target.closest('.shop-whatsapp-report');
    if (waBtn) {
      const start = $('reportStart').value, end = $('reportEnd').value;
      if (!start || !end || start > end) return alert('تحقق من الفترة أولاً.');
      const shopId = waBtn.dataset.shopId;
      $('shopReportSelect').value = shopId;
      try {
        await renderShopReport();
        const el = $('shopReportOutput')?.querySelector('.shop-pdf-page');
        const hasShareFiles = !!(navigator.share && navigator.canShare);
        if (el && hasShareFiles) {
          await exportShopReportImage();
        } else {
          const [shops, sales, payments] = await Promise.all([allRecords('shops'), allRecords('shopSales'), allRecords('shopPayments')]);
          const shop = shops.find(x => String(x.id) === String(shopId)) || { id: shopId, name: sales.find(x => String(x.shopId) === String(shopId))?.shopName || 'محل' };
          const ss = sales.filter(x => String(x.shopId) === String(shopId) && inRange(x.date, start, end));
          const ps = payments.filter(x => String(x.shopId) === String(shopId) && inRange(x.date, start, end));
          const qty = {small:sum(ss,x=>x.qty?.small),medium:sum(ss,x=>x.qty?.medium),large:sum(ss,x=>x.qty?.large)};
          const amount = sum(ss,x=>Number(x.total ?? ((Number(x.qty?.small)||0)*(Number(x.prices?.small)||0)+(Number(x.qty?.medium)||0)*(Number(x.prices?.medium)||0)+(Number(x.qty?.large)||0)*(Number(x.prices?.large)||0))));
          const paid = sum(ps,x=>x.amount);
          const previousBalance = sum(sales.filter(x=>String(x.shopId)===String(shopId)&&String(x.date)<start),x=>Number(x.total)||0)-sum(payments.filter(x=>String(x.shopId)===String(shopId)&&String(x.date)<start),x=>x.amount);
          openWhatsApp(shop.phone,buildWhatsAppText(shop,start,end,qty,amount,paid,previousBalance,previousBalance+amount-paid));
          alert('تم فتح واتساب بالنص الملخص. يمكنك أيضاً استعمال زر صورة التقرير لمشاركة التقرير كاملاً.');
        }
      } catch(err) { console.error(err); alert('تعذر تجهيز تقرير المشاركة.'); }
    }
  });

  async function renderShopReport() {
    const start = $('reportStart').value, end = $('reportEnd').value, shopId = $('shopReportSelect').value;
    if (!start || !end || start > end) { alert('تحقق من الفترة.'); return; }
    const [storedShops, sales, payments] = await Promise.all([allRecords('shops'), allRecords('shopSales'), allRecords('shopPayments')]);
    const inferred = [...new Map([...sales, ...payments].filter(x => x.shopId !== undefined && x.shopId !== null).map(x => [String(x.shopId), { id: x.shopId, name: x.shopName || 'محل' }])).values()];
    const shops = storedShops.length ? storedShops : inferred;
    const selected = shopId ? shops.filter(x => String(x.id) === String(shopId)) : shops;
    if (!selected.length) { alert('لم يتم العثور على محلات. تحقق من تسجيل المحلات في قسم أصحاب المحلات.'); return; }

    const docs = selected.map(shop => {
      const shopSales = sales.filter(x => String(x.shopId) === String(shop.id));
      const shopPayments = payments.filter(x => String(x.shopId) === String(shop.id));
      const ss = shopSales.filter(x => inRange(x.date, start, end));
      const ps = shopPayments.filter(x => inRange(x.date, start, end));
      const qty = {
        small: sum(ss, x => x.qty?.small),
        medium: sum(ss, x => x.qty?.medium),
        large: sum(ss, x => x.qty?.large)
      };
      const amountOf = x => Number(x.total ?? (
        (Number(x.qty?.small)||0)*(Number(x.prices?.small)||0) +
        (Number(x.qty?.medium)||0)*(Number(x.prices?.medium)||0) +
        (Number(x.qty?.large)||0)*(Number(x.prices?.large)||0)
      )) || 0;
      const amount = sum(ss, amountOf), paid = sum(ps, x => x.amount);
      const previousBalance = sum(shopSales.filter(x => String(x.date) < start), amountOf)
        - sum(shopPayments.filter(x => String(x.date) < start), x => x.amount);

      const byDay = new Map();
      ss.forEach(x => {
        const key = String(x.date || '—');
        const d = byDay.get(key) || { small:0, medium:0, large:0, smallAmount:0, mediumAmount:0, largeAmount:0, total:0 };
        ['small','medium','large'].forEach(k => {
          const q = Number(x.qty?.[k]) || 0, price = Number(x.prices?.[k]) || 0;
          d[k] += q; d[k+'Amount'] += q * price;
        });
        d.total += amountOf(x);
        byDay.set(key,d);
      });
      const rows = [...byDay.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,d]) =>
        `<tr><td>${esc(day)}</td><td>${d.small}</td><td>${money(d.smallAmount)} DH</td><td>${d.medium}</td><td>${money(d.mediumAmount)} DH</td><td>${d.large}</td><td>${money(d.largeAmount)} DH</td><td><strong>${money(d.total)} DH</strong></td></tr>`
      ).join('');
      const payable = previousBalance + amount - paid;
      const contactLine = [shop.phone ? `الهاتف: ${esc(shop.phone)}` : '', shop.address ? `العنوان: ${esc(shop.address)}` : ''].filter(Boolean).join(' · ');
      const periodLabel = `${start} — ${end}`;
      return `<section class="shop-pdf-page" data-shop-report="1">
        <div class="shop-report-banner">
          <div class="shop-report-brand"><span>🥖</span><div><strong>مخبزة تشبورت</strong><small>كشف استهلاك وحساب المحل</small></div></div>
          <div class="shop-report-title"><h2>تقرير استهلاك الخبز</h2><p>تقرير خاص بصاحب المحل</p></div>
        </div>
        <div class="shop-report-meta">
          <div><small>اسم المحل</small><strong>${esc(shop.name || shop.shopName || '—')}</strong></div>
          <div><small>الفترة المحددة</small><strong>${esc(periodLabel)}</strong></div>
          <div><small>تاريخ الإصدار</small><strong>${dateNow()}</strong></div>
          ${contactLine ? `<div class="shop-contact">${contactLine}</div>` : ''}
        </div>
        <div class="shop-report-kpis">
          <div><small>الخبز الصغير</small><strong>${qty.small}</strong><span>رغيف</span></div>
          <div><small>الخبز المتوسط</small><strong>${qty.medium}</strong><span>رغيف</span></div>
          <div><small>الخبز الكبير</small><strong>${qty.large}</strong><span>رغيف</span></div>
          <div class="kpi-total"><small>إجمالي الاستهلاك</small><strong>${qty.small+qty.medium+qty.large}</strong><span>رغيف</span></div>
        </div>
        <h3 class="shop-section-title">تفاصيل الاستهلاك اليومي</h3>
        ${table(['التاريخ','صغير','قيمة الصغير','متوسط','قيمة المتوسط','كبير','قيمة الكبير','مجموع اليوم'], rows ? rows : [`<tr><td colspan="8">لا توجد عمليات خلال الفترة.</td></tr>`])}
        <h3 class="shop-section-title">الدفعات المسجلة خلال الفترة</h3>
        ${table(['التاريخ','المبلغ','طريقة الأداء'], [...ps].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(x=>`<tr><td>${esc(x.date)}</td><td>${money(x.amount)} DH</td><td>${esc(x.method==='cash'?'نقداً':x.method==='transfer'?'تحويل بنكي':x.method||'—')}</td></tr>`))}
        <div class="shop-report-finance">
          <div class="shop-finance-lines">
            <div><span>الرصيد السابق قبل الفترة</span><strong>${money(previousBalance)} DH</strong></div>
            <div><span>قيمة استهلاك الفترة</span><strong>${money(amount)} DH</strong></div>
            <div><span>الدفعات خلال الفترة</span><strong>− ${money(paid)} DH</strong></div>
          </div>
          <div class="shop-report-due"><small>الرصيد النهائي المستحق</small><strong>${money(payable)} DH</strong></div>
        </div>
        <div class="shop-report-footer"><span>مخبزة تشبورت · شكراً لثقتكم</span><span>تاريخ الطباعة: ${dateNow()}</span></div>
      </section>`;
    });
    $('shopReportOutput').innerHTML = docs.join('<div class="page-break"></div>');
    $('shopReportOutput').classList.remove('hidden');
  }

  $('generateShopReport').addEventListener('click', async () => {
    try { await populateShopReportSelect(); await renderShopReport(); }
    catch (e) { console.error(e); alert('تعذر إعداد تقرير المحل.'); }
  });

  $('printShopReport').addEventListener('click', () => {
    if (!$('shopReportOutput').innerHTML.trim()) return alert('أنشئ تقرير المحل أولاً.');
    const all = $('shopReportSelect').value === '';
    const pages = $('shopReportOutput').querySelectorAll('.shop-pdf-page');
    if (all && pages.length > 1) { alert('لطباعة ملف مستقل لكل محل، اختر المحل ثم اطبع تقريره.'); return; }
    document.body.classList.add('print-shop-report');
    window.print();
  });

  window.addEventListener('afterprint', () => document.body.classList.remove('print-shop-report'));


  function reportTextForShare() {
    const el = $('shopReportOutput')?.querySelector('.shop-pdf-page');
    if (!el) return '';
    return (el.innerText || el.textContent || '').trim();
  }

  async function exportShopReportImage() {
    const el = $('shopReportOutput')?.querySelector('.shop-pdf-page');
    if (!el) { alert('أنشئ تقرير المحل أولاً.'); return; }
    const lines = (el.innerText || el.textContent || '').split('\n').map(x=>x.trim()).filter(Boolean);
    const width=1200, lineH=42, height=Math.max(900, lines.length*lineH+150);
    const escXml = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
    const textNodes = lines.map((line,i)=>`<text x="1100" y="${110+i*lineH}" text-anchor="end" direction="rtl" unicode-bidi="plaintext" font-family="Arial,sans-serif" font-size="${i===0?36:25}" font-weight="${i<4?'700':'400'}" fill="${i<4?'#70432f':'#332820'}">${escXml(line)}</text>`).join('');
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fbf7f0"/><rect x="24" y="24" width="1152" height="${height-48}" rx="28" fill="#fff" stroke="#c69b62" stroke-width="5"/><rect x="24" y="24" width="1152" height="115" rx="25" fill="#70432f"/><text x="600" y="96" text-anchor="middle" font-family="Arial" font-size="42" font-weight="700" fill="#fff">مخبزة تشبورت · تقرير المحل</text>${textNodes}<text x="600" y="${height-55}" text-anchor="middle" font-family="Arial" font-size="22" fill="#8b4b2b">مخبزة تشبورت</text></svg>`;
    const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'}), url=URL.createObjectURL(blob);
    try {
      const img=new Image(); img.src=url; await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;});
      const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
      const ctx=canvas.getContext('2d'); ctx.fillStyle='#fbf7f0'; ctx.fillRect(0,0,width,height); ctx.drawImage(img,0,0);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const shopName=($('shopReportOutput').querySelector('.shop-report-meta strong')?.textContent||'shop').replace(/[^\w\u0600-\u06FF-]+/g,'-');
      const file=new File([png],`تقرير-${shopName}-${dateNow()}.png`,{type:'image/png'});
      if(navigator.canShare?.({files:[file]}) && navigator.share) await navigator.share({files:[file],title:'تقرير مخبزة تشبورت',text:'تقرير استهلاك المحل'});
      else { const a=document.createElement('a');a.href=URL.createObjectURL(png);a.download=file.name;a.click();URL.revokeObjectURL(a.href);alert('تم تجهيز الصورة. يمكنك إرفاقها في واتساب.'); }
    } catch(err) { console.error(err); alert('تعذر إنشاء الصورة على هذا المتصفح. يمكنك استخدام طباعة / حفظ PDF.'); }
    finally { URL.revokeObjectURL(url); }
  }

  $('shopReportList')?.addEventListener('click', async e => {
    const imageBtn=e.target.closest('.shop-image-report');
    if(imageBtn){
      $('shopReportSelect').value=imageBtn.dataset.shopId;
      try { await renderShopReport(); await exportShopReportImage(); }
      catch(err){ console.error(err); alert('تعذر إنشاء صورة التقرير.'); }
    }
  });

  $('printAllShopReports')?.addEventListener('click', async () => {
    if (!$('shopReportSelect').value) {
      await renderShopReport();
      alert('تم إعداد صفحات جميع المحلات. من نافذة الطباعة اختر حفظ PDF؛ وللحصول على ملفات مستقلة، اختر كل محل على حدة واطبع تقريره.');
    } else {
      alert('اختر "جميع المحلات" أولاً.');
    }
  });

  async function populateShopReportSelect() {
    const sel = $('shopReportSelect');
    if (!sel) return;
    const previous = sel.value;
    const [shops, sales, payments] = await Promise.all([allRecords('shops'), allRecords('shopSales'), allRecords('shopPayments')]);
    const inferred = [...new Map([...sales, ...payments].filter(x => x.shopId !== undefined && x.shopId !== null).map(x => [String(x.shopId), { id: x.shopId, name: x.shopName || 'محل' }])).values()];
    const list = shops.length ? shops : inferred;
    sel.innerHTML = '<option value="">— جميع المحلات —</option>' + list.map(x => `<option value="${x.id}">${esc(x.name || x.shopName || ('محل ' + x.id))}</option>`).join('');
    if (previous && list.some(x => String(x.id) === String(previous))) sel.value = previous;
  }

  document.querySelector('.tile[data-panel="reports"]').addEventListener('click', () => {
    populateShopReportSelect().catch(e => { console.error(e); alert('تعذر تحميل قائمة المحلات.'); });
    renderShopList().catch(console.error);
  });

  $('reportPreset').addEventListener('change', () => {
    if ($('reportPreset').value === 'custom') return;
    const r = rangeFor($('reportPreset').value);
    $('reportStart').value = r.start;
    $('reportEnd').value = r.end;
    renderShopList().catch(console.error);
  });

  $('reportStart').addEventListener('change', () => renderShopList().catch(console.error));
  $('reportEnd').addEventListener('change', () => renderShopList().catch(console.error));
  $('generateReport').addEventListener('click', () => buildReport().catch(e => { console.error(e); alert('تعذر إعداد التقرير. تحقق من بيانات التطبيق ثم أعد المحاولة.'); }));
  $('printReport').addEventListener('click', () => { if (!$('reportOutput').innerHTML.trim()) return alert('أنشئ التقرير أولاً.'); window.print(); });
  document.querySelector('.tile[data-panel="reports"]').addEventListener('click', () => { if (!$('reportOutput').innerHTML.trim()) buildReport().catch(console.error); });

  const initial = rangeFor('month');
  $('reportStart').value = initial.start;
  $('reportEnd').value = initial.end;
  populateShopReportSelect().catch(console.error);
  renderShopList().catch(console.error);
})();
