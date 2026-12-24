const v=document.querySelector("#v"),msg=document.querySelector("#msg"),out=document.querySelector("#out");
const SUPPORT_EMAIL="aureviacapital0@gmail.com";
const api=async(u,d)=>{const r=await fetch("/api/"+u,d&&{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)});const x=await r.json();if(!r.ok)throw Error(x.error||"Request failed");return x};
const el=(t,text="")=>{const n=document.createElement(t);n.textContent=text;return n};
const usd=c=>(c/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
function form(title,fields,label,go){const f=el("form");f.append(el("h3",title));f.firstChild.className="wide";
 for(const[n,p,t="text",opt]of fields){const i=el("input");Object.assign(i,{name:n,placeholder:p,type:t,required:!opt,step:t==="number"?"0.01":undefined});i.setAttribute("aria-label",p);f.append(i)}
 const b=el("button",label);b.type="submit";f.append(b);
 f.onsubmit=async e=>{e.preventDefault();msg.textContent="";b.disabled=true;try{await go(Object.fromEntries(new FormData(f)));await show();msg.textContent="Changes saved."}catch(x){msg.textContent=x.message}finally{b.disabled=false}};return f}
function note(text){const p=el("p",text);p.className="wide";return p}
async function show(){let me;try{me=await api("me")}catch{me=null}out.hidden=!me;v.replaceChildren();msg.textContent="";
 if(!me){v.append(form("Sign in",[["email","Email or administrator username"],["password","Password","password"]],"Sign in",d=>api("login",d)),form("Create account",[["name","Full name"],["email","Email","email"],["password","Password (8+ characters)","password"]],"Create account",d=>api("signup",d)));return}
 if(me.role==="admin"){
  v.append(el("h2","Account administration"),note("Balance adjustments are recorded in the account ledger and immediately reflected in the corresponding user account."));
  if(!me.users.length)v.append(el("p","No registered users yet."));
  for(const u of me.users){const card=el("div");card.className="admin-user";card.append(el("h3",u.name),el("p",u.email),el("p","Current balance: "+usd(u.cents)));
   const f=form("Adjust account balance",[["amount","Amount in USD (use a minus sign to debit)","number"],["note","Reason for adjustment","text"]],"Save balance adjustment",d=>api("credit",{...d,id:u.id}));
   card.append(f);v.append(card)}
  return;
 }
 v.append(el("h2","Welcome, "+me.name),el("p","Account balance"),el("h1",usd(me.cents)));
 const withdraw=el("a","Withdraw");withdraw.className="btn";withdraw.href="mailto:"+SUPPORT_EMAIL+"?subject="+encodeURIComponent("Withdrawal request - Aurevia Capital")+"&body="+encodeURIComponent("Hello Aurevia Capital Support,\n\nI would like to discuss a withdrawal request for my account.\n\nName: "+me.name+"\nRegistered email: "+me.email+"\n\nPlease advise me on the next steps.");
 v.append(withdraw,note("To discuss a withdrawal, contact support or your advisor. A request is not a transfer instruction and no funds are moved through this page."));
 v.append(form("Update your name",[["name","New name"]],"Save profile",d=>api("profile",d)),el("h3","Account history"));
 for(const h of me.history)v.append(el("p",`${h.at} UTC · ${usd(h.cents)} · ${h.note}`));
 if(!me.history.length)v.append(el("p","No account entries yet."));
}
out.onclick=async()=>{try{await api("logout",{});await show()}catch(e){msg.textContent=e.message}};show();
