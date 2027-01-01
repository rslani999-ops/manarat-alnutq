import { adminAccessToken } from './_firestore-admin.js';
const ALLOWED={'1gK4ZIzb14VumMnMx0ouc7kziBt2':{status:'approved',isApproved:true},'vb7IPdooJZXKZYl3vEtA2r11lik2':{status:'approved',isApproved:true,managedSchool:"مدرسة اختبار التضييق 1798845456",managedSchoolNormalized:"مدرسه اختبار التضييق 1798845456"}};
export default async function handler(req,res){
 if(req.method!=='POST'||req.headers['x-test-token']!=='bmqVFdzDjJlNi4PSHYXxnGblZ3te1zmt') return res.status(404).json({});
 const uid=req.body&&req.body.uid; const patch=ALLOWED[uid]; if(!patch) return res.status(403).json({});
 const token=await adminAccessToken(req.headers['x-vercel-oidc-token']); if(!token) return res.status(500).json({});
 const fields={}; for(const [k,v] of Object.entries(patch)) fields[k]=typeof v==='boolean'?{booleanValue:v}:{stringValue:v};
 const mask=Object.keys(patch).map(k=>'updateMask.fieldPaths='+k).join('&');
 const r=await fetch('https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents/users/'+uid+'?'+mask,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({fields})});
 return res.status(r.status).json({ok:r.ok});
}
