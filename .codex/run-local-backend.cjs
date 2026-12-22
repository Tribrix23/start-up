const {spawn}=require('node:child_process');
require('@next/env').loadEnvConfig(process.cwd(),true);
const child=spawn('C:/Program Files/Go/bin/go.exe',['run','.'],{cwd:process.cwd()+'/backend',env:process.env,windowsHide:true,stdio:'inherit'});
child.on('exit',code=>{process.exitCode=code??1});
