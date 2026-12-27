const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const React=require('react');
const {renderToString}=require('react-dom/server');

function load(file,imports){
 const module={exports:{}};
 const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(source,{module,exports:module.exports,require:name=>{
  if(name in imports)return imports[name];
  if(['react','react/jsx-runtime'].includes(name))return require(name);
  throw Error('Unexpected import '+name);
 }},{filename:file});
 return module.exports;
}
const highlight=load('lib/clusters/sql-highlight.ts',{});
const {default:Editor}=load('components/dashboard/sql-editor.tsx',{
 '@/lib/clusters/sql-highlight':highlight,'./sql-editor.module.css':{default:{editor:'editor'}},
});
for(const value of ['', '\n', 'SELECT 1;', 'SELECT 1;\n', "SELECT '<script>alert(1)</script>'; "]){
 const html=renderToString(React.createElement(Editor,{value,onChange:()=>{},'aria-label':'SQL query'}));
 // HTML parsing drops an LF immediately following <pre>. A real element
 // must precede the empty editor's padding newline on the server too.
 const layer=html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)?.[1];
 assert.ok(layer?.startsWith('<code>'),html);
 assert.ok(layer.endsWith('\n</code>'),html);
 assert.equal(html.includes('<script>'),false);
 assert.match(html,/<textarea[^>]*aria-label="SQL query"/);
}
console.log('PASS empty, newline-only, populated and trailing-newline SQL render with a parser-safe highlight layer');
