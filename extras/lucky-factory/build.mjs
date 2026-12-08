import { build } from 'esbuild';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
const r=await build({entryPoints:['src/main.js'],bundle:true,minify:true,format:'iife',target:'es2022',write:false,legalComments:'inline',platform:'browser'});
const html=await readFile('src/index.html','utf8');
await mkdir('dist',{recursive:true});await writeFile('dist/index.html',html.replace('/*__BUNDLE__*/',()=>r.outputFiles[0].text.replace(/[ \t]+$/gm,'').replace(/<\/script/gi,'<\\/script')));
