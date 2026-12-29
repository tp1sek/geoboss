// Společná databáze pro připojené počítače, bez přihlášení. Počítač se připojí jednou odkazem
// /mapa.html?zkouska=TAJNY_KOD. Kód je jen v odkazu a v pravidlech databáze (viz firebase/zkouska.rules).
import {initializeApp} from 'firebase/app';
import {arrayRemove, arrayUnion, Bytes, collection, doc, getDoc, getFirestore, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch} from 'firebase/firestore';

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

const bytesOf = async blob => Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));

window.geoBossTrial = code => {
  const at = (...path) => doc(db, 'zkouska', code, ...path);
  const all = name => collection(db, 'zkouska', code, name);
  const read = async id => {
    const data = (await getDoc(at('soubory', id))).data();
    return data && new Blob([data.data.toUint8Array()], {type: data.type});
  };
  const parcel = record => ({number: String(record.number), project: record.project,
    lat: record.center[0], lon: record.center[1], upraveno: serverTimestamp()});
  return {
    // Fotky k trasám
    watch(onChange, onError) {
      return onSnapshot(all('fotky'), snapshot => onChange(snapshot.docs
        .map(item => ({id: item.id, ...item.data(), time: item.data().vlozeno?.toMillis() ?? Date.now()}))
        .sort((a, b) => a.time - b.time)), onError);
    },
    async add(route, files, points = []) {
      const ids = [];
      for (const [index, file] of files.entries()) {
        const blob = await shrink(file);
        const id = crypto.randomUUID();
        const batch = writeBatch(db);
        batch.set(at('soubory', id), {type: blob.type, data: await bytesOf(blob)});
        batch.set(at('fotky', id), {trasa: route, type: blob.type,
          name: (file.name || 'fotka.jpg').slice(0, 120), vlozeno: serverTimestamp(),
          ...(points[index] ? {lat: points[index][0], lon: points[index][1]} : {})});
        await batch.commit();
        if (blob.type !== 'application/pdf') ids.push(id);
      }
      return ids;
    },
    place: (id, [lat, lon]) => updateDoc(at('fotky', id), {lat, lon}),
    rename: (id, name) => updateDoc(at('fotky', id), {name: name.slice(0, 120)}),
    async remove(id) {
      const batch = writeBatch(db);
      batch.delete(at('fotky', id));
      batch.delete(at('soubory', id));
      await batch.commit();
    },
    read,
    // Poznámky a fotky k parcelám (stejné rozhraní, jaké bude mít přihlášený účet)
    notes: {
      watchNotes(onChange, onError) {
        return onSnapshot(all('parcely'), snapshot => onChange(Object.fromEntries(snapshot.docs.map(item => {
          const data = item.data();
          return [item.id, {project: data.project, number: data.number, note: data.note || '', center: [data.lat, data.lon],
            attachments: data.fotky || [], updatedAt: data.upraveno?.toMillis() ?? Date.now()}];
        }))), onError);
      },
      saveNote: (id, record, isNew) => setDoc(at('parcely', id),
        {...parcel(record), note: record.note || '', ...(isNew ? {fotky: []} : {})}, {merge: true}),
      async addPhotos(id, record, files, isNew) {
        const ready = [];
        for (const file of files) ready.push({id: crypto.randomUUID(), name: (file.name || 'fotka.jpg').slice(0, 120), blob: await shrink(file)});
        if (isNew) await this.saveNote(id, record, true);
        for (const photo of ready) {
          const batch = writeBatch(db);
          batch.set(at('soubory', photo.id), {type: photo.blob.type, data: await bytesOf(photo.blob)});
          batch.set(at('parcely', id), {...parcel(record), ...(record.note ? {note: record.note} : {}),
            fotky: arrayUnion({id: photo.id, name: photo.name})}, {merge: true});
          await batch.commit();
        }
      },
      readPhoto: (id, photo) => read(photo),
      renamePhoto: (id, photo, name) => runTransaction(db, async change => {
        const note = await change.get(at('parcely', id));
        change.update(at('parcely', id), {upraveno: serverTimestamp(),
          fotky: note.data().fotky.map(item => item.id === photo ? {...item, name: name.slice(0, 120)} : item)});
      }),
      // Smaže jednu fotku. Zůstane-li parcela bez poznámky i fotek, smaže se celý záznam.
      async removePhoto(id, record, photo) {
        const gone = (record.attachments || []).filter(item => item.id === photo);
        if (!record.note && record.attachments.length === gone.length) return this.removeNote(id, record);
        const batch = writeBatch(db);
        batch.delete(at('soubory', photo));
        batch.update(at('parcely', id), {fotky: arrayRemove(...gone), upraveno: serverTimestamp()});
        await batch.commit();
      },
      async removeNote(id, record) {
        const batch = writeBatch(db);
        for (const photo of record.attachments || []) batch.delete(at('soubory', photo.id));
        batch.delete(at('parcely', id));
        await batch.commit();
      }
    }
  };
};
