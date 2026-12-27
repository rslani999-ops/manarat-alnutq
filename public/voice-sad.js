/* منارة النطق — معاينة المرحلة واحد: الاستماع لنطق كلمات حرف الصاد
   النموذج العربي الصوتي Wav2Vec2 يعمل داخل الجهاز بمقارنة مقيدة
   بالكلمة المستهدفة وصور خطأ حرف واحد وقلب وحذف وإضافة.
   لا حفظ سحابي في هذه المرحلة: التسجيل مؤقت في ذاكرة الصفحة
   ويمسح عند إغلاقها أو تحديثها أو استبداله، للمسجل والزائر معًا.
   الحكم الآلي مساعد يقترح نوع الخطأ من تصنيف المنصة، والمعلم يعتمد. */
import { getApps } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";
import { getFirestore, doc, updateDoc } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

const SAD_WORDS = {
  "صقر": "أول الكلمة", "صورة": "أول الكلمة", "صندوق": "أول الكلمة",
  "عصفور": "وسط الكلمة", "أصفر": "وسط الكلمة", "مصباح": "وسط الكلمة",
  "مقص": "آخر الكلمة", "قميص": "آخر الكلمة", "فحص": "آخر الكلمة"
};
const MODEL_ID = "onnx-community/wav2vec2-base-arabic-without-reused-en-token-ids-v1-ONNX";
const VOCAB = {"ء":1,"ؤ":2,"ئ":3,"ا":4,"ب":5,"ت":6,"ث":7,"ج":8,"ح":9,"خ":10,"د":11,"ذ":12,"ر":13,"ز":14,"س":15,"ش":16,"ص":17,"ض":18,"ط":19,"ظ":20,"ع":21,"غ":22,"ف":23,"ق":24,"ك":25,"ل":26,"م":27,"ن":28,"ه":29,"و":30,"ي":31,"<unk>":32,"<pad>":33,"|":0};
const BLANK = VOCAB["<pad>"];
const LETTERS = "ءابتثجحخدذرزسشصضطظعغفقكلمنهوي";
const TRAINING_CONSENT_TEXT = "أوافق اختياريًا على استخدام تسجيلات طفلي الصوتية، بعد إخفاء اسمه وبياناته الدالة عليه، في تطوير نموذج منارة النطق لتحسين كشف أخطاء النطق. أفهم أن رفضي لا يؤثر في استفادة طفلي من المنصة، وأستطيع سحب هذه الموافقة في أي وقت.";

let processor = null, ctcModel = null, loadSeconds = null, loading = null;
let recorder = null, chunks = [], recording = false, stopTimer = null, countTimer = null;
let currentWord = null, currentAudioUrl = null;

/* ─── موافقة التدريب الاختيارية في تسجيل الطالب الجديد ─── */
function injectTrainingConsent() {
  const base = document.getElementById("parentConsentCheck");
  if (!base || document.getElementById("trainingConsentCheck")) return;
  const label = document.createElement("label");
  label.id = "trainingConsentLabel";
  label.style.cssText = "display:flex;align-items:flex-start;gap:8px;cursor:pointer;margin-top:10px;";
  label.innerHTML = `<input type="checkbox" id="trainingConsentCheck" style="margin-top:4px;width:18px;height:18px;">
    <span style="font-size:12px;line-height:1.5;color:#334155;">${TRAINING_CONSENT_TEXT}</span>`;
  base.closest("label").after(label);
}

document.addEventListener("click", (e) => {
  if (e.target && e.target.id === "regBtn") {
    const role = document.getElementById("role")?.value;
    const email = document.getElementById("email")?.value.trim();
    const box = document.getElementById("trainingConsentCheck");
    if (role === "student" && email && box) {
      sessionStorage.setItem("manaratTrainingConsentPending", JSON.stringify({
        email, granted: box.checked, grantedAt: new Date().toISOString(), version: "1.0"
      }));
    }
  }
}, true);

async function savePendingTrainingConsent(user) {
  const raw = sessionStorage.getItem("manaratTrainingConsentPending");
  if (!raw || !user) return;
  let pending;
  try { pending = JSON.parse(raw); } catch { sessionStorage.removeItem("manaratTrainingConsentPending"); return; }
  if (!pending.email || pending.email !== user.email) return;
  const apps = getApps();
  if (!apps.length) return;
  const db = getFirestore(apps[0]);
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      await updateDoc(doc(db, "users", user.uid), {
        trainingConsent: {
          granted: !!pending.granted,
          grantedAt: pending.grantedAt,
          grantedBy: "التسجيل الذاتي (ولي الأمر)",
          version: pending.version || "1.0"
        }
      });
      sessionStorage.removeItem("manaratTrainingConsentPending");
      return;
    } catch (err) {
      // مستند المستخدم قد لا يكون أُنشئ بعد لحظة التسجيل؛ نعيد المحاولة قليلًا
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}

try {
  const apps = getApps();
  if (apps.length) onAuthStateChanged(getAuth(apps[0]), (user) => { savePendingTrainingConsent(user); });
} catch (e) { console.warn("تعذر ربط موافقة التدريب:", e); }

/* ─── تعديل نص سياسة الخصوصية بما يوافق الموافقة الاختيارية ─── */
function amendPrivacyPolicy() {
  document.querySelectorAll("p").forEach(p => {
    if (p.dataset.voiceSadAmended) return;
    if (p.textContent.includes("ولا نستخدمها لتدريب نماذج AI عامة")) {
      p.innerHTML = "<strong>لا نبيع بياناتكم، ولا نشاركها مع معلنين، ولا نستخدمها لتدريب نماذج AI عامة، ولا لتطوير نموذج منارة النطق إلا بموافقة اختيارية مستقلة من ولي الأمر عند التسجيل، وبعد إخفاء الاسم والبيانات الدالة على الطفل، مع حق سحب هذه الموافقة في أي وقت دون أن يؤثر ذلك في استفادة الطالب من المنصة.</strong>";
      p.dataset.voiceSadAmended = "1";
    }
    if (p.textContent.includes("2.3 البيانات الصوتية")) {
      p.innerHTML = "<strong>2.3 البيانات الصوتية (حساسة):</strong> تُسجل الأصوات بموافقة أبوية، وتُستخدم حصراً لقياس التقدم (مقارنة قبل/بعد)، ومراجعة المعلم، وإعداد التقارير. ولا تُستخدم في تطوير نموذج منارة النطق إلا بموافقة اختيارية مستقلة من ولي الأمر، ورفضها لا يؤثر في استفادة الطالب من المنصة.";
      p.dataset.voiceSadAmended = "1";
    }
  });
}

/* ─── لوحة الاستماع وأزرار الميكروفون بجانب كلمات الصاد ─── */
function ensurePanel(anchorEl) {
  let panel = document.getElementById("voiceSadPanel");
  if (panel) return panel;
  panel = document.createElement("div");
  panel.id = "voiceSadPanel";
  panel.style.cssText = "background:#F0FDFA;border:2px solid #99F6E4;border-radius:16px;padding:14px;margin:14px 0;text-align:right;";
  panel.innerHTML = `
    <h4 style="margin:0 0 6px;color:#115E59;">🎙️ الاستماع لنطق كلمات الصاد — معاينة</h4>
    <p style="margin:0 0 10px;font-size:13px;line-height:1.7;color:#334155;">
      حمّل النموذج مرة واحدة على هذا الجهاز (نحو 86 ميغابايت، ويفضل Wi-Fi)، ثم اضغط الميكروفون بجانب أي كلمة وانطقها مرة واحدة خلال 4 ثوان.
      التحليل داخل جهازك ولا يغادر صوتك الجهاز، والتسجيل مؤقت في ذاكرة الصفحة ويمسح عند إغلاقها أو تحديثها أو استبداله، ولا يُحفظ في السحابة في هذه المرحلة، للمسجل والزائر معًا.
      الحكم الآلي مساعد يقترح نوع الخطأ، والحكم النهائي للمعلم بأذنه. تنبيه: تمييز الصاد من السين ضعيف في هذا النموذج، فإبدال الصاد سينًا يظهر «تشويه محتمل» لا جزمًا.
    </p>
    <button type="button" id="voiceSadLoadBtn" style="background:#0F766E;color:white;border:none;border-radius:50px;padding:10px 22px;font-weight:bold;cursor:pointer;font-family:inherit;">حمّل النموذج</button>
    <progress id="voiceSadLoadBar" max="100" value="0" style="display:none;width:100%;margin-top:10px;"></progress>
    <div id="voiceSadStatus" style="margin-top:8px;font-size:13px;font-weight:bold;color:#115E59;"></div>
    <progress id="voiceSadRecBar" max="40" value="40" style="display:none;width:100%;margin-top:8px;"></progress>
    <audio id="voiceSadPlayer" controls style="display:none;width:100%;margin-top:10px;"></audio>
    <div id="voiceSadResult" style="display:none;margin-top:12px;background:white;border-radius:12px;padding:12px;"></div>`;
  const card = anchorEl.closest(".card") || anchorEl.parentElement;
  card.insertBefore(panel, card.firstChild);
  panel.querySelector("#voiceSadLoadBtn").onclick = loadModel;
  return panel;
}

function setStatus(text) {
  const el = document.getElementById("voiceSadStatus");
  if (el) el.textContent = text;
}

async function loadModel() {
  if (ctcModel) { setStatus("النموذج جاهز."); return true; }
  if (loading) return loading;
  const btn = document.getElementById("voiceSadLoadBtn");
  const bar = document.getElementById("voiceSadLoadBar");
  if (btn) btn.disabled = true;
  if (bar) { bar.style.display = "block"; bar.value = 0; }
  setStatus("جارٍ تحميل النموذج (نحو 86 ميغابايت) مرة واحدة على هذا الجهاز…");
  const files = {};
  const progress_callback = p => {
    if (p.status === "progress" && p.file && bar) {
      files[p.file] = p.progress || 0;
      const vals = Object.values(files);
      bar.value = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    }
  };
  const t0 = performance.now();
  loading = (async () => {
    try {
      const { AutoProcessor, AutoModelForCTC, env } =
        await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      processor = await AutoProcessor.from_pretrained(MODEL_ID, { progress_callback });
      ctcModel = await AutoModelForCTC.from_pretrained(MODEL_ID, { dtype: "q4", progress_callback });
      loadSeconds = ((performance.now() - t0) / 1000).toFixed(1);
      if (bar) bar.value = 100;
      setStatus("النموذج جاهز. وقت التحميل والتهيئة: " + loadSeconds + " ثانية. اضغط الميكروفون بجانب أي كلمة.");
      if (btn) btn.textContent = "النموذج جاهز";
      return true;
    } catch (e) {
      console.error(e);
      setStatus("تعذر تحميل النموذج: " + (e && e.message ? e.message : e) + " — تأكد من الاتصال وحاول مجددًا.");
      if (btn) btn.disabled = false;
      loading = null;
      return false;
    }
  })();
  return loading;
}

function attachMicButtons() {
  const els = [];
  document.querySelectorAll(".word-chip[data-word]").forEach(el => {
    if (SAD_WORDS[el.dataset.word]) els.push({ el, word: el.dataset.word });
  });
  document.querySelectorAll("span[onclick]").forEach(el => {
    const m = (el.getAttribute("onclick") || "").match(/speakText\('([^']+)'\)/);
    if (m && SAD_WORDS[m[1]] && !el.classList.contains("word-chip")) els.push({ el, word: m[1] });
  });
  if (!els.length) return;
  // لا نظهر الميزة إلا في جلسة الصاد، لا حيث تظهر الكلمة عرضًا
  const pageText = document.body.textContent || "";
  if (!pageText.includes("حرف (ص)") && !pageText.includes("حرف الصاد")) return;
  ensurePanel(els[0].el);
  els.forEach(({ el, word }) => {
    if (el.dataset.voiceSadMic) return;
    el.dataset.voiceSadMic = "1";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "voice-sad-mic";
    btn.dataset.word = word;
    btn.title = "سجّل نطقك لكلمة " + word;
    btn.textContent = "🎤";
    btn.style.cssText = "background:#F59E0B;color:white;border:none;border-radius:50%;width:34px;height:34px;cursor:pointer;font-size:15px;margin-inline-start:6px;vertical-align:middle;";
    btn.onclick = (e) => { e.stopPropagation(); recordWord(word, btn); };
    el.after(btn);
  });
}

async function recordWord(word, btn) {
  if (recording) { recorder.stop(); return; }
  if (!(await loadModel())) return;
  currentWord = word;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = async () => {
      recording = false;
      clearTimeout(stopTimer); clearInterval(countTimer);
      const bar = document.getElementById("voiceSadRecBar");
      if (bar) bar.style.display = "none";
      stream.getTracks().forEach(t => t.stop());
      btn.textContent = "🎤";
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = URL.createObjectURL(blob);
      const player = document.getElementById("voiceSadPlayer");
      if (player) { player.src = currentAudioUrl; player.style.display = "block"; }
      await analyze(blob, word);
    };
    recorder.start();
    recording = true;
    btn.textContent = "⏹️";
    setStatus("يسجّل الآن… انطق مرة واحدة: " + word + " — يقفل التسجيل تلقائيًا بعد 4 ثوان، أو اضغط الميكروفون للإيقاف المبكر.");
    const bar = document.getElementById("voiceSadRecBar");
    if (bar) {
      bar.style.display = "block";
      let remain = 40; bar.value = remain;
      countTimer = setInterval(() => {
        remain--; bar.value = Math.max(0, remain);
        if (remain > 0) setStatus("يسجّل الآن… انطق: " + word + " — بقي " + Math.ceil(remain / 10) + " ثوان ويقفل تلقائيًا.");
        if (remain <= 0) clearInterval(countTimer);
      }, 100);
    }
    stopTimer = setTimeout(() => { if (recording) recorder.stop(); }, 4000);
  } catch (e) {
    console.error(e);
    setStatus("تعذر فتح الميكروفون: اسمح للمتصفح باستخدامه ثم حاول مجددًا.");
  }
}

/* ─── تحليل الصوت ومقارنة الاحتمالات المقيدة ─── */
async function blobTo16k(blob) {
  const buf = await blob.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await ctx.decodeAudioData(buf);
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
  const src = off.createBufferSource(); src.buffer = decoded;
  src.connect(off.destination); src.start();
  const rendered = await off.startRendering();
  ctx.close();
  return rendered.getChannelData(0);
}

function trimSilence(audio, sr = 16000) {
  const frame = Math.floor(sr * 0.02); let peak = 0;
  for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
  if (!peak) return audio;
  const thr = Math.max(0.002, peak * 0.015); let first = -1, last = -1;
  for (let s = 0; s + frame <= audio.length; s += frame) {
    let sum = 0; for (let i = s; i < s + frame; i++) sum += audio[i] * audio[i];
    if (Math.sqrt(sum / frame) > thr) { if (first < 0) first = s; last = s + frame; }
  }
  if (first < 0) return audio;
  const pad = Math.floor(sr * 0.8);
  let out = audio.slice(Math.max(0, first - pad), Math.min(audio.length, last + pad));
  if (peak < 0.5) { const g = Math.min(4, 0.9 / peak); out = out.map(v => Math.max(-1, Math.min(1, v * g))); }
  return out;
}

function normalize(s) {
  return (s || "")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[^ء-ي\s]/g, " ")
    .trim().split(/\s+/).filter(Boolean).join(" ");
}

function logAdd(a, b) {
  if (a < -1e29) return b; if (b < -1e29) return a;
  const m = Math.max(a, b); return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

function ctcScore(logp, form) {
  const seq = [...form].map(c => VOCAB[c]);
  if (seq.some(v => v === undefined)) return -1e30;
  const ext = [BLANK]; for (const t of seq) ext.push(t, BLANK);
  const S = ext.length, T = logp.length;
  let prev = new Float64Array(S).fill(-1e30);
  prev[0] = logp[0][BLANK]; if (S > 1) prev[1] = logp[0][ext[1]];
  for (let t = 1; t < T; t++) {
    const cur = new Float64Array(S).fill(-1e30);
    for (let s = 0; s < S; s++) {
      let v = prev[s];
      if (s > 0) v = logAdd(v, prev[s - 1]);
      if (s > 1 && ext[s] !== BLANK && ext[s] !== ext[s - 2]) v = logAdd(v, prev[s - 2]);
      cur[s] = v + logp[t][ext[s]];
    }
    prev = cur;
  }
  return logAdd(prev[S - 1], S > 1 ? prev[S - 2] : -1e30);
}

function candidates(word) {
  const target = normalize(word);
  const map = new Map();
  const add = (form, type, note) => { if (form && form !== target && !map.has(form)) map.set(form, { form, type, note }); };
  // إبدالات الصاد الشائعة عند الطلاب أولًا: سينًا وثاء
  const sadAt = target.indexOf("ص");
  if (sadAt >= 0) {
    add(target.slice(0, sadAt) + "س" + target.slice(sadAt + 1), "إبدال", "أبدل حرف «ص» بحرف «س»");
    add(target.slice(0, sadAt) + "ث" + target.slice(sadAt + 1), "إبدال", "أبدل حرف «ص» بحرف «ث»");
  }
  // المقارنة مقيدة بحرف الصاد المستهدف: اختبار كلمات المنصة التسع أظهر أن
  // فتح الإبدال لكل حرف يخلط القاف كافًا فيخرج نطق صحيح إبدالًا كاذبًا.
  if (sadAt >= 0) {
    for (const L of LETTERS)
      add(target.slice(0, sadAt) + L + target.slice(sadAt + 1), "إبدال", "أبدل حرف «ص» بحرف «" + L + "»");
    add(target.slice(0, sadAt) + target.slice(sadAt + 1), "حذف", "حذف حرف «ص»");
    for (const i of [sadAt - 1, sadAt])
      if (i >= 0 && i < target.length - 1 && target[i] !== target[i + 1])
        add(target.slice(0, i) + target[i + 1] + target[i] + target.slice(i + 2), "قلب", "عكس ترتيب حرفي «" + target[i] + "» و«" + target[i + 1] + "»");
  }
  for (let i = 0; i <= target.length; i++)
    for (const L of LETTERS)
      if (!"اوي".includes(L))
        add(target.slice(0, i) + L + target.slice(i), "إضافة", "أُضيف حرف «" + L + "» إلى الكلمة");
  return { target, list: [...map.values()] };
}

function decide(targetScore, scored, word) {
  const target = normalize(word);
  const sameLen = scored.filter(c => c.form.length === target.length);
  const bestSame = sameLen.reduce((a, c) => !a || c.score > a.score ? c : a, null);
  const bestOther = scored.filter(c => c.form.length !== target.length)
    .reduce((a, c) => !a || c.score > a.score ? c : a, null);
  const perChar = targetScore / target.length;
  if (perChar < -3.5 && (!bestSame || bestSame.score / target.length < -3.5))
    return { type: "غير واضح", form: bestSame ? bestSame.form : "—", margin: 0,
      note: "لم يجد النموذج صورة قريبة بما يكفي من «" + target + "» أو إبدالاتها. أعد التسجيل في مكان هادئ وانطق الكلمة وحدها." };
  // تمييز الصاد من السين (التفخيم) ضعيف في هذا النموذج: في اختبار كلمات
  // المنصة التسع تفوقت صورة السين على نطق صحيح في أكثرها، وتداخلت مع
  // إبدال سين حقيقي، فلا نجزم بإبدال ص→س أبدًا وسقفها تشويه محتمل.
  const sadToSeen = bestSame && bestSame.note.includes("أبدل حرف «ص» بحرف «س»");
  if (bestSame && bestSame.score - targetScore > 3 && !sadToSeen)
    return { type: bestSame.type, form: bestSame.form, margin: bestSame.score - targetScore,
      note: bestSame.note + " — أقرب صورة لنطقك «" + bestSame.form + "» بدل «" + target + "»، بفارق ترجيح واضح." };
  if (bestOther && bestOther.score - Math.max(targetScore, bestSame ? bestSame.score : -1e30) > 3.5)
    return { type: bestOther.type, form: bestOther.form, margin: bestOther.score - targetScore,
      note: bestOther.note + " — أقرب صورة لنطقك «" + bestOther.form + "» بدل «" + target + "»، بفارق ترجيح واضح." };
  if (perChar < -3.5)
    return { type: "غير واضح", form: bestSame ? bestSame.form : "—", margin: 0,
      note: "لم يجد النموذج صورة قريبة بما يكفي من «" + target + "» أو إبدالاتها. أعد التسجيل في مكان هادئ وانطق الكلمة وحدها." };
  const altMargin = bestSame ? bestSame.score - targetScore : 0;
  if (altMargin > 1.5 || perChar < -1.8)
    return { type: "تشويه محتمل", form: bestSame ? bestSame.form : target, margin: Math.max(0, altMargin),
      note: (sadToSeen
        ? "أقرب صورة لنطقك «" + bestSame.form + "» بالسين بدل الصاد، لكن تمييز الصاد من السين ضعيف في هذا النموذج فقد يسمع الصاد الصحيحة سينًا، فلا نجزم بالإبدال ويحتاج سماع المعلم وحكمه."
        : "نطقك قريب من «" + target + "» لكنه لا يطابقها ولا يطابق إبدالًا واضحًا بفارق كافٍ. قد يكون تشويهًا في نطق حرف، لكن هذا النموذج لا يقيس التشويه الدقيق بثقة، فيحتاج سماع المعلم وحكمه.") };
  return { type: "طبيعي", form: target, margin: Math.max(0, targetScore - (bestSame ? bestSame.score : targetScore)),
    note: "رجّح النموذج الكلمة المستهدفة «" + target + "» على إبدالاتها المتوقعة. إن كنت نطقتها خاطئة عمدًا وظهرت هذه النتيجة، فالنموذج لم يكشف الخطأ." };
}

async function analyze(blob, word) {
  setStatus("جارٍ تحليل النطق داخل جهازك…");
  try {
    const rawAudio = await blobTo16k(blob);
    let audio = trimSilence(rawAudio);
    const MIN = Math.floor(16000 * 2.2);
    if (audio.length < MIN) {
      const padded = new Float32Array(MIN);
      padded.set(audio, Math.floor((MIN - audio.length) / 2));
      audio = padded;
    }
    const t0 = performance.now();
    const inputs = await processor(audio);
    const { logits } = await ctcModel(inputs);
    const [B, T, V] = logits.dims, data = logits.data, logp = [];
    for (let t = 0; t < T; t++) {
      let m = -Infinity; for (let i = 0; i < V; i++) m = Math.max(m, data[t * V + i]);
      let sm = 0; for (let i = 0; i < V; i++) sm += Math.exp(data[t * V + i] - m);
      const lse = m + Math.log(sm), row = new Float64Array(V);
      for (let i = 0; i < V; i++) row[i] = data[t * V + i] - lse;
      logp.push(row);
    }
    const { target, list } = candidates(word);
    const targetScore = ctcScore(logp, target);
    const scored = list.map(c => ({ ...c, score: ctcScore(logp, c.form) }));
    const cls = decide(targetScore, scored, word);
    const proc = ((performance.now() - t0) / 1000).toFixed(1);
    const result = document.getElementById("voiceSadResult");
    if (result) {
      result.style.display = "block";
      result.innerHTML = `
        <div style="font-size:24px;font-weight:900;color:${cls.type === "طبيعي" ? "#15803D" : "#B45309"};">${cls.type}</div>
        <div style="margin-top:6px;font-size:14px;line-height:1.8;color:#334155;">
          الكلمة المستهدفة: <strong>${word}</strong> (الحرف ص، ${SAD_WORDS[word]})<br>
          أقرب صورة لنطقك: <strong>${cls.form}</strong><br>
          ${cls.note} الحكم النهائي للمعلم بأذنه.<br>
          فارق الترجيح: <strong>${cls.margin ? cls.margin.toFixed(1) : "—"}</strong> — وقت المعالجة: <strong>${proc} ثانية</strong>${loadSeconds ? " — وقت تحميل النموذج: <strong>" + loadSeconds + " ثانية</strong>" : ""}
        </div>`;
    }
    setStatus("حلّلنا تسجيلًا مدته " + (rawAudio.length / 16000).toFixed(1) + " ثانية. يمكنك إعادة سماع تسجيلك أعلاه، أو التسجيل مرة أخرى. التسجيل لا يُحفظ ويمسح عند إغلاق الصفحة.");
  } catch (e) {
    console.error(e);
    setStatus("حدث خطأ أثناء التحليل: " + (e && e.message ? e.message : e));
  }
}

/* ─── مراقبة تغير الصفحة لحقن الميزة أينما ظهرت ─── */
function scan() {
  injectTrainingConsent();
  amendPrivacyPolicy();
  attachMicButtons();
}
new MutationObserver(() => scan()).observe(document.body, { childList: true, subtree: true });
scan();

// للاختبار الآلي فقط
window.__voiceSad = { SAD_WORDS, candidates, decide, normalize, TRAINING_CONSENT_TEXT };
