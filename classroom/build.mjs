import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const admin = process.argv.includes('--teacher')
let code
if (admin) {
  const html = await readFile('classroom/teacher.html','utf8')
  code = (await readFile('classroom/teacher.mjs','utf8')).replace('/*HTML*/null',()=>JSON.stringify(html))
} else {
  const files = {}
  for (const path of ['index.html','mars.svg',...(await readdir('dist/assets')).map(n=>'assets/'+n)]) files['/'+path] = await readFile(join('dist',path),'utf8')
  code = (await readFile('classroom/polar.mjs','utf8')).replaceAll('export ','')+'\n'+(await readFile('classroom/rooms.mjs','utf8')).replace("import {newWorld,settle,validVote} from './polar.mjs'",'')
  code += '\nconst files='+JSON.stringify(files)+';\n'+await readFile('classroom/game-worker.mjs','utf8')
}
code = (await readFile('classroom/sign.mjs','utf8'))+'\n'+code.replace("import {commandSignature} from './sign.mjs'", '')
await mkdir('dist/server',{recursive:true})
await writeFile('dist/server/index.js',code)
