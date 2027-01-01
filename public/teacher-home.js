/* ترتيب الصفحة الرئيسية للمعلم — معاينة (اقتراحات 1، 2، 5، 6، 8)
   يعيد ترتيب بطاقات لوحة المعلم دون حذف أي وظيفة:
   الإجراءات السريعة، «يومك» (الملخص + المتابعة السريعة مدموجين
   بلا أرقام مكررة)، رسائل أولياء الأمور (ظاهرة دائمًا بعددها،
   وهادئة عند صفر)، طلابي، المتاحون، الاقتراحات الذكية (مطوية).
   ويضيف بحثًا في الطلاب، ومعلومة سريعة في صف كل طالب (آخر جلسة
   معك، الحرف التالي المقترح، حالة تقييم الواجب)، وشارة بعدد
   المتاحين، وينقل «إدارة الموافقات» من الإجراءات السريعة إلى
   ملف المعلم (لا حذف؛ سجل موافقات أولياء الأمور باقٍ ويعمل).
   ويطوي ما لا يلزم يوميًا في صف الطالب خلف «المزيد».
   كل شيء قابل للعكس بحذف هذا الملف وسطر تحميله. */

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

/* اقتراح 2: دمج الملخص والمتابعة السريعة في بطاقة «يومك» واحدة.
   الأرقام الأربعة تبقى مرة واحدة، وسطر «طلابي/جلسات موثقة» المكرر
   في المتابعة يُحذف عرضًا فقط، وبقية المتابعة (لم يتدربوا، ناقصة
   التقييم، حروف تحتاج تركيزًا، إرسال تقرير لبريد طالب) تنتقل
   كما هي بعناصرها ومعالجاتها إلى داخل «يومك». */
function thMergeDayCard(summary, followUp) {
  if (!summary) return;
  if (!summary.querySelector('#thDayTitle')) {
    const title = document.createElement('h3');
    title.id = 'thDayTitle';
    title.textContent = '📅 يومك';
    title.style.cssText = 'grid-column:1/-1;margin:0;color:#075985;';
    summary.prepend(title);
  }
  if (!followUp || summary.dataset.thDayMerged) return;
  summary.dataset.thDayMerged = '1';
  const wrap = document.createElement('div');
  wrap.id = 'thDayFollowUp';
  wrap.style.cssText = 'grid-column:1/-1;border:2px solid #0EA5E9;background:#F0F9FF;border-radius:16px;padding:14px 16px;';
  [...followUp.children].forEach(el => {
    if (el.tagName === 'H3') return; // عنوان «متابعة سريعة» ذاب في «يومك»
    // حذف سطر الأرقام المكررة عرضًا: «طلابي: ن — جلسات موثقة: ن»
    el.querySelectorAll('div').forEach(d => {
      if (/طلابي:/.test(d.textContent) && /جلسات موثقة:/.test(d.textContent)) d.remove();
    });
    wrap.appendChild(el);
  });
  summary.appendChild(wrap);
  followUp.remove(); // بطاقة فارغة بعد نقل محتواها؛ لا وظيفة حذفت
}

/* اقتراح 6: معلومة صف الطالب من بيانات حقيقية البنية:
   آخر جلسة للمعلم مع الطالب (sessions)، الحرف التالي المقترح
   من تشخيص الطالب (أول حرف بحالة need/unclear بترتيب الحروف)،
   وحالة تقييم الواجب من رسائل ولي الأمر (parent_messages). */
let thDataPromise = null;
let thDataKey = '';
function thLoadTeacherData(summary) {
  const uid = window.state?.user?.uid;
  if (!uid || !window.db || !window.getDocs) return Promise.resolve(null);
  const key = uid + '|' + (summary ? 'dash' : '');
  // لوحة جديدة (عنصر ملخص مختلف) تعني بيانات جديدة لا مخزنة
  if (thDataPromise && thDataKey === key && thLoadTeacherData.el === summary) return thDataPromise;
  thDataKey = key;
  thLoadTeacherData.el = summary;
  thDataPromise = (async () => {
    const sessions = [], ratings = [];
    try {
      const sSnap = await window.getDocs(window.query(
        window.collection(window.db, 'sessions'), window.where('teacherId', '==', uid)));
      sSnap.forEach(d => sessions.push({ id: d.id, ...d.data() }));
    } catch (e) { /* المعلومة تظهر ناقصة بصدق ولا تكسر اللوحة */ }
    try {
      const mSnap = await window.getDocs(window.query(
        window.collection(window.db, 'parent_messages'), window.where('teacherId', '==', uid)));
      mSnap.forEach(d => {
        const m = d.data();
        if ((m.message || '').includes('تقييم ولي الأمر للتمارين المنزلية')) {
          ratings.push({ studentId: m.studentId, message: m.message, createdAt: m.createdAt || '' });
        }
      });
    } catch (e) { /* كما سبق */ }
    return { sessions, ratings };
  })();
  return thDataPromise;
}

function thFmtDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString('ar-SA', { dateStyle: 'medium' });
}

function thStudentInfoText(student, data) {
  const parts = [];
  const mine = (data?.sessions || []).filter(s => s.studentId === student.id);
  if (mine.length) {
    const last = [...mine].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')) ||
      (b.sessionNumber || 0) - (a.sessionNumber || 0))[0];
    // بطلب ابومعاذ: آخر جلسة بالحرف ونسبة الإتقان فقط، بلا تاريخ.
    parts.push('🕐 آخر جلسة معك: حرف ' + (last.letter || '—') +
      (typeof last.successRate === 'number' ? ' — إتقان ' + last.successRate + '%' : ''));
  } else {
    parts.push('🕐 لا جلسة معك بعد');
  }
  const diag = student.diagnostic || {};
  const letters = window.ALL_LETTERS || [];
  const next = letters.find(l => diag[l]?.status === 'need' || diag[l]?.status === 'unclear');
  if (next) parts.push('🔤 الحرف التالي المقترح: ' + next);
  else if (Object.keys(diag).length) parts.push('🔤 لا حروف تحتاج تدريبًا حاليًا');
  else parts.push('🔤 بحاجة تشخيص أولًا');
  const myRatings = (data?.ratings || []).filter(r => r.studentId === student.id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (myRatings.length) {
    const stars = (myRatings[0].message.match(/(\d)\/5 نجوم/) || [])[1];
    parts.push('⭐ تقييم الواجب: ' + (stars ? stars + '/5' : 'وصل بلا نجوم') +
      (thFmtDate(myRatings[0].createdAt) ? ' — ' + thFmtDate(myRatings[0].createdAt) : ''));
  } else {
    parts.push('⭐ لا تقييم واجب بعد');
  }
  return parts.join('  •  ');
}

function thStudentRows(myCard, summary) {
  if (!myCard) return;
  // بحث سريع في الطلاب بالاسم
  if (!myCard.querySelector('#thStudentSearch')) {
    const input = document.createElement('input');
    input.id = 'thStudentSearch';
    input.type = 'search';
    input.placeholder = '🔎 ابحث باسم الطالب...';
    input.style.cssText = 'width:100%;padding:10px;border-radius:10px;border:1.5px solid var(--line);font-family:inherit;font-size:14px;margin-bottom:12px;box-sizing:border-box;';
    input.oninput = () => {
      const q = input.value.trim();
      myCard.querySelectorAll('.student-row').forEach(row => {
        const name = row.querySelector('strong')?.textContent || '';
        row.style.display = !q || name.includes(q) ? '' : 'none';
      });
    };
    const container = myCard.querySelector('#studentsListContainer');
    if (container) container.before(input);
  }
  // معلومة سريعة في صف كل طالب
  const students = window.state?.myStudents || [];
  if (students.length && myCard.querySelector('.student-row:not([data-th-info])')) {
    thLoadTeacherData(summary).then(data => {
      myCard.querySelectorAll('.student-row').forEach(row => {
        if (row.dataset.thInfo) return;
        const diagBtn = row.querySelector('button[id^="diag_"]');
        const student = students.find(s => 'diag_' + s.id === diagBtn?.id);
        if (!student) return;
        row.dataset.thInfo = '1';
        const info = document.createElement('div');
        info.className = 'th-student-info';
        info.style.cssText = 'font-size:13px;color:#475569;margin-top:6px;line-height:1.9;';
        info.textContent = thStudentInfoText(student, data);
        const btnRow = diagBtn.parentElement;
        if (btnRow) btnRow.before(info); else row.appendChild(info);
      });
    }).catch(() => {});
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

/* اقتراح 8: شارة بعدد الطلاب المتاحين بجانب عنوان بطاقتهم
   وفي زر «لوحة المعلم» بالشريط العلوي. */
function thFreeBadge(freeCard) {
  const count = (window.state?.freeStudents || []).length;
  if (freeCard) {
    const h = freeCard.querySelector('h3');
    if (h && count > 0 && !h.querySelector('#thFreeBadge')) {
      const badge = document.createElement('span');
      badge.id = 'thFreeBadge';
      badge.textContent = count + ' جديد';
      badge.style.cssText = 'background:#DC2626;color:white;border-radius:50px;padding:2px 10px;font-size:13px;margin-inline-start:8px;';
      h.appendChild(badge);
    }
  }
  const navBtn = [...document.querySelectorAll('#navActions .btn-nav')]
    .find(b => b.textContent.includes('لوحة المعلم'));
  if (navBtn && count > 0 && !navBtn.querySelector('#thFreeNavBadge')) {
    const badge = document.createElement('span');
    badge.id = 'thFreeNavBadge';
    badge.textContent = count;
    badge.style.cssText = 'background:#DC2626;color:white;border-radius:50px;padding:0 7px;font-size:12px;margin-inline-start:6px;';
    navBtn.appendChild(badge);
  }
}

/* اقتراح 5: نقل «إدارة الموافقات» إلى ملف المعلم.
   الزر يختفي من الإجراءات السريعة، وبطاقة في الملف تفتح
   سجل موافقات أولياء الأمور من بيانات الطلاب الحقيقية
   (parentConsent) مع زر الموافقة بأثر رجعي الموجود أصلًا. */
function thHideConsentFromActions(actions) {
  const btn = actions?.querySelector('#btnConsentManagement');
  if (btn) btn.style.display = 'none';
}

function thInjectConsentInProfile() {
  if (window.state?.view !== 'student-profile') return;
  const role = window.state?.role;
  if (role !== 'teacher' && role !== 'admin') return;
  const container = document.querySelector('#profileContent');
  if (!container || container.querySelector('#thConsentCard')) return;
  if (!container.querySelector('.card')) return; // البيانات لم تحمل بعد
  const card = document.createElement('div');
  card.id = 'thConsentCard';
  card.className = 'card';
  card.innerHTML = `
    <h3>🛡️ إدارة الموافقات</h3>
    <p class="muted" style="font-size:13px;">سجل موافقات أولياء الأمور على تسجيل أبنائهم وتدريبهم في المنصة.</p>
    <button class="btn btn-sm" id="thConsentOpen" style="background:linear-gradient(135deg, #10B981, #059669); color:white;">عرض سجل الموافقات</button>
    <div id="thConsentList" style="margin-top:12px;"></div>`;
  const logoutCard = [...container.querySelectorAll('.card')]
    .find(c => c.querySelector('h3')?.textContent.includes('تسجيل الخروج'));
  if (logoutCard) logoutCard.before(card); else container.appendChild(card);
  card.querySelector('#thConsentOpen').onclick = async () => {
    if (typeof window.showConsentManagementModal === 'function') {
      window.showConsentManagementModal();
      return;
    }
    const list = card.querySelector('#thConsentList');
    list.innerHTML = '<p class="muted">⏳ جاري تحميل السجل...</p>';
    let students = window.state?.myStudents || [];
    try {
      if (window.db && window.getDocs && window.state?.user?.uid) {
        const snap = await window.getDocs(window.query(
          window.collection(window.db, 'users'),
          window.where('teacherId', '==', window.state.user.uid),
          window.where('role', '==', 'student')));
        const fresh = [];
        snap.forEach(d => fresh.push({ id: d.id, ...d.data() }));
        if (fresh.length) students = fresh;
      }
    } catch (e) { /* نعرض ما في الحالة الحالية */ }
    list.innerHTML = '';
    if (!students.length) {
      list.innerHTML = '<p class="muted">لا طلاب في قائمتك بعد.</p>';
      return;
    }
    students.forEach(st => {
      const c = st.parentConsent || {};
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;font-size:13px;';
      const name = document.createElement('strong');
      name.textContent = st.fullName || 'طالب';
      const status = document.createElement('span');
      status.textContent = c.granted
        ? '✅ موافقة موثقة' + (thFmtDate(c.grantedAt) ? ' — ' + thFmtDate(c.grantedAt) : '')
        : '⚠️ لا موافقة موثقة بعد';
      status.style.color = c.granted ? '#065F46' : '#92400E';
      row.append(name, status);
      list.appendChild(row);
    });
    if (students.some(st => !st.parentConsent?.granted) &&
        typeof window.addRetroactiveConsent === 'function') {
      const btn = document.createElement('button');
      btn.className = 'btn btn-soft btn-sm';
      btn.textContent = 'إضافة موافقة بأثر رجعي لمن لا موافقة له';
      btn.onclick = () => window.addRetroactiveConsent();
      list.appendChild(btn);
    }
  };
}

/* رسائل أولياء الأمور ظاهرة دائمًا في موضع بارز.
   البطاقة الأصلية في teacher-evidence.js تُحقن مرة واحدة بعلم
   parentMsgTeacherDone؛ فإذا أعيد رسم اللوحة بعد حقنها اختفت
   البطاقة وبقي العلم مانعًا إعادة الحقن، وهذا سبب سؤال ابومعاذ
   «أين رسائل أولياء الأمور؟». هنا: إن وجدت الأصلية أظهرناها،
   وإن غابت وضعنا بطاقة احتياطية فورًا في الموضع نفسه تحمل
   العدد والرسائل والرد، وتُزال تلقائيًا إن وصلت الأصلية. */
function thNoContactInfo(text) {
  return !(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/|www\.|05[0-9]{8}|[0-9]{9,})/.test(text));
}

function thRenderParentMessages(card, items) {
  const newCount = items.filter(m => m.status === 'new').length;
  card.style.cssText = newCount
    ? 'border:2px solid #F59E0B;background:#FFFBEB;margin:15px 0;'
    : 'border:1px solid #E2E8F0;background:#F8FAFC;margin:15px 0;';
  card.innerHTML = '';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.style.cssText = 'width:100%;background:none;border:none;cursor:pointer;text-align:right;font-family:inherit;padding:0;';
  const h = document.createElement('h3');
  h.style.cssText = 'margin:0;color:' + (newCount ? '#92400E' : '#64748B') + ';';
  h.textContent = '🔔 رسائل أولياء الأمور ';
  const badge = document.createElement('span');
  if (newCount) {
    badge.textContent = newCount + ' جديدة';
    badge.style.cssText = 'background:#DC2626;color:white;border-radius:50px;padding:2px 10px;font-size:13px;';
  } else {
    badge.textContent = 'لا رسائل جديدة';
    badge.style.cssText = 'font-size:13px;font-weight:normal;';
  }
  const arrow = document.createElement('span');
  arrow.textContent = ' ▾';
  arrow.style.fontSize = '14px';
  h.append(badge, arrow);
  toggle.appendChild(h);
  const body = document.createElement('div');
  body.style.cssText = 'display:none;margin-top:10px;';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.style.cssText = 'font-size:13px;color:#64748B;';
    empty.textContent = 'لا توجد رسائل بعد.';
    body.appendChild(empty);
  }
  items.slice(0, 10).forEach(m => {
    const row = document.createElement('div');
    row.style.cssText = 'background:white;border:1px solid #FDE68A;border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px;';
    const head = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = m.studentName || 'طالب';
    head.appendChild(name);
    if (m.parentName) head.appendChild(document.createTextNode(' — ولي الأمر: ' + m.parentName));
    const text = document.createElement('div');
    text.style.marginTop = '4px';
    text.textContent = '💬 ' + (m.message || '');
    row.append(head, text);
    if (m.reply) {
      const reply = document.createElement('div');
      reply.style.cssText = 'margin-top:6px;color:#065F46;';
      reply.textContent = '👨‍🏫 ردك: ' + m.reply;
      row.appendChild(reply);
    } else {
      const form = document.createElement('div');
      form.style.cssText = 'display:flex;gap:6px;margin-top:8px;';
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'اكتب ردك لولي الأمر';
      input.style.cssText = 'flex:1;padding:8px;border-radius:8px;border:1px solid #FDE68A;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.textContent = 'رد';
      btn.style.cssText = 'background:#F59E0B;color:white;border:none;padding:8px 14px;border-radius:8px;cursor:pointer;';
      btn.onclick = async () => {
        const value = input.value.trim();
        if (!value) return;
        if (!thNoContactInfo(value)) { btn.textContent = '⚠️ ممنوع تبادل بيانات التواصل'; return; }
        await window.updateDoc(window.doc(window.db, 'parent_messages', m.id),
          { reply: value, status: 'answered', repliedAt: new Date().toISOString() });
        form.textContent = '👨‍🏫 ردك: ' + value;
        form.style.color = '#065F46';
      };
      form.append(input, btn);
      row.appendChild(form);
    }
    body.appendChild(row);
  });
  toggle.onclick = () => {
    const open = body.style.display === 'none';
    body.style.display = open ? 'block' : 'none';
    arrow.textContent = open ? ' ▴' : ' ▾';
  };
  card.append(toggle, body);
}

function thEnsureParentMessages() {
  const real = document.querySelector('#parentMessagesCard');
  const fallback = document.querySelector('#thParentMessagesCard');
  if (real) {
    if (fallback) fallback.remove();
    real.style.display = '';
    real.style.visibility = '';
    return real;
  }
  if (fallback) return fallback;
  const card = document.createElement('div');
  card.id = 'thParentMessagesCard';
  card.className = 'card';
  card.style.cssText = 'border:1px solid #E2E8F0;background:#F8FAFC;margin:15px 0;';
  const h = document.createElement('h3');
  h.style.cssText = 'margin:0;color:#64748B;';
  h.textContent = '🔔 رسائل أولياء الأمور — جاري التحقق...';
  card.appendChild(h);
  const uid = window.state?.user?.uid;
  if (uid && window.db && window.getDocs) {
    window.getDocs(window.query(
      window.collection(window.db, 'parent_messages'),
      window.where('teacherId', '==', uid)
    )).then(snap => {
      if (!card.isConnected || document.querySelector('#parentMessagesCard')) return;
      const items = [];
      snap.forEach(d => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      thRenderParentMessages(card, items);
    }).catch(() => {
      if (card.isConnected && !document.querySelector('#parentMessagesCard')) {
        h.textContent = '🔔 رسائل أولياء الأمور — تعذر التحقق الآن';
      }
    });
  } else {
    thRenderParentMessages(card, []);
  }
  return card;
}

/* بطلب ابومعاذ (جمع بين الاثنين): في جدول «جلساتي» الجلسة غير
   المقيمة يُعدَّل تقييمها من نفس الجدول مباشرة، والجلسة المقيمة
   الضغط على خانة تقييمها يفتح الجلسة نفسها كما يفتحها زر «فتح»
   في قائمة جلسات الطالب (single-session). معرّف الجلسة من زر
   الحذف في الصف نفسه، والجلسة تُجلب طازجة بعينها لا بمطابقة.
   حفظ التقييم من الجدول يكتب evaluation وsuccessRate فقط ولا
   يمس التوصيات، وبعد الحفظ تصبح الخانة زر فتح كالمقيمة. */
const TH_EVAL_LABELS = { passed: '✅ اجتاز', trained: '🔄 تدريب', need: '⚠️ يحتاج تدريب', unclear: '❌ غير واضح' };
function thEvalOpenButton(cell, sessionId, label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.title = 'افتح الجلسة';
  btn.setAttribute('aria-label', 'افتح الجلسة');
  btn.style.cssText = 'background:none;border:none;padding:2px 6px;cursor:pointer;font-family:inherit;font-size:inherit;color:#0891B2;text-decoration:underline;text-underline-offset:3px;';
  btn.onclick = async () => {
    try {
      const snap = await window.getDoc(window.doc(window.db, 'sessions', sessionId));
      if (!snap.exists()) return;
      const sess = { id: snap.id, ...snap.data() };
      const student = [...(window.state.myStudents || []), ...(window.state.freeStudents || [])]
        .find(s => s.id === sess.studentId);
      if (student) window.state.currentStudent = student;
      window.state.currentSession = sess;
      window.state.view = 'single-session';
      window.render();
    } catch (e) { /* تبقى في الجدول إن تعذر الجلب */ }
  };
  cell.textContent = '';
  cell.appendChild(btn);
}
function thEnhanceSessionsLog() {
  if (window.state?.view !== 'sessions-log') return;
  const table = document.querySelector('#app .sessions-table');
  if (!table) return;
  table.querySelectorAll('tbody tr').forEach(row => {
    const cell = row.children[5]; // خانة التقييم
    if (!cell || cell.dataset.thEvalOpen) return;
    const sessionId = row.querySelector('.delete-session-btn')?.dataset?.id;
    if (!sessionId) return; // عرض جلسات معلم آخر: لا معرّف في الصف
    cell.dataset.thEvalOpen = '1';
    const label = cell.textContent.trim();
    const unevaluated = label.includes('قيد التقييم') || label.includes('غير مقيم');
    if (!unevaluated) { thEvalOpenButton(cell, sessionId, label); return; }
    // غير مقيمة: محرر مباشر في الخانة — تقييم + نسبة + حفظ
    const wrap = document.createElement('span');
    wrap.style.cssText = 'display:inline-flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:center;';
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'اختر التقييم');
    select.style.cssText = 'font-family:inherit;font-size:13px;padding:3px;border-radius:8px;';
    select.innerHTML = '<option value="">⏳ قيّم…</option>' +
      Object.entries(TH_EVAL_LABELS).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    const rate = document.createElement('input');
    rate.type = 'number'; rate.min = '0'; rate.max = '100'; rate.placeholder = '%';
    rate.setAttribute('aria-label', 'نسبة النجاح');
    rate.style.cssText = 'width:52px;font-family:inherit;font-size:13px;padding:3px;border-radius:8px;';
    const save = document.createElement('button');
    save.type = 'button'; save.textContent = '💾';
    save.title = 'احفظ التقييم'; save.setAttribute('aria-label', 'احفظ التقييم');
    save.style.cssText = 'background:none;border:none;cursor:pointer;font-size:15px;padding:2px;';
    save.onclick = async () => {
      if (!select.value) { select.focus(); return; }
      const successRate = Math.max(0, Math.min(100, parseInt(rate.value) || 0));
      save.disabled = true;
      try {
        await window.updateDoc(window.doc(window.db, 'sessions', sessionId),
          { evaluation: select.value, successRate });
        if (row.children[6]) row.children[6].textContent = successRate + '%';
        thEvalOpenButton(cell, sessionId, TH_EVAL_LABELS[select.value]);
      } catch (e) { save.disabled = false; }
    };
    wrap.append(select, rate, save);
    cell.textContent = '';
    cell.appendChild(wrap);
  });
}

let thOrdering = false;
function thArrangeTeacherHome() {
  thInjectConsentInProfile();
  thEnhanceSessionsLog();
  if (thOrdering) return;
  if (window.state?.view !== 'teacher-dashboard') return;
  const app = document.querySelector('#app');
  const summary = app?.querySelector('.summary-dashboard');
  if (!app || !summary) return;

  const messages = thEnsureParentMessages();
  const myCard = thCardByHeading('قائمة طلابك المضافين');
  const freeCard = thCardByHeading('الطلاب المتاحون للإضافة');
  const followUp = thCardByHeading('متابعة سريعة');
  const actions = thCardByHeading('الإجراءات السريعة');
  const adaptive = thCardByHeading('اقتراحات ذكية لكل طالب');

  thMergeDayCard(summary, followUp);
  thHideConsentFromActions(actions);
  thStudentRows(myCard, summary);
  thFreeBadge(freeCard);
  thMakeCollapsible(adaptive, 'thAdaptive');
  // المتاحون بلا طلاب: بطاقة هادئة مطوية بدل مساحة فارغة
  if (freeCard && freeCard.textContent.includes('لا يوجد طلاب مستجدون')) {
    thMakeCollapsible(freeCard, 'thFree');
  }

  // بطلب ابومعاذ: الإجراءات السريعة في الأعلى، ثم يومك، ثم رسائل
  // أولياء الأمور ظاهرة بعدهما، ثم طلابي والمتاحون والاقتراحات.
  const order = [actions, summary, messages, myCard, freeCard, adaptive]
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
