import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
const dist=new URL("../dist/",import.meta.url);
const asset=(name)=>{assert.match(name,/^(?:\.\/)?assets\/[\w.-]+$/);return readFile(new URL(name,dist),"utf8");};
const html=await readFile(new URL("index.html",dist),"utf8");
const style=/<link\b(?=[^>]*rel="stylesheet")(?=[^>]*href="([^"]+)")[^>]*>/g;
const script=/<script\b(?=[^>]*type="module")(?=[^>]*src="([^"]+)")[^>]*><\/script>/g;
const styles=[...html.matchAll(style)],scripts=[...html.matchAll(script)];
assert.ok(styles.length&&scripts.length===1,"Expected one bundled game script and a stylesheet");
let output=html;
for(const m of styles){
  const css=await asset(m[1]);assert.doesNotMatch(css,/url\(["']?(?:\.?\/)?assets\//i);
  output=output.replace(m[0],()=>"<style>"+css.replace(/<\/style/gi,"<\\/style")+"</style>");
}
const js=await asset(scripts[0][1]);
output=output.replace(scripts[0][0],()=>'<script type="module">'+js.replace(/<\/script/gi,"<\\/script")+'</script>');
assert.doesNotMatch(output,/<link\b[^>]*rel="modulepreload"[^>]*>/);
const license=await Promise.all(["third-party.md","licenses/three.txt","licenses/rapier-Apache-2.0.txt"]
  .map(p=>readFile(new URL("../docs/"+p,import.meta.url),"utf8")));
output+="\n<!-- Bundled third-party notices\n"+license.join("\n\n").replace(/--/g,"- -")+"\n-->\n";
await writeFile(new URL("Project-Leonida.html",dist),output);
console.log("Standalone HTML:",Buffer.byteLength(output),"bytes");
