// Bir martalik: eski unique indeksni o'chiradi va eski javoblarga wave: 1 qo'yadi
require('dotenv').config();
const mongoose = require('mongoose');

const uri =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  process.env.MONGO_URL ||
  process.env.DATABASE_URL;

(async () => {
  if (!uri) {
    console.error('.env da Mongo ulanish manzili topilmadi (MONGODB_URI / MONGO_URI)');
    process.exit(1);
  }

  await mongoose.connect(uri);
  const col = mongoose.connection.collection('adaptationresponses');

  const indexes = await col.indexes();
  console.log('Hozirgi indekslar:', indexes.map((i) => i.name).join(', '));

  if (indexes.some((i) => i.name === 'survey_1_employee_1')) {
    await col.dropIndex('survey_1_employee_1');
    console.log('✔ survey_1_employee_1 indeksi o‘chirildi');
  } else {
    console.log('• survey_1_employee_1 indeksi yo‘q (allaqachon o‘chirilgan)');
  }

  const r = await col.updateMany({ wave: { $exists: false } }, { $set: { wave: 1 } });
  console.log(`✔ ${r.modifiedCount} ta javobga wave: 1 qo‘yildi`);

  await mongoose.disconnect();
  console.log('Tayyor.');
  process.exit(0);
})().catch((e) => {
  console.error('Xato:', e.message);
  process.exit(1);
});