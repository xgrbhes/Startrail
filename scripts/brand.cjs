const path = require('node:path');
module.exports = async function brand(ctx) {
  const {rcedit} = await import('rcedit');
  const info = ctx.packager.appInfo;
  const target = path.join(ctx.appOutDir,info.productFilename+'.exe');
  await rcedit(target,{
    icon:path.resolve(__dirname,'../build/icon.ico'),
    'file-version':info.version, 'product-version':info.version,
    'version-string':{ProductName:info.productName,FileDescription:info.productName,
      InternalName:'StartrailStudy',CompanyName:'Startrail',OriginalFilename:info.productFilename+'.exe'}
  });
};
