// Zkušební režim fotek k trasám bez přihlášení: /mapa.html?zkouska=TAJNY_KOD
// Kód je jen v odkazu a v pravidlech databáze (viz firebase/zkouska.rules). Zkouška má datum konce.
import {initializeApp} from 'firebase/app';
import {Bytes, collection, doc, getDoc, getFirestore, onSnapshot, serverTimestamp, writeBatch} from 'firebase/firestore';

const db = getFirestore(initializeApp({
  apiKey: 'AIzaSyDAQL6zVZK4ytq5-vGW7L7AxmGk1QCkaIs', // veřejný identifikátor, data chrání pravidla
  authDomain: 'geoboss-ab95c.firebaseapp.com',
  projectId: 'geoboss-ab95c',
  appId: '1:634121737148:web:9b1f25c93912006e0c51b9'
}));

// Zmenší fotku pod 700 kB, aby se vešla do jednoho záznamu databáze (limit 1 MB).
const shrink = async file => {
  if (file.type === 'application/pdf') {
    if (file.size > 900000) throw Object.assign(Error('pdf'), {code: 'geoboss/pdf'});
    return file;
  }
  const image = await createImageBitmap(file, {imageOrientation: 'from-image'})
    .catch(() => { throw Object.assign(Error('photo'), {code: 'geoboss/photo'}); });
  for (const [side, quality] of [[1600, 0.82], [1600, 0.68], [1200, 0.7], [900, 0.6]]) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 700000) { image.close(); return blob; }
  }
  image.close();
  throw Object.assign(Error('photo'), {code: 'geoboss/photo'});
};

window.geoBossTrial = code => ({
  watch(onChange, onError) {
    return onSnapshot(collection(db, 'zkouska', code, 'fotky'), snapshot => onChange(snapshot.docs
      .map(item => ({id: item.id, ...item.data(), time: item.data().vlozeno?.toMillis() ?? Date.now()}))
      .sort((a, b) => a.time - b.time)), onError);
  },
  async add(route, files) {
    for (const file of files) {
      const blob = await shrink(file);
      const id = crypto.randomUUID();
      const batch = writeBatch(db);
      batch.set(doc(db, 'zkouska', code, 'soubory', id), {type: blob.type,
        data: Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()))});
      batch.set(doc(db, 'zkouska', code, 'fotky', id), {trasa: route, type: blob.type,
        name: (file.name || 'fotka.jpg').slice(0, 120), vlozeno: serverTimestamp()});
      await batch.commit();
    }
  },
  async read(id) {
    const data = (await getDoc(doc(db, 'zkouska', code, 'soubory', id))).data();
    return data && new Blob([data.data.toUint8Array()], {type: data.type});
  }
});
