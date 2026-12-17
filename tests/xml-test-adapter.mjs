// Fixture-only subset of DOMParser for Node's test runner. Production uses the
// browser's standards-compliant XML parser. Never bundle this file in public/.
const unescapeXML = s => s.replace(/&(lt|gt|amp|quot|apos|#x[a-f0-9]+|#\d+);/gi, (_, e) => {
  if (e[0]==='#') return String.fromCodePoint(e[1]==='x'?parseInt(e.slice(2),16):Number(e.slice(1)));
  return {lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"}[e];
});
const local = name => name.split(':').pop();
class Element {
  constructor(name, attrs) {
    this.name=name;
    this.localName=local(name);
    this.attributes=attrs;
    this.children=[];
    this.content=[];
  }
  getAttribute(name){return this.attributes.find(x=>x.name===name)?.value ?? null;}
  get textContent(){return this.content.map(v=>typeof v==='string'?v:v.textContent).join('');}
}
export class DOMParser {
  parseFromString(text) {
    const root=new Element('#document',[]);
    const stack=[root], errors=[];
    for (const [part] of text.matchAll(/<\?[^]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]+>|[^<]+/g)) {
      const parent=stack.at(-1);
      if (part.startsWith('<?')||part.startsWith('<!--')) continue;
      if (part.startsWith('<![CDATA[')){parent.content.push(part.slice(9,-3));continue;}
      if (!part.startsWith('<')){parent.content.push(unescapeXML(part));continue;}
      if (part.startsWith('</')){
        if (stack.length<=1||stack.pop().name!==part.slice(2,-1).trim()){errors.push(true);break;}
        continue;
      }
      const tag=/^<([^\s/>]+)/.exec(part)?.[1];
      if (!tag){errors.push(true);break;}
      const attrs=Array.from(part.matchAll(/([^\s=/>]+)\s*=\s*(["'])(.*?)\2/g), ([,name,,v])=>({name,localName:local(name),value:unescapeXML(v)}));
      const el=new Element(tag,attrs);
      parent.children.push(el);parent.content.push(el);
      if (!part.endsWith('/>'))stack.push(el);
    }
    if (stack.length!==1||root.children.length!==1)errors.push(true);
    return {documentElement:root.children[0],getElementsByTagName:k=>k==='parsererror'?errors:[]};
  }
}
