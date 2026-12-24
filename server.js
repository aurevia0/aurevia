import http from "node:http";
import fs from "node:fs";
import crypto from "node:crypto";
import {DatabaseSync} from "node:sqlite";

const db=new DatabaseSync(process.env.DB||"aurevia.db");
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,salt TEXT,hash TEXT);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),cents INTEGER NOT NULL,note TEXT NOT NULL,at TEXT DEFAULT CURRENT_TIMESTAMP);`);
const sessions=new Map();
const hash=(p,s)=>crypto.scryptSync(p,s,32);
const balance=id=>db.prepare("SELECT COALESCE(SUM(cents),0) AS cents FROM ledger WHERE user_id=?").get(id).cents;
const adminUser=process.env.ADMIN_USERNAME;
const adminPassword=process.env.ADMIN_PASSWORD;
if(!adminUser||!adminPassword||adminPassword.length<12){
 console.warn("Set ADMIN_USERNAME and ADMIN_PASSWORD (12+ characters) before using administrator sign-in.");
}
const types={html:"text/html; charset=utf-8",css:"text/css; charset=utf-8",js:"text/javascript; charset=utf-8",txt:"text/plain; charset=utf-8"};
const server=http.createServer(async(req,res)=>{
 const send=(s,o,h={})=>{res.writeHead(s,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...h});res.end(JSON.stringify(o))};
 const path=req.url.split("?")[0];
 if(!path.startsWith("/api/")){
  const n=path==="/"?"index.html":path.slice(1);
  if(n.includes("..")||!fs.readdirSync("public").includes(n))return send(404,{error:"Not found"});
  res.writeHead(200,{"Content-Type":types[n.split(".").pop()]||"application/octet-stream","X-Content-Type-Options":"nosniff"});return res.end(fs.readFileSync("public/"+n));
 }
 try{
  let d={};
  if(req.method==="POST"){
   if(!String(req.headers["content-type"]||"").includes("application/json"))return send(415,{error:"JSON only"});
   let t="";for await(const c of req){t+=c;if(t.length>1e4)return send(413,{error:"Too large"})}d=JSON.parse(t||"{}");
  } else if(req.method!=="GET") return send(405,{error:"Method not allowed"});
  const sid=/sid=([a-f0-9]+)/.exec(req.headers.cookie||"")?.[1],me=sessions.get(sid);
  const login=v=>{const k=crypto.randomBytes(32).toString("hex");sessions.set(k,v);const secure=process.env.NODE_ENV==="production"?"; Secure":"";send(200,{role:v.role},{"Set-Cookie":`sid=${k}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure}`})};
  const email=String(d.email||"").trim().toLowerCase(),pw=String(d.password||"");
  if(path==="/api/signup"&&req.method==="POST"){
   const name=String(d.name||"").trim();
   if(!name||name.length>150||!email.includes("@")||pw.length<8)return send(400,{error:"Enter a valid name, email and password of 8+ characters."});
   if(db.prepare("SELECT 1 FROM users WHERE email=?").get(email))return send(400,{error:"That email is already registered."});
   const salt=crypto.randomBytes(16).toString("hex");
   const r=db.prepare("INSERT INTO users(name,email,salt,hash) VALUES(?,?,?,?)").run(name,email,salt,hash(pw,salt).toString("hex"));
   return login({role:"user",id:Number(r.lastInsertRowid)});
  }
  if(path==="/api/login"&&req.method==="POST"){
   if(adminUser&&adminPassword&&email===adminUser.toLowerCase()&&crypto.timingSafeEqual(hash(pw,"aurevia-admin-v1"),hash(adminPassword,"aurevia-admin-v1")))return login({role:"admin"});
   const u=db.prepare("SELECT * FROM users WHERE email=?").get(email);
   if(!u||!crypto.timingSafeEqual(hash(pw,u.salt),Buffer.from(u.hash,"hex")))return send(401,{error:"Wrong login details."});
   return login({role:"user",id:u.id});
  }
  if(path==="/api/logout"){if(sid)sessions.delete(sid);return send(200,{},{"Set-Cookie":"sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"})}
  if(!me)return send(401,{error:"Please sign in."});
  if(path==="/api/me"&&req.method==="GET"){
   if(me.role==="admin")return send(200,{role:"admin",users:db.prepare("SELECT id,name,email FROM users ORDER BY name").all().map(u=>({...u,cents:balance(u.id)}))});
   const u=db.prepare("SELECT name,email FROM users WHERE id=?").get(me.id);
   if(!u)return send(401,{error:"Account not found."});
   return send(200,{role:"user",...u,cents:balance(me.id),history:db.prepare("SELECT cents,note,at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100").all(me.id)});
  }
  if(path==="/api/profile"&&me.role==="user"&&req.method==="POST"){
   const name=String(d.name||"").trim();if(!name||name.length>150)return send(400,{error:"Enter a valid name."});
   db.prepare("UPDATE users SET name=? WHERE id=?").run(name,me.id);return send(200,{});
  }
  if(path==="/api/credit"&&req.method==="POST"){
   if(me.role!=="admin")return send(403,{error:"Administrator access required."});
   const raw=String(d.amount??"");
   if(!/^-?\d+(?:\.\d{1,2})?$/.test(raw))return send(400,{error:"Enter a valid amount with up to two decimal places."});
   const cents=Math.round(Number(raw)*100),id=Number(d.id),note=String(d.note||"Administrator adjustment").trim().slice(0,100);
   if(!Number.isSafeInteger(cents)||cents===0||!Number.isSafeInteger(id)||!db.prepare("SELECT 1 FROM users WHERE id=?").get(id)||balance(id)+cents<0||!note)return send(400,{error:"Invalid adjustment. Check the amount, user and note."});
   const insert=db.prepare("INSERT INTO ledger(user_id,cents,note) VALUES(?,?,?)");
   db.exec("BEGIN IMMEDIATE");
   try{insert.run(id,cents,note);db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}
   return send(200,{balance:balance(id)});
  }
  send(404,{error:"Not found"});
 }catch(e){console.error(e);send(500,{error:"Something went wrong."})}
});
export default server;
if(process.argv[1]?.endsWith("server.js"))server.listen(Number(process.env.PORT||3000),"0.0.0.0",()=>console.log(`Aurevia Capital listening on port ${process.env.PORT||3000}`));
