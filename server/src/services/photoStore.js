const { rows } = require('./store');
// Table/column names are fixed internal constants, never supplied by a request.
const tables = { admin: ['admin_photos', 'user_id'], customer: ['customer_photos', 'customer_id'], product: ['product_photos', 'product_id'] };
async function savePhoto(c, kind, id, image) {
    const [table, key] = tables[kind];
    if (image === undefined) return;
    if (image === null) return rows(c, `DELETE FROM ${table} WHERE ${key}=?`, [id]);
    return rows(c, `INSERT INTO ${table}(${key},mime_type,image_data,image_version) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE mime_type=VALUES(mime_type),image_data=VALUES(image_data),image_version=VALUES(image_version)`, [id,image.mime,image.data,image.version]);
}
function sendPhoto(res, photo) {
    if (!photo) return res.status(404).json({message:'Image not found.'});
    res.set({'Content-Type':photo.mime_type,'Content-Disposition':'inline','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"});
    return res.send(photo.image_data);
}
module.exports = { savePhoto, sendPhoto };
