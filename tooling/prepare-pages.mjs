// Create the deployment-only home/player layout and integrity-checked offline pack.
// Native builds retain web/index.html and the unconfigured worker.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const root=path.resolve(process.argv[2]??"web"),revision=process.argv[3]??process.env.GITHUB_SHA;
if(!/^[a-f0-9]{40}$/.test(revision??""))throw Error("Expected 40-character release commit SHA");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const write=(name,text)=>fs.writeFileSync(path.join(root,name),text);
const player=read("index.prod.html").replace('src="./game.js"',`src="./game.js?rev=${revision}"`)
  .replace('href="./style.css"',`href="./style.css?rev=${revision}"`)
  .replace("</head>",`<meta name="owlfly-release" content="${revision}"></head>`);
write("play.html",player);
write("index.html",read("home.html").replace('href="./home.css"',`href="./home.css?rev=${revision}"`));
const worker=read("sw.js");
if(!worker.includes("__OWLFLY_RELEASE__"))throw Error("Expected unconfigured source worker");
write("sw.js",worker.replace("__OWLFLY_RELEASE__",revision));
function listAssets(dir){
  return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?listAssets(dir+"/"+e.name):[dir+"/"+e.name]).sort();
}
const files=["index.html","play.html","privacy.html","support.html","manifest.webmanifest","game.js","style.css","home.css",...listAssets("assets")];
const entries=files.map(name=>({url:"./"+name+(/^game\.js$|^(style|home)\.css$/.test(name)?"?rev="+revision:""),
  sha256:crypto.createHash("sha256").update(fs.readFileSync(path.join(root,name))).digest("hex")}));
write("offline-manifest.json",JSON.stringify({version:1,revision,entries},null,2)+"\n");
console.log("Prepared",entries.length,"verified offline entries for",revision);
