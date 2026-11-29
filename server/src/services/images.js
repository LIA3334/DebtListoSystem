const crypto = require('node:crypto');
const { fail } = require('./finance');
const MAX_BYTES = 2 * 1024 * 1024;
const PNG = Buffer.from([137,80,78,71,13,10,26,10]);
const validDimensions = (w,h) => w > 0 && h > 0 && w <= 8192 && h <= 8192;
function validJPEG(data) {
    if (data.length < 16 || data[0] !== 255 || data[1] !== 216 || data[data.length-2] !== 255 || data[data.length-1] !== 217) return false;
    let pos = 2, dimensions = false;
    const sof = new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    while (pos < data.length-2) {
        if (data[pos++] !== 255) return false;
        while (data[pos] === 255) pos++;
        const marker = data[pos++];
        if (pos+2 > data.length) return false;
        const length = data.readUInt16BE(pos);
        if (length < 2 || pos+length > data.length-2) return false;
        if (sof.has(marker)) {
            if (length < 8 || !validDimensions(data.readUInt16BE(pos+5),data.readUInt16BE(pos+3))) return false;
            dimensions = true;
        }
        if (marker === 0xda) return dimensions && length >= 6 && pos+length < data.length-2;
        pos += length;
    }
    return false;
}
function validWebP(data) {
    if (data.length < 25 || data.toString('ascii',0,4) !== 'RIFF' || data.toString('ascii',8,12) !== 'WEBP' || data.readUInt32LE(4)+8 !== data.length) return false;
    const type=data.toString('ascii',12,16), size=data.readUInt32LE(16);
    if (20+size+(size%2)>data.length) return false;
    if (type==='VP8X') return size===10 && data.length>=30 && validDimensions(data.readUIntLE(24,3)+1,data.readUIntLE(27,3)+1);
    if (type==='VP8L' && size>=5 && data[20]===0x2f) { const bits=data.readUInt32LE(21); return validDimensions((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1); }
    if (type==='VP8 ' && size>=10 && data.subarray(23,26).toString('hex')==='9d012a') return validDimensions(data.readUInt16LE(26)&0x3fff,data.readUInt16LE(28)&0x3fff);
    return false;
}
// Do not trust filenames or a client-supplied MIME type. Only raster formats are served.
function parseImage(value) {
    if (value === null) return null;
    if (typeof value !== 'string' || value.length > Math.ceil(MAX_BYTES / 3) * 4 + 40)
        fail('Image must be a JPEG, PNG or WebP of at most 2 MB.');
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!m || m[2].length % 4 !== 0) fail('Invalid image format. Use JPEG, PNG or WebP.');
    const data = Buffer.from(m[2], 'base64');
    if (!data.length || data.length > MAX_BYTES || data.toString('base64') !== m[2]) fail('Invalid image or image exceeds 2 MB.');
    let mime;
    if (data.length >= 45 && data.subarray(0,8).equals(PNG) && data.readUInt32BE(8) === 13 && data.toString('ascii',12,16) === 'IHDR' && data.subarray(-12).toString('hex') === '0000000049454e44ae426082' && data.readUInt32BE(16) > 0 && data.readUInt32BE(20) > 0 && data.readUInt32BE(16) <= 8192 && data.readUInt32BE(20) <= 8192) mime = 'image/png';
    else if (validJPEG(data)) mime = 'image/jpeg';
    else if (validWebP(data)) mime = 'image/webp';
    if (mime !== m[1]) fail('Image content does not match its format.');
    return { mime, data, version: crypto.createHash('sha256').update(data).digest('hex') };
}
// Only these exact write routes may use the larger JSON request body.
function imageRequest(method, path) {
    return (method === 'PUT' && path === '/api/profile/photo') || (method === 'POST' && path === '/api/products') || (method === 'PUT' && /^\/api\/products\/\d+$/.test(path));
}
module.exports = { parseImage, imageRequest, MAX_BYTES };
