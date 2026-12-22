/* ملف إنجاز المعلم: إضافة شواهد صورة/فيديو مباشرة إلى R2 المجاني.
   الروابط والمرفقات الحالية تبقى كما هي؛ هذا الملف يضيف فقط. */
const EVIDENCE_R2_UPLOAD = 'https://manarat-api-v3.rslani999.workers.dev/api/r2-upload';
const EVIDENCE_R2_PUBLIC = 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev';
const EVIDENCE_MAX_IMAGE = 5 * 1024 * 1024;
const EVIDENCE_MAX_VIDEO = 25 * 1024 * 1024;

function evidenceToast(msg) {
  if (typeof window.showToast === 'function') window.showToast(msg);
  else alert(msg);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadEvidence(standardId, file, title) {
  const user = window.state?.user;
  if (!user?.uid) throw new Error('يجب تسجيل الدخول أولًا');
  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');
  if (!isVideo && !isImage) throw new Error('اختر صورة أو فيديو فقط');
  if (isImage && file.size > EVIDENCE_MAX_IMAGE) throw new Error('الصورة أكبر من 5MB، صغّرها وحاول مرة أخرى');
  if (isVideo && file.size > EVIDENCE_MAX_VIDEO) throw new Error('الفيديو أكبر من 25MB، قصّره وحاول مرة أخرى');
  const ext = (file.name.split('.').pop() || (isVideo ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '');
  const fileName = `teacher-evidence-${user.uid}-${standardId}-${Date.now()}.${ext}`;
  const base64 = await fileToBase64(file);
  const res = await fetch(EVIDENCE_R2_UPLOAD, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName, base64 })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error('تعذر حفظ الشاهد في R2، حاول مرة أخرى');
  const url = `${EVIDENCE_R2_PUBLIC}/${fileName}`;
  await window.addDoc(window.collection(window.db, 'teacher_files'), {
    teacherId: user.uid,
    standardId,
    name: title || file.name,
    url,
    type: isVideo ? 'video' : 'image',
    uploadedAt: new Date().toISOString()
  });
  return url;
}

function injectEvidenceUpload(card) {
  if (card.querySelector('.evidence-upload-box')) return;
  const standardId = Number(card.id.replace('standardCard_', ''));
  if (!standardId) return;
  const box = document.createElement('div');
  box.className = 'evidence-upload-box';
  box.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px;background:#FFFBEB;border:1.5px dashed #F59E0B;border-radius:10px;padding:10px;';
  box.innerHTML = `
    <strong style="font-size:13px;color:#92400E;">📸 إضافة شاهد صورة أو فيديو:</strong>
    <input type="text" class="evidence-title" placeholder="عنوان الشاهد" style="flex-grow:1;min-width:160px;padding:6px 10px;border:1px solid #CBD5E1;border-radius:6px;font-size:12px;">
    <input type="file" class="evidence-file" accept="image/*,video/*" style="font-size:12px;max-width:220px;">
    <button class="btn btn-soft btn-sm evidence-save" style="border-radius:20px;">رفع الشاهد</button>
    <span class="evidence-status" style="font-size:12px;color:#6B7A99;"></span>
    <span style="font-size:11px;color:#92400E;width:100%;">الحد الأقصى: صورة 5MB، فيديو 25MB، والحفظ في R2 المجاني.</span>`;
  const filesList = card.querySelector(`#filesList_${standardId}`);
  if (filesList) card.insertBefore(box, filesList);
  else card.appendChild(box);
  const btn = box.querySelector('.evidence-save');
  btn.onclick = async () => {
    const file = box.querySelector('.evidence-file').files[0];
    const title = box.querySelector('.evidence-title').value.trim();
    const status = box.querySelector('.evidence-status');
    if (!file) return evidenceToast('❌ اختر صورة أو فيديو أولًا');
    btn.disabled = true; status.textContent = '⏳ جاري الرفع والحفظ...';
    try {
      await uploadEvidence(standardId, file, title);
      evidenceToast('✅ تم حفظ الشاهد في ملف إنجازك');
      status.textContent = '✅ تم الحفظ، حدّث الصفحة لعرضه في القائمة';
    } catch (e) {
      evidenceToast('❌ ' + e.message);
      status.textContent = '';
    }
    btn.disabled = false;
  };
}

function enhanceEvidenceList() {
  document.querySelectorAll('[id^="filesList_"] a').forEach(a => {
    if (a.dataset.enhanced) return;
    const url = a.href || '';
    if (!url.includes('.r2.dev/')) return;
    a.dataset.enhanced = '1';
    const row = a.parentElement;
    if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) {
      const img = document.createElement('img');
      img.src = url; img.loading = 'lazy';
      img.style.cssText = 'width:90px;border-radius:8px;cursor:pointer;';
      img.onclick = () => window.open(url, '_blank');
      row.prepend(img);
    } else if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) {
      const video = document.createElement('video');
      video.src = url; video.controls = true; video.preload = 'metadata';
      video.style.cssText = 'width:220px;max-width:100%;border-radius:8px;';
      row.prepend(video);
    }
  });
}

const evidenceObserver = new MutationObserver(() => {
  document.querySelectorAll('[id^="standardCard_"]').forEach(injectEvidenceUpload);
  enhanceEvidenceList();
});
evidenceObserver.observe(document.body, { childList: true, subtree: true });
