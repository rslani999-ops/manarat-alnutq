if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));}
let deferredPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;
  if(document.getElementById('installAppBtn'))return;
  const b=document.createElement('button');b.id='installAppBtn';b.textContent='📱 تثبيت تطبيق منارة النطق';
  b.style.cssText='position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:99999;background:#357E74;color:#fff;border:none;border-radius:999px;padding:13px 26px;font-family:Tajawal,sans-serif;font-size:16px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer';
  b.onclick=async()=>{b.remove();deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;};
  document.body.appendChild(b);
});
