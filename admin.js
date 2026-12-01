(() => {
const cfg=window.AZ_CONFIG||{},$=s=>document.querySelector(s),login=$("#login-panel"),dash=$("#dashboard"),lm=$("#login-message"),dm=$("#dashboard-message");
$("#year").textContent=new Date().getFullYear();
if(!cfg.supabaseUrl||!cfg.supabaseAnonKey||!window.supabase){lm.textContent="Supabase configuration missing.";lm.className="admin-message error";return;}
const db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=v=>v?new Date(v).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"—";
const localVal=v=>{if(!v)return"";let d=new Date(v);if(isNaN(d))return"";return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const err=(el,e)=>{el.textContent=e?.message||"Something went wrong.";el.className="admin-message error";};
async function auth(){
 const {data:{session}}=await db.auth.getSession();
 if(!session){login.hidden=false;dash.hidden=true;$("#logout").hidden=true;return;}
 const {data,error}=await db.from("admin_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
 if(error||!data){await db.auth.signOut();login.hidden=false;dash.hidden=true;err(lm,error||new Error("Not authorised."));return;}
 login.hidden=true;dash.hidden=false;$("#logout").hidden=false;await refresh();
}
async function refresh(){
 dm.textContent="";
 const [rr,ee]=await Promise.all([
  db.from("reviews").select("id,name,city,service,rating,review,photo_url,is_visible,created_at").order("created_at",{ascending:false}).limit(300),
  db.from("enquiries").select("id,name,phone,email,service,message,created_at,status,follow_up_at,admin_notes").order("created_at",{ascending:false}).limit(300)
 ]);
 if(rr.error)err(dm,rr.error);if(ee.error)err(dm,ee.error);
 const r=rr.data||[],a=ee.data||[],now=new Date(),month=new Date(now.getFullYear(),now.getMonth(),1);
 $("#stat-reviews").textContent=r.length;$("#stat-visible").textContent=r.filter(x=>x.is_visible).length;$("#stat-hidden").textContent=r.filter(x=>!x.is_visible).length;
 $("#stat-enquiries").textContent=a.length;$("#stat-new").textContent=a.filter(x=>(x.status||"new")==="new").length;
 $("#stat-converted").textContent=a.filter(x=>x.status==="converted").length;
 $("#stat-month").textContent=a.filter(x=>new Date(x.created_at)>=month).length;
 $("#stat-followups").textContent=a.filter(x=>x.follow_up_at&&new Date(x.follow_up_at)<=now&&!["converted","rejected"].includes(x.status||"new")).length;
 reviews(r);enquiries(a);
}
function reviews(rows){
 const host=$("#reviews-list");if(!rows.length){host.innerHTML="<p class='admin-muted'>No reviews found.</p>";return;}
 host.innerHTML=rows.map(x=>`<article class="admin-item"><div><strong>${esc(x.name)}</strong> · ${esc(x.city)} <span class="admin-muted">(${esc(x.service)})</span><p>${"★".repeat(+x.rating||0)}${"☆".repeat(5-(+x.rating||0))}</p><p>${esc(x.review)}</p>${x.photo_url?`<a href="${esc(x.photo_url)}" target="_blank" rel="noopener"><img class="admin-photo" src="${esc(x.photo_url)}" alt="Customer photo"></a>`:""}<small class="admin-muted">${fmt(x.created_at)} · ${x.is_visible?"Published":"Hidden"}</small></div><div class="admin-actions"><button class="admin-action ${x.is_visible?"":"good"}" data-review="toggle" data-id="${esc(x.id)}">${x.is_visible?"Hide":"Publish"}</button><button class="admin-action danger" data-review="delete" data-id="${esc(x.id)}">Delete</button></div></article>`).join("");
}
function enquiries(rows){
 const host=$("#enquiries-list");if(!rows.length){host.innerHTML="<p class='admin-muted'>No enquiries found.</p>";return;}
 host.innerHTML=rows.map(x=>{let s=x.status||"new",ph=String(x.phone||"").replace(/\D/g,"");return `<article class="admin-item" data-enquiry="${esc(x.id)}"><div><strong>${esc(x.name)}</strong> · ${esc(x.service)}<p>Phone: <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>${x.email?` · Email: <a href="mailto:${esc(x.email)}">${esc(x.email)}</a>`:""}</p><p>${esc(x.message)}</p><small class="admin-muted">Received: ${fmt(x.created_at)} · Status: ${esc(s)}</small><div class="crm-controls"><label>Status<select data-field="status"><option value="new" ${s==="new"?"selected":""}>New</option><option value="contacted" ${s==="contacted"?"selected":""}>Contacted</option><option value="converted" ${s==="converted"?"selected":""}>Converted</option><option value="rejected" ${s==="rejected"?"selected":""}>Rejected</option></select></label><label>Follow-up date/time<input type="datetime-local" data-field="follow_up_at" value="${esc(localVal(x.follow_up_at))}"></label><label style="grid-column:1/-1">Internal notes<textarea data-field="admin_notes" placeholder="Call notes / next action…">${esc(x.admin_notes||"")}</textarea></label></div><div class="admin-actions crm-save"><button class="admin-action good" data-enquiry="save" data-id="${esc(x.id)}">Save lead</button><button class="admin-action danger" data-enquiry="delete" data-id="${esc(x.id)}">Delete enquiry</button></div></div><div class="admin-actions"><a class="admin-action good" href="https://wa.me/${esc(ph)}" target="_blank" rel="noopener">WhatsApp</a></div></article>`;}).join("");
}
$("#login-form").addEventListener("submit",async e=>{e.preventDefault();let f=new FormData(e.currentTarget);lm.textContent="Signing in…";let {error}=await db.auth.signInWithPassword({email:String(f.get("email")).trim(),password:String(f.get("password"))});if(error)err(lm,error);else await auth();});
$("#logout").addEventListener("click",async()=>{await db.auth.signOut();await auth();});
$("#reviews-list").addEventListener("click",async e=>{let b=e.target.closest("[data-review]");if(!b)return;let action=b.dataset.review,id=b.dataset.id;if(action==="delete"&&!confirm("Permanently delete this review?"))return;b.disabled=true;let res=action==="delete"?await db.from("reviews").delete().eq("id",id):await db.from("reviews").update({is_visible:b.textContent.trim()==="Hide"?false:true}).eq("id",id);if(res.error)err(dm,res.error);else{dm.textContent="Review updated.";dm.className="admin-message success";}await refresh();});
$("#enquiries-list").addEventListener("click",async e=>{let b=e.target.closest("button[data-enquiry]");if(!b)return;let action=b.dataset.enquiry,id=b.dataset.id,card=b.closest("article[data-enquiry]");if(action==="delete"&&!confirm("Permanently delete this enquiry?"))return;b.disabled=true;let res;if(action==="delete")res=await db.from("enquiries").delete().eq("id",id);else{let d=card.querySelector('[data-field="follow_up_at"]').value;res=await db.from("enquiries").update({status:card.querySelector('[data-field="status"]').value,follow_up_at:d?new Date(d).toISOString():null,admin_notes:card.querySelector('[data-field="admin_notes"]').value.trim(),updated_at:new Date().toISOString()}).eq("id",id);}if(res.error)err(dm,res.error);else{dm.textContent=action==="delete"?"Enquiry deleted.":"Lead saved.";dm.className="admin-message success";}await refresh();});
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));$("#reviews-panel").hidden=b.dataset.tab!=="reviews";$("#enquiries-panel").hidden=b.dataset.tab!=="enquiries";}));
$("#refresh-reviews").addEventListener("click",refresh);$("#refresh-enquiries").addEventListener("click",refresh);auth();
})();
