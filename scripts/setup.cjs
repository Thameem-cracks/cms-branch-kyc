const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

const root=path.resolve(__dirname,'..');
process.chdir(root);
async function main(){
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major<22||(major===22&&minor<12))throw new Error('Install Node.js 22.12 or newer from https://nodejs.org.');
  const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
  const lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'));
  for(const [location,entry]of Object.entries(lock.packages||{})){
    if(location&&!entry.link&&(!entry.version||!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/.test(entry.version)))throw new Error('This package-lock.json contains an invalid version. Please use the corrected application ZIP.');
  }
  for(const group of ['dependencies','devDependencies'])for(const [name,version]of Object.entries(pkg[group]||{})){
    if(lock.packages?.['']?.[group]?.[name]!==version)throw new Error('package.json and package-lock.json do not match. Run npm install after your dependency changes.');
  }
  function complete(){
    for(const [location,entry]of Object.entries(lock.packages)){
      if(!location||entry.link||entry.optional)continue;
      try{if(JSON.parse(fs.readFileSync(path.join(root,location,'package.json'),'utf8')).version!==entry.version)return false;}catch{return false;}
    }
    return true;
  }
  async function probe(){
    await Promise.all(Object.keys({...pkg.dependencies,...pkg.devDependencies}).map(name=>import(name)));
  }
  let ready=complete();
  if(ready)try{await probe();}catch{ready=false;}
  if(!ready){
    console.log('Installing / repairing application dependencies from the lockfile...');
    const npmCli=process.env.npm_execpath||path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
    if(!fs.existsSync(npmCli))throw new Error('npm was not found. Reinstall Node.js with npm, then try again.');
    const result=spawnSync(process.execPath,[npmCli,'ci','--no-audit','--no-fund'],{cwd:root,stdio:'inherit'});
    if(result.error)throw result.error;
    if(result.status!==0)throw new Error('npm could not finish installing dependencies. The detailed npm error is shown above. Fix that error, then run START-APP.cmd again; it will retry the partial installation.');
    if(!complete())throw new Error('Some required dependencies are still missing. Please retry installation.');
    await probe();
  }
  console.log('Dependencies verified. Ready to start CMS Branch KYC.');
}
main().catch(error=>{console.error('\nSetup failed: '+error.message);process.exitCode=1;});
