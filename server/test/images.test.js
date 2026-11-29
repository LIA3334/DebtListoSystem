const test = require('node:test'), assert = require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {parseImage,imageRequest,MAX_BYTES}=require('../src/services/images');
const fixture = ext=>fs.readFileSync(path.join(__dirname,'fixtures','test-photo.'+ext));
const uri=(mime,buf)=>`data:${mime};base64,${buf.toString('base64')}`;
for(const [ext,mime] of [['png','image/png'],['jpg','image/jpeg'],['webp','image/webp']]) test('accepts real '+ext+' image and returns stable version',()=>{
    const data=fixture(ext), photo=parseImage(uri(mime,data)); assert.equal(photo.mime,mime); assert.deepEqual(photo.data,data); assert.match(photo.version,/^[a-f0-9]{64}$/); assert.equal(parseImage(uri(mime,data)).version,photo.version);
});
test('rejects SVG, fake JPEG, mismatched MIME, invalid base64 and oversized photos',()=>{
    for(const value of [uri('image/svg+xml',Buffer.from('<svg/>')),uri('image/jpeg',Buffer.from([255,216,255,1,2,3,4,5,6,7,8,9,10,11,255,217])),uri('image/png',fixture('jpg')),'data:image/png;base64,@@@','data:image/png;base64,AAAA=',uri('image/png',Buffer.alloc(MAX_BYTES+1)),undefined,'https://example.org/image.png']) assert.throws(()=>parseImage(value));
});
test('rejects PNG with dimensions over maximum',()=>{const b=fixture('png');b.writeUInt32BE(9000,16);assert.throws(()=>parseImage(uri('image/png',b)));});
test('null explicitly removes an image',()=>assert.equal(parseImage(null),null));
test('larger JSON parser only enabled on photo and product writes',()=>{
    for(const [m,p] of [['PUT','/api/profile/photo'],['POST','/api/products'],['PUT','/api/products/123']]) assert.equal(imageRequest(m,p),true);
    for(const [m,p] of [['POST','/api/payments'],['GET','/api/profile/photo'],['PUT','/api/products/12/stock'],['PUT','/api/profile/photo/7'],['POST','/api/auth/login']]) assert.equal(imageRequest(m,p),false);
});
