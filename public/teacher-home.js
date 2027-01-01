/* ترتيب الصفحة الرئيسية للمعلم — معاينة
   يعيد ترتيب بطاقات لوحة المعلم فقط، دون حذف أي وظيفة:
   رسائل أولياء الأمور، طلابي، المتاحون، المتابعة السريعة،
   الإجراءات السريعة، الاقتراحات الذكية (مطوية).
   ويضيف بحثًا في قائمة الطلاب، ويطوي ما لا يلزم يوميًا
   في صف الطالب (الفئة العمرية، تحليل AI، خطة مخصصة، إزالة)
   خلف زر «المزيد». كل شيء قابل للعكس بحذف هذا الملف وسطر تحميله. */

function thCardByHeading(text) {
  return [...document.querySelectorAll('#app .card')].find(c => {
    const h = c.querySelector('h3');
    return h && h.textContent.includes(text);
  });
}

function thMakeCollapsible(card, key) {
  if (!card || card.dataset.thCollapsible) return;
  card.dataset.thCollapsible = '1';
  const h = card.querySelector('h3');
  if (!h) return;
  const body = document.createElement('div');
  body.id = key + 'Body';
  body.style.display = 'none';
  [...card.children].forEach(el => { if (el !== h) body.appendChild(el); });
  card.appendChild(body);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '▾ عرض';
  btn.style.cssText = 'background:none;border:none;cursor:pointer;font-family:inherit;font-size:13px;color:#0891B2;margin-inline-start:8px;';
  btn.onclick = () => {
    const open = body.style.display === 'none';
    body.style.display = open ? 'block' : 'none';
    btn.textContent = open ? '▴ طي' : '▾ عرض';
  };
  h.appendChild(btn);
}

function thStudentRows(myCard) {
  if (!myCard) return;
  // بحث سريع في الطلاب
  if (!myCard.querySelector('#thStudentSearch')) {
    const input = document.createElement('input');
    input.id = 'thStudentSearch';
    input.type = 'search';
    input.placeholder = '🔎 ابحث باسم الطالب...';
    input.style.cssText = 'width:100%;padding:10px;border-radius:10px;border:1.5px solid var(--line);font-family:inherit;font-size:14px;margin-bottom:12px;box-sizing:border-box;';
    input.oninput = () => {
      const q = input.value.trim();
      myCard.querySelectorAll('.student-row').forEach(row => {
        row.style.display = !q || row.textContent.includes(q) ? '' : 'none';
      });
    };
    const container = myCard.querySelector('#studentsListContainer');
    if (container) container.before(input);
  }
  // طي ما لا يلزم يوميًا في صف كل طالب خلف «المزيد»
  myCard.querySelectorAll('.student-row').forEach(row => {
    if (row.dataset.thMore) return;
    const extraBtns = [...row.querySelectorAll('button')].filter(b =>
      /^(prog_|plan_|rem_)/.test(b.id || ''));
    const ageWrap = row.querySelector('select[id^="age_"]')?.closest('div');
    if (!extraBtns.length && !ageWrap) return;
    row.dataset.thMore = '1';
    const more = document.createElement('div');
    more.style.cssText = 'display:none;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center;';
    if (ageWrap) more.appendChild(ageWrap);
    extraBtns.forEach(b => more.appendChild(b));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn btn-soft btn-sm';
    toggle.textContent = 'المزيد ▾';
    toggle.onclick = () => {
      const open = more.style.display === 'none';
      more.style.display = open ? 'flex' : 'none';
      toggle.textContent = open ? 'المزيد ▴' : 'المزيد ▾';
    };
    const btnRow = row.querySelector('button[id^="diag_"]')?.parentElement;
    if (btnRow) { btnRow.appendChild(toggle); row.appendChild(more); }
  });
}

let thOrdering = false;
function thArrangeTeacherHome() {
  if (thOrdering) return;
  if (window.state?.view !== 'teacher-dashboard') return;
  const app = document.querySelector('#app');
  const summary = app?.querySelector('.summary-dashboard');
  if (!app || !summary) return;

  const messages = document.querySelector('#parentMessagesCard');
  const myCard = thCardByHeading('قائمة طلابك المضافين');
  const freeCard = thCardByHeading('الطلاب المتاحون للإضافة');
  const followUp = thCardByHeading('متابعة سريعة');
  const actions = thCardByHeading('الإجراءات السريعة');
  const adaptive = thCardByHeading('اقتراحات ذكية لكل طالب');

  thStudentRows(myCard);
  thMakeCollapsible(adaptive, 'thAdaptive');
  // المتاحون بلا طلاب: بطاقة هادئة مطوية بدل مساحة فارغة
  if (freeCard && freeCard.textContent.includes('لا يوجد طلاب مستجدون')) {
    thMakeCollapsible(freeCard, 'thFree');
  }

  const order = [summary, messages, myCard, freeCard, followUp, actions, adaptive]
    .filter(Boolean);
  const current = [...app.children].filter(el => order.includes(el));
  if (current.length === order.length && current.every((el, i) => el === order[i])) return;
  thOrdering = true;
  order.forEach(el => app.appendChild(el));
  thOrdering = false;
}

const thObserver = new MutationObserver(() => thArrangeTeacherHome());
thObserver.observe(document.body, { childList: true, subtree: true });
thArrangeTeacherHome();
