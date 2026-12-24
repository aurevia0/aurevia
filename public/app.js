const q=s=>document.querySelector(s),nav=q("nav"),m=q("#m"),f=q("#f");
const menu=o=>{nav.classList.toggle("open",o);m.setAttribute("aria-expanded",o)};
m.onclick=()=>menu(!nav.classList.contains("open"));nav.onclick=e=>e.target.closest("a")&&menu(false);
document.querySelectorAll(".y").forEach(e=>e.textContent=new Date().getFullYear());
document.querySelectorAll("[data-i]").forEach(a=>a.onclick=()=>{f.interest.value=a.dataset.i;f.category.value="Investment Opportunities"});
if(f)f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector("button"),s=q("#s"),d=Object.fromEntries(new FormData(f));
if(d._honey)return;b.disabled=true;s.textContent="Sending…";
try{const r=await fetch("https://formsubmit.co/ajax/aureviacapital0@gmail.com",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({...d,_subject:"Website enquiry: "+d.category})});
const x=await r.json();if(!r.ok||String(x.success)!=="true")throw 0;f.reset();s.textContent="Thank you. Your enquiry has been sent."}
catch{s.textContent="Your enquiry was not sent. ";const a=document.createElement("a");a.textContent="Send it from your email app";
a.href="mailto:aureviacapital0@gmail.com?subject="+encodeURIComponent(d.category)+"&body="+encodeURIComponent(d.message+"\n\n"+d.name+"\n"+d.phone);s.append(a)}b.disabled=false};
if(window.testimonials?.length)q("#t").replaceChildren(...testimonials.map(t=>{const c=document.createElement("article");for(const[g,v]of[["blockquote",t.quote],["b",t.name],["p",t.type]]){const n=document.createElement(g);n.textContent=v;c.append(n)}return c}));
const io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting&&e.target.classList.add("in")));
document.querySelectorAll("section h2,section article").forEach(n=>{n.classList.add("rv");io.observe(n)});
