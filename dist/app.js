/* GROWZA: dependency-free interactions. No payment processing or data storage. */
(() => {
  'use strict';
  const WHATSAPP = 'https://wa.me/966503605200';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const money = value => new Intl.NumberFormat('en-US').format(value);
  const whatsappUrl = text => `${WHATSAPP}?text=${encodeURIComponent(text)}`;
  const packages = {
    social: {
      label: 'إدارة التواصل الاجتماعي', names: ['البداية', 'النمو', 'الاحترافية'], prices: [1500, 2800, 4500], period: 'شهريًا',
      descriptions: ['حضور متّسق من الخطوة الأولى.', 'مساحة أوسع للمحتوى والتفاعل.', 'حضور متكامل لطموح أكبر.'],
      features: [
        ['منصتان للتواصل الاجتماعي', '12 منشورًا شهريًا', 'كتابة المحتوى والتصميم الجرافيكي', 'تقويم محتوى وجدولة النشر', 'تقرير أداء شهري أساسي', 'حتى جولتي تعديل'],
        ['حتى 3 منصات', '16 منشورًا شهريًا', 'حتى 4 فيديوهات قصيرة من لقطات العميل', 'كتابة وتصميم وجدولة المحتوى', 'تقويم محتوى شهري', 'تقرير أداء واجتماع مراجعة شهري'],
        ['حتى 4 منصات', '20 منشورًا شهريًا', 'حتى 8 فيديوهات قصيرة من لقطات العميل', 'استراتيجية محتوى وتقويم شهريان', 'إدارة التفاعل خلال ساعات العمل المتفق عليها', 'تقرير أداء واجتماع مراجعة شهري']
      ],
      terms: ['100٪ مقدمًا قبل بداية كل شهر. حتى جولتي تعديل.', 'الدفع شهريًا مقدمًا. المدة الأولية الموصى بها 3 أشهر.', 'الدفع شهريًا مقدمًا. المدة الأولية الموصى بها 3 أشهر.'],
      note: 'التصوير الاحترافي والميداني، وأتعاب المؤثرين، وميزانيات الإعلانات، واشتراكات الجهات الخارجية غير مشمولة.',
      payment: 'الخدمات الشهرية تُدفع مقدمًا بعد تأكيد نطاق العمل.'
    },
    ads: {
      label: 'الإعلانات والأداء', names: ['البداية', 'النمو', 'الاحترافية'], prices: [1000, 2000, 3500], period: 'شهريًا',
      descriptions: ['انطلاقة مركّزة لحملاتك.', 'اختبارات أوسع وقرارات أوضح.', 'إدارة متعمقة عبر قنوات متعددة.'],
      features: [
        ['منصة إعلانية واحدة', 'حتى حملتين', 'المتابعة والتحسين', 'تقرير أداء شهري'],
        ['حتى منصتين إعلانيتين', 'حتى 4 حملات', 'اختبار الجمهور والمواد الإعلانية', 'تحسين الأداء', 'تقرير شهري وتوصيات'],
        ['حتى 3 منصات إعلانية', 'حتى 6 حملات', 'تحسين واختبار مستمران', 'مراجعة تتبع التحويلات حيثما توفر', 'تقرير شهري مفصّل']
      ],
      terms: Array(3).fill('الدفع شهريًا مقدمًا.'),
      note: 'الإنفاق الإعلاني غير مشمول، ويُفضّل أن يدفعه العميل مباشرةً إلى المنصة.',
      payment: 'أتعاب الإدارة منفصلة عن ميزانية الإعلان. الدفع شهريًا مقدمًا.'
    },
    brand: {
      label: 'الهوية البصرية', names: ['الشعار الأساسي', 'الهوية البصرية', 'الهوية الاحترافية'], prices: [900, 2500, 5500], period: 'للمشروع',
      descriptions: ['علامة واضحة تبدأ بها.', 'لغة بصرية تجمع تفاصيلك.', 'هوية شاملة عبر نقاط التواصل.'],
      features: [
        ['الشعار الرئيسي', 'تنويعات لونية أساسية', 'ملفات PNG وSVG', 'حتى جولتي تعديل'],
        ['الشعار', 'ألوان العلامة والخطوط', 'إرشادات أساسية', 'التطبيقات الأساسية', 'حتى جولتي تعديل'],
        ['هوية بصرية شاملة', 'إرشادات موسّعة', 'التطبيقات والأصول المتفق عليها', 'صيغ الملفات النهائية المتفق عليها', 'حتى جولتي تعديل']
      ],
      terms: Array(3).fill('50٪ مقدمًا، و50٪ قبل تسليم الملفات النهائية. حتى جولتي تعديل.'),
      note: 'تُحدّد التطبيقات والأصول وصيغ الملفات المتفق عليها في عرض السعر.',
      payment: '50٪ عند البداية، و50٪ قبل تسليم الملفات النهائية.'
    },
    web: {
      label: 'تصميم وتطوير المواقع', names: ['صفحة هبوط', 'موقع الأعمال', 'موقع مخصص'], prices: [2500, 5500, 10000], period: 'للمشروع · ابتداءً من',
      descriptions: ['صفحة واحدة لهدف واضح.', 'واجهة متكاملة لنشاطك.', 'تجربة مبنية على متطلباتك.'],
      features: [
        ['صفحة هبوط متجاوبة واحدة', 'نموذج تواصل أو جمع بيانات العملاء', 'إعداد أساسي لمحركات البحث', 'تصميم ملائم للجوال', 'حتى جولتي تعديل', 'مدة تقديرية: 1–2 أسبوع بعد استلام المحتوى'],
        ['حتى 5 صفحات أساسية', 'تصميم متجاوب ونموذج تواصل', 'روابط منصات التواصل', 'تحسين تقني أساسي لمحركات البحث', 'اختبار قبل الإطلاق وحتى جولتي تعديل', 'مدة تقديرية: 2–4 أسابيع بعد استلام المحتوى'],
        ['واجهات ووظائف مخصصة', 'صفحات وميزات يحددها النطاق', 'التكاملات والنماذج المتفق عليها', 'اختبار وتسليم موثّق', 'السعر النهائي والمدة بعد تحليل المتطلبات']
      ],
      terms: Array(3).fill('40٪ عند التعاقد، و30٪ عند اعتماد التصميم، و30٪ بعد الاختبار وقبل التسليم أو الإطلاق.'),
      note: 'النطاقات والاستضافة والإضافات وواجهات البرمجة المدفوعة غير مشمولة. تُؤكّد المدة بعد استلام المحتوى وتحديد النطاق.',
      payment: 'دفعات المشروع: 40٪ عند التعاقد، 30٪ عند اعتماد التصميم، 30٪ قبل التسليم أو الإطلاق.'
    },
    consult: {
      label: 'الاستشارات والاستراتيجية', names: ['جلسة استشارية', 'خطة 90 يومًا', 'استراتيجية شاملة'], prices: [400, 2000, 4500], periods: ['للجلسة', 'للخطة', 'للمشروع'],
      descriptions: ['وضوح يساعدك على القرار.', 'خطوات عملية للمرحلة القادمة.', 'اتجاه متكامل لعلامتك وقنواتها.'],
      features: [
        ['جلسة واحدة لمدة 60 دقيقة', 'توصيات عملية', 'نقاط عمل للمتابعة'],
        ['مراجعة النشاط والتسويق', 'توصيات القنوات والأهداف', 'خطة عمل لـ90 يومًا', 'توصيات المحتوى والحملات', 'مؤشرات الأداء الرئيسية'],
        ['التموضع والاستراتيجية التسويقية', 'تحليل الجمهور والقنوات', 'استراتيجية المحتوى', 'توصيات الإعلانات', 'إطار القياس ومؤشرات الأداء الرئيسية']
      ],
      terms: ['الدفع مقدمًا عند الحجز، بعد تأكيد الموعد.', '50٪ مقدمًا، و50٪ عند التسليم.', '50٪ مقدمًا، و50٪ عند التسليم.'],
      note: 'الجلسة والخطة والاستراتيجية خدمات مستقلة محددة النطاق، وليست اشتراكات شهرية.',
      payment: 'الجلسة تُدفع عند الحجز. الخطط والاستراتيجية: 50٪ مقدمًا و50٪ عند التسليم.'
    }
  };

  const planHighlights = {
    social: ['12 منشورًا على منصتين', '16 منشورًا + حتى 4 فيديوهات', '20 منشورًا + حتى 8 فيديوهات'],
    ads: ['منصة واحدة · حتى حملتين', 'حتى منصتين · حتى 4 حملات', 'حتى 3 منصات · حتى 6 حملات'],
    brand: ['شعار أساسي وملفات PNG وSVG', 'شعار وألوان وخطوط', 'هوية شاملة وإرشادات موسّعة'],
    web: ['صفحة هبوط متجاوبة واحدة', 'حتى 5 صفحات أساسية', 'وظائف وتكاملات حسب النطاق'],
    consult: ['جلسة استشارية لمدة 60 دقيقة', 'خطة عمل لـ90 يومًا', 'استراتيجية تسويقية شاملة']
  };
  const comparisonRows = {
    social: [
      ['المنصات', 'منصتان', 'حتى 3 منصات', 'حتى 4 منصات'],
      ['المنشورات الشهرية', '12 منشورًا', '16 منشورًا', '20 منشورًا'],
      ['الفيديوهات من لقطات العميل', 'غير مذكورة في الباقة', 'حتى 4 فيديوهات قصيرة', 'حتى 8 فيديوهات قصيرة'],
      ['التقرير والمراجعة', 'تقرير شهري أساسي', 'تقرير واجتماع شهري', 'تقرير واجتماع شهري'],
      ['الدفع', '100٪ مقدمًا كل شهر', 'شهريًا مقدمًا؛ 3 أشهر مدة موصى بها', 'شهريًا مقدمًا؛ 3 أشهر مدة موصى بها']
    ],
    ads: [
      ['المنصات الإعلانية', 'منصة واحدة', 'حتى منصتين', 'حتى 3 منصات'],
      ['عدد الحملات', 'حتى حملتين', 'حتى 4 حملات', 'حتى 6 حملات'],
      ['الاختبار والتحسين', 'متابعة وتحسين', 'اختبار الجمهور والمواد الإعلانية', 'تحسين واختبار مستمران ومراجعة التتبع حيثما توفر'],
      ['التقارير', 'تقرير شهري', 'تقرير شهري وتوصيات', 'تقرير شهري مفصّل'],
      ['الدفع', 'شهريًا مقدمًا', 'شهريًا مقدمًا', 'شهريًا مقدمًا']
    ],
    brand: [
      ['نطاق الهوية', 'الشعار الرئيسي وتنويعات لونية أساسية', 'الشعار والألوان والخطوط والتطبيقات الأساسية', 'هوية شاملة وتطبيقات وأصول متفق عليها'],
      ['الإرشادات', 'غير مذكورة في الباقة', 'إرشادات أساسية', 'إرشادات موسّعة'],
      ['الملفات النهائية', 'PNG وSVG', 'تُحدّد في عرض السعر', 'صيغ متفق عليها في عرض السعر'],
      ['التعديلات', 'حتى جولتين', 'حتى جولتين', 'حتى جولتين'],
      ['الدفع', '50٪ مقدمًا و50٪ قبل التسليم', '50٪ مقدمًا و50٪ قبل التسليم', '50٪ مقدمًا و50٪ قبل التسليم']
    ],
    web: [
      ['الصفحات', 'صفحة هبوط واحدة', 'حتى 5 صفحات أساسية', 'يحددها نطاق المشروع'],
      ['النماذج والتكاملات', 'نموذج تواصل أو جمع بيانات', 'نموذج تواصل وروابط اجتماعية', 'التكاملات والنماذج المتفق عليها'],
      ['المدة بعد استلام المحتوى', '1–2 أسبوع تقديريًا', '2–4 أسابيع تقديريًا', 'بعد تحليل المتطلبات'],
      ['التعديلات', 'حتى جولتين', 'حتى جولتين', 'يحددها عرض السعر'],
      ['الدفعات', '40٪ عند التعاقد / 30٪ عند اعتماد التصميم / 30٪ قبل التسليم', '40٪ عند التعاقد / 30٪ عند اعتماد التصميم / 30٪ قبل التسليم', '40٪ عند التعاقد / 30٪ عند اعتماد التصميم / 30٪ قبل التسليم']
    ],
    consult: [
      ['نوع الخدمة', 'جلسة واحدة لمدة 60 دقيقة', 'خطة عمل لـ90 يومًا', 'استراتيجية تسويقية شاملة'],
      ['نطاق العمل', 'توصيات عملية ونقاط عمل للمتابعة', 'مراجعة النشاط والقنوات والأهداف والمحتوى والحملات', 'التموضع والجمهور والقنوات والمحتوى والإعلانات'],
      ['المخرجات', 'نقاط عمل للمتابعة', 'خطة عمل ومؤشرات أداء رئيسية', 'استراتيجية وإطار قياس ومؤشرات أداء رئيسية'],
      ['الدفع', 'مقدمًا عند الحجز', '50٪ مقدمًا و50٪ عند التسليم', '50٪ مقدمًا و50٪ عند التسليم']
    ]
  };

  const pricing = document.getElementById('pricing');
  const tabs = [...document.querySelectorAll('[data-category]')];
  const compareToggle = document.getElementById('compare-toggle');
  const comparison = document.getElementById('plan-comparison');
  let selectedCategory = 'social';
  function renderComparison(category) {
    if (!comparison) return;
    const data = packages[category];
    const prices = data.prices.map((price, index) => `${money(price)} ر.س · ${data.periods?.[index] || data.period}`);
    const rows = [['السعر وطريقة احتسابه', ...prices], ...comparisonRows[category]];
    comparison.innerHTML = `<div class="comparison-scroll" role="region" tabindex="0" aria-label="مقارنة باقات ${data.label}، يمكن التمرير أفقيًا"><table class="comparison-table"><caption>مقارنة باقات ${data.label}</caption><thead><tr><th scope="col">التفاصيل</th>${data.names.map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${row[0]}</th>${row.slice(1).map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  compareToggle?.addEventListener('click', () => {
    if (!comparison) return;
    const expanded = compareToggle.getAttribute('aria-expanded') !== 'true';
    compareToggle.setAttribute('aria-expanded', String(expanded));
    compareToggle.textContent = expanded ? 'العودة إلى الباقات' : 'قارن الباقات';
    if (pricing) pricing.hidden = expanded;
    comparison.hidden = !expanded;
  });
  function renderPricing(category) {
    if (!pricing || !packages[category]) return;
    selectedCategory = category;
    const data = packages[category];
    pricing.innerHTML = data.names.map((name, index) => `
      <article class="plan ${index === 1 ? 'featured' : ''}">
        <div class="plan-top"><span class="plan-index">0${index + 1}</span>${index === 1 ? '<span class="plan-tag">للخطوة التالية</span>' : ''}</div>
        <h3>${name}</h3><p class="plan-description">${data.descriptions[index]}</p>
        <div class="price"><span dir="ltr">${money(data.prices[index])}</span><span class="price-unit"><small>ر.س</small><span>${data.periods?.[index] || data.period}</span></span></div>
        <p class="plan-key">${planHighlights[category][index]}</p>
        <ul class="plan-features">${data.features[index].map(feature => `<li>${feature}</li>`).join('')}</ul>
        <button type="button" class="button plan-button ${index === 1 ? '' : 'button-outline'}" data-plan-index="${index}" aria-label="تفاصيل وطلب باقة ${name} — ${data.label}" aria-haspopup="dialog" aria-controls="order-dialog"><span>تفاصيل وطلب الباقة</span><span aria-hidden="true">↗</span></button>
      </article>`).join('');
    document.getElementById('plan-note')?.replaceChildren(document.createTextNode(data.note));
    document.getElementById('plan-terms')?.replaceChildren(document.createTextNode(data.payment));
    renderComparison(category);
    tabs.forEach(tab => { const active = tab.dataset.category === category; tab.classList.toggle('active', active); tab.setAttribute('aria-pressed', String(active)); });
    if (!reducedMotion.matches && typeof pricing.animate === 'function') pricing.animate([{ opacity: 0.25, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => renderPricing(tab.dataset.category));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowLeft') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowRight') next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next === undefined) return;
      event.preventDefault(); tabs[next].focus(); renderPricing(tabs[next].dataset.category);
    });
  });
  document.querySelectorAll('[data-service-category]').forEach(link => {
    link.addEventListener('click', () => {
      // Preserve native anchor scrolling while showing the relevant packages.
      renderPricing(link.dataset.serviceCategory);
    });
  });

  const mobileCta = document.getElementById('mobile-cta');
  let contactVisible = false;
  function updateMobileCta() {
    if (mobileCta) mobileCta.hidden = contactVisible || Boolean(document.querySelector('dialog[open]'));
  }
  // Native dialogs provide keyboard focus containment and Escape dismissal.
  function bindDialog(dialog, closeSelector) {
    if (!dialog) return () => {};
    let trigger = null;
    dialog.querySelectorAll(closeSelector).forEach(button => button.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (!document.querySelector('dialog[open]')) document.body.classList.remove('dialog-open');
      updateMobileCta();
      trigger?.focus({ preventScroll: true });
    });
    return origin => { trigger = origin; dialog.showModal(); document.body.classList.add('dialog-open'); updateMobileCta(); };
  }
  const orderDialog = document.getElementById('order-dialog');
  const showOrder = bindDialog(orderDialog, '[data-close-dialog]');
  pricing?.addEventListener('click', event => {
    const trigger = event.target.closest('[data-plan-index]');
    if (!trigger) return;
    const index = Number(trigger.dataset.planIndex);
    const data = packages[selectedCategory];
    if (!Number.isInteger(index) || index < 0 || index > 2) return;
    const sourcePlan=data.sourcePlans?.[index];
    const title = `${data.label} — ${sourcePlan?.name ?? data.names[index]}`;
    const period = sourcePlan?.period || data.periods?.[index] || data.period;
    const message = `مرحبًا GROWZA، أود طلب ${title}.\nالسعر الاسترشادي: ${money(data.prices[index])} ر.س (${period}).\nأرجو تأكيد نطاق العمل والضريبة والسعر النهائي، ثم إرسال رابطًا آمنًا للدفع.`;
    if (!orderDialog || typeof orderDialog.showModal !== 'function') { window.open(whatsappUrl(message), '_blank', 'noopener,noreferrer'); return; }
    document.getElementById('order-title').textContent = title;
    document.getElementById('order-price').textContent = `${money(data.prices[index])} ر.س · ${period}`;
    document.getElementById('order-features').replaceChildren(...(sourcePlan?.features ?? data.features[index]).map(feature => { const item = document.createElement('li'); item.textContent = feature; return item; }));
    document.getElementById('order-terms').textContent = `${data.terms[index]} ${data.note} الأسعار استرشادية؛ تُؤكّد الضريبة والقيمة النهائية في عرض السعر.`;
    document.getElementById('order-site').onclick = () => {
      if (submitting) return;
      const service = form.elements.namedItem('service');
      const brief = form.elements.namedItem('message');
      const prefix = 'طلب باقة ' + title + ' (' + document.getElementById('order-price').textContent + ')';
      const notes = previousPrefix && brief.value.startsWith(previousPrefix)
        ? brief.value.slice(previousPrefix.length).trimStart() : brief.value;
      const next = prefix + '\n' + notes;
      if (next.length > brief.maxLength) {
        document.getElementById('order-terms').textContent = 'اختصر نبذة المشروع قليلًا لإضافة الباقة دون حذف تفاصيلك.';
        return;
      }
      service.value = data.label.startsWith('الاستشارات') ? 'الاستشارات' : data.label;
      brief.value = next;
      previousPrefix = prefix;
      brief.dispatchEvent(new Event('input', {bubbles:true}));
      service.dispatchEvent(new Event('input', {bubbles:true}));
      orderDialog.close();
      location.hash = 'contact';
      requestAnimationFrame(() => {
        form.scrollIntoView({block:'center'});
        form.elements.namedItem('name').focus({preventScroll:true});
      });
    };
    document.getElementById('order-link').href = whatsappUrl(message);
    showOrder(trigger);
  });
  const workDialog = document.getElementById('work-dialog');
  const showWork = bindDialog(workDialog, '[data-close-work]');
  const cases = {
    campaign: {
      summary: 'تُظهر لوحة الحملات الفترة من 1 أغسطس إلى 1 نوفمبر 2026 بتوقيت PST: إنفاقًا إعلانيًا وقيمة شراء وعدد عمليات شراء والعائد المسجّل على الإنفاق. هذه قراءة للأرقام الظاهرة في اللقطة ضمن نطاقها الزمني.',
      metrics: [['21,841.33 ر.س', 'الإنفاق الإعلاني'], ['540,748.32 ر.س', 'قيمة الشراء المسجّلة'], ['728', 'عمليات الشراء'], ['24.76', 'العائد على الإنفاق الإعلاني (ROAS)']]
    },
    store: {
      summary: 'تُظهر لوحة المتجر ملخص يونيو 2026، بما فيه صافي المبيعات وعدد الطلبات ونسبة تحقيق هدف المبيعات. الأرقام تخص الفترة الظاهرة، ولا تعني أن الحملات وحدها سببت كامل المبيعات.',
      metrics: [['36,492.06 ر.س', 'صافي المبيعات'], ['28', 'عدد الطلبات'], ['104٪', 'تحقيق هدف المبيعات']]
    }
  };
  document.querySelectorAll('[data-work-image]').forEach(button => button.addEventListener('click', () => {
    if (!workDialog || typeof workDialog.showModal !== 'function') return;
    const image = document.getElementById('work-image');
    image.src = button.dataset.workImage;
    image.alt = button.dataset.workTitle || 'لقطة من أعمال GROWZA';
    document.getElementById('work-caption').textContent = image.alt;
    const caseData = cases[button.dataset.case];
    document.getElementById('work-summary')?.replaceChildren(document.createTextNode(caseData?.summary || 'لقطة من لوحة العمل ضمن الفترة ونطاق البيانات الظاهرين.'));
    const metrics = document.getElementById('work-metrics');
    if (metrics) metrics.innerHTML = caseData ? caseData.metrics.map(([value, label]) => `<div class="case-metric"><strong dir="ltr">${value}</strong><span>${label}</span></div>`).join('') : '';
    showWork(button);
  }));
  renderPricing('social');
  // Server-only bridge credentials never reach the browser. Incoming labels are escaped
  // before entering existing template-based cards and comparison/dialog views.
  const safePlanText=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function catalogUnavailable(){
    const note=document.createElement('p');
    note.setAttribute('role','status');
    note.className='section-intro';
    note.textContent='تعذّر تحديث الباقات الآن. الأسعار المعروضة استرشادية، تواصل معنا لتأكيد السعر قبل الدفع.';
    document.querySelector('#plans .tabs')?.before(note);
  }
  void fetch('/api/v1/site/catalog',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)}).then(async response=>{if(!response.ok)return catalogUnavailable();const result=await response.json();if(!Array.isArray(result.data?.plans))return catalogUnavailable();
    const copy=result.data.content||{};
    const targets={intro:'.hero-copy .intro',services:'#services .section-intro',work:'#work .section-intro',pricing:'#plans .section-intro',about:'#about-title + p',aboutMore:'#about-title + p + p'};
    for(const key of ['social','ads','brand','web','consult'])targets[key]='[data-service-category="'+key+'"] p';
    const setCopy=(element,key)=>{if(element&&typeof copy[key]==='string'&&copy[key].trim())element.textContent=copy[key];};
    for(const [key,selector] of Object.entries(targets))setCopy(document.querySelector(selector),key);
    document.querySelectorAll('.faq-answer p').forEach((item,i)=>setCopy(item,'faq'+(i+1)));
    setCopy(document.querySelector('#hero-heading span'),'accent');
    const first=document.querySelector('#hero-heading')?.firstChild;
    if(first?.nodeType===3)setCopy(first,'headline');
    const plans=result.data.plans;if(plans.length>30)return;
    for(const plan of plans){if(!Object.hasOwn(packages,plan.category)||![0,1,2].includes(plan.slot)||!Number.isSafeInteger(plan.price_minor)||plan.price_minor<0||plan.price_minor>100000000||typeof plan.name!=='string'||typeof plan.description!=='string'||!Array.isArray(plan.features)||!plan.features.every(f=>typeof f==='string'))return;}
    for(const plan of plans){const data=packages[plan.category],i=plan.slot;data.sourcePlans??={};data.sourcePlans[i]=plan;
      if(typeof plan.period==='string'&&plan.period){data.periods??=[];data.periods[i]=safePlanText(plan.period);}
      if(typeof plan.terms==='string'&&plan.terms)data.terms[i]=plan.terms;
      data.names[i]=safePlanText(plan.name);data.prices[i]=plan.price_minor/100;data.descriptions[i]=safePlanText(plan.description);data.features[i]=plan.features.map(safePlanText);planHighlights[plan.category][i]=data.features[i][0]||'';}
    for(const category of new Set(plans.map(p=>p.category))){const data=packages[category];comparisonRows[category]=Array.from({length:Math.max(...data.features.map(v=>v.length))},(_,i)=>['الميزة '+(i+1),...data.features.map(features=>features[i]||'—')]);}
    renderPricing(selectedCategory);if(plans.length)installAnalyticsChoice();
  }).catch(catalogUnavailable);
  // Call only after the site's consent UI records analytics consent. No fingerprint,
  // email, query string, cookie or persistent visitor ID is sent.
  function installAnalyticsChoice(){
    const key='growza-analytics-consent';let recorded=false;
    const record=()=>{if(recorded)return;recorded=true;void window.GrowzaAnalytics.recordPageView({consent:true}).catch(()=>{});};
    let accepted=false;try{accepted=localStorage.getItem(key)==='yes';}catch{}if(accepted)record();
    const footer=document.querySelector('footer .container');if(!footer)return;
    const settings=document.createElement('details');settings.className='analytics-choice';const summary=document.createElement('summary');summary.textContent='تفضيلات قياس الزيارات';settings.append(summary);
    const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=accepted;label.append(input,document.createTextNode('أوافق على تسجيل مشاهدة الصفحة لتحسين الموقع، دون إرسال بريدي أو رقم هاتفي أو معرّف زائر دائم.'));settings.append(label);
    const save=document.createElement('button');save.type='button';save.className='button button-outline small';save.textContent='حفظ التفضيل';const status=document.createElement('p');status.setAttribute('role','status');save.addEventListener('click',()=>{try{localStorage.setItem(key,input.checked?'yes':'no');}catch{}if(input.checked)record();status.textContent=input.checked?'تم السماح بقياس الزيارات.':'تم إيقاف القياس للزيارات القادمة.';});settings.append(save,status);footer.append(settings);
  }
  window.GrowzaAnalytics={recordPageView:async({consent=false}={})=>{if(consent!==true)return false;const response=await fetch('/api/v1/site/view',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,event_id:crypto.randomUUID(),path:location.pathname}),credentials:'omit'});return response.ok;}};


  const menuToggle = document.getElementById('menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');
  function closeMenu(restoreFocus = false) {
    if (!mobileNav || !menuToggle) return;
    mobileNav.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false'); menuToggle.setAttribute('aria-label', 'فتح القائمة');
    document.body.classList.remove('menu-open');
    if (restoreFocus) menuToggle.focus();
  }
  menuToggle?.addEventListener('click', () => {
    if (!mobileNav) return;
    if (menuToggle.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
    mobileNav.hidden = false;
    menuToggle.setAttribute('aria-expanded', 'true'); menuToggle.setAttribute('aria-label', 'إغلاق القائمة');
    document.body.classList.add('menu-open');
  });
  mobileNav?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => closeMenu()));
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') closeMenu(true); });
  matchMedia('(min-width: 901px)').addEventListener('change', event => { if (event.matches) closeMenu(); });
  document.addEventListener('click', event => {
    if (menuToggle?.getAttribute('aria-expanded') !== 'true') return;
    if (!mobileNav.contains(event.target) && !menuToggle.contains(event.target)) closeMenu();
  });

  const form = document.getElementById('request');
  const status = document.getElementById('form-status');
  const submitButton = form?.querySelector('[type=submit]');
  const submitLabel = submitButton?.querySelector('.submit-label');
  submitButton?.removeAttribute('disabled');
  const fields = form ? [...form.querySelectorAll('input, textarea, select')] : [];
  let submitting = false;
  let saved = false;
  let previousPrefix = '';
  let requestId = null;
  function setFormStatus(kind, text, reference) {
    if (!status) return;
    status.className = kind ? `is-${kind}` : '';
    status.replaceChildren(document.createTextNode(text));
    if (reference) {
      const strong = document.createElement('strong');
      strong.className = 'lead-reference';
      strong.textContent = ` ${reference} `;
      status.append(strong);
    }
    if (kind === 'success' || kind === 'error') {
      const link = document.createElement('a');
      link.className = 'status-whatsapp';
      link.href = whatsappUrl(reference ? `مرحبًا GROWZA، أود متابعة طلبي رقم ${reference}.` : 'مرحبًا GROWZA، تعذر عليّ تأكيد حفظ طلب الموقع وأود التواصل بشأن مشروعي.');
      link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = reference ? 'متابعة عبر واتساب (اختياري)' : 'التواصل عبر واتساب بشكل منفصل';
      status.append(document.createElement('br'), link);
    }
  }
  function clearFieldState(field) {
    field.setCustomValidity('');
    field.removeAttribute('aria-invalid');
    if (submitting) return;
    requestId = null;
    saved = false;
    setFormStatus('', '');
    if (submitButton) submitButton.disabled = false;
    if (submitLabel) submitLabel.textContent = 'أرسل طلبك';
  }
  fields.forEach(field => {
    field.addEventListener('invalid', () => {
      field.setAttribute('aria-invalid', 'true');
      const details = field.closest('details');
      if (details) details.open = true;
      setFormStatus('invalid', field.validity.customError ? field.validationMessage : 'يرجى استكمال الحقول المطلوبة، وبريد إلكتروني صحيح، والموافقة على حفظ الطلب.');
    });
    field.addEventListener('input', () => clearFieldState(field));
    field.addEventListener('change', () => clearFieldState(field));
  });
  form?.addEventListener('reset', () => fields.forEach(clearFieldState));
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting || saved) return;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const business = String(data.get('business') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    const service = String(data.get('service') || '').trim();
    const message = String(data.get('message') || '').trim();
    const phoneField = form.elements.namedItem('phone');
    for (const [key, minimum, label] of [['name', 2, 'الاسم'], ['email', 3, 'البريد الإلكتروني'], ['service', 1, 'الخدمة'], ['message', 5, 'نبذة المشروع']]) {
      const field = form.elements.namedItem(key);
      if (field && String(data.get(key) || '').trim().length < minimum) {
        field.setCustomValidity(`يرجى استكمال ${label}${minimum > 1 ? ` (${minimum} أحرف على الأقل)` : ''}.`); field.reportValidity(); return;
      }
    }
    const phoneDigits = phone.replace(/[^\d\u0660-\u0669\u06F0-\u06F9]/g, '');
    if (phoneField && phone && (!/^[+\d\s()\-\u0660-\u0669\u06F0-\u06F9]{7,25}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15)) {
      phoneField.setCustomValidity('يرجى إدخال رقم تواصل صحيح، مع رمز الدولة إن أمكن.'); phoneField.reportValidity(); return;
    }
    if (!form.reportValidity()) return;
    if (!requestId) requestId = crypto.randomUUID();
    const payload = { name, email, phone, business, service, message, consent: data.get('consent') === 'on', website: String(data.get('website') || ''), request_id: requestId };
    submitting = true;
    const previousDisabled = fields.map(field => [field, field.disabled]);
    fields.forEach(field => { field.disabled = true; });
    submitButton.disabled = true;
    form.setAttribute('aria-busy', 'true');
    if (submitLabel) submitLabel.textContent = 'جارٍ حفظ طلبك…';
    setFormStatus('pending', 'نحفظ طلبك الآن. يرجى الانتظار.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/api/v1/leads', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, credentials: 'same-origin', body: JSON.stringify(payload), signal: controller.signal });
      let result;
      try { result = await response.json(); } catch { throw new Error('الخدمة لم ترسل تأكيدًا صالحًا. أعد المحاولة.'); }
      if (!response.ok) {
        const error = new Error(result.error?.message || 'تعذر تأكيد حفظ الطلب. يرجى إعادة المحاولة.');
        error.fields = result.error?.fields;
        throw error;
      }
      if (!result.data?.id || typeof result.data?.reference !== 'string') throw new Error('لم يصل رقم مرجعي لتأكيد الحفظ. أعد المحاولة.');
      saved = true;
      requestId = null;
      setFormStatus('success', 'تم حفظ طلبك بنجاح. رقم المتابعة:', result.data.reference);
      if (submitLabel) submitLabel.textContent = 'تم استلام طلبك';
    } catch (error) {
      let firstInvalid = null;
      for (const [key, value] of Object.entries(error.fields || {})) {
        const field = form.elements.namedItem(key);
        if (field && key !== 'website') {
          field.setCustomValidity(Array.isArray(value) ? value.join(' ') : String(value));
          field.setAttribute('aria-invalid', 'true');
          if (!firstInvalid) firstInvalid = field;
        }
      }
      // Restore fields before reporting server-side validation, including optional disclosures.
      previousDisabled.forEach(([field, disabled]) => { field.disabled = disabled; });
      firstInvalid?.reportValidity();
      const reason = error.name === 'AbortError' ? 'انتهت مهلة الانتظار قبل وصول التأكيد.' : error.name === 'TypeError' ? 'تعذر الاتصال بخدمة الطلبات.' : error.message;
      setFormStatus('error', `${reason} لم نتمكن من تأكيد الحفظ؛ يمكنك إعادة المحاولة بأمان دون تغيير البيانات.`);
      if (submitLabel) submitLabel.textContent = 'أعد إرسال الطلب';
    } finally {
      clearTimeout(timer);
      previousDisabled.forEach(([field, disabled]) => { field.disabled = disabled; });
      submitting = false;
      submitButton.disabled = saved;
      form.removeAttribute('aria-busy');
    }
  });

  const revealItems = [...document.querySelectorAll('[data-reveal]')];
  if (!reducedMotion.matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    revealItems.forEach(item => { item.classList.add('reveal-ready'); observer.observe(item); });
    reducedMotion.addEventListener('change', event => {
      if (event.matches) { revealItems.forEach(item => item.classList.add('is-visible')); observer.disconnect(); }
    });
  }
  const header = document.getElementById('site-header');
  const progress = document.getElementById('scroll-progress');
  const backTop = document.getElementById('back-top');
  let scrollTicking = false;
  function updateScroll() {
    const top = window.scrollY;
    const maximum = document.documentElement.scrollHeight - window.innerHeight;
    header?.classList.toggle('scrolled', top > 35);
    if (progress) progress.style.transform = `scaleX(${maximum > 0 ? Math.min(top / maximum, 1) : 0})`;
    if (backTop) { const show = top > 700; backTop.classList.toggle('visible', show); backTop.tabIndex = show ? 0 : -1; backTop.setAttribute('aria-hidden', String(!show)); }
    scrollTicking = false;
  }
  window.addEventListener('scroll', () => { if (!scrollTicking) { requestAnimationFrame(updateScroll); scrollTicking = true; } }, { passive: true });
  window.addEventListener('resize', updateScroll, { passive: true });
  backTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' }));
  updateScroll();
  if ('IntersectionObserver' in window) {
    const contact = document.getElementById('contact');
    if (contact) {
      const contactObserver = new IntersectionObserver(entries => {
        contactVisible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.15;
        updateMobileCta();
      }, { threshold: [0, 0.15] });
      contactObserver.observe(contact);
    }
    const sectionObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      document.querySelectorAll('nav a[href^="#"]').forEach(link => {
        if (link.getAttribute('href') === `#${entry.target.id}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }), { rootMargin: '-15% 0px -65% 0px', threshold: 0 });
    document.querySelectorAll('main section[id]').forEach(section => sectionObserver.observe(section));
  }
  updateMobileCta();
})();

