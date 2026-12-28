// Napojení na Firebase: přihlášení, role a sdílené poznámky k parcelám.
// Sestavuje se do vendor/firebase/cloud.js a načítá se jen při přihlášení (viz js/mapa-account.js).
import {initializeApp} from 'firebase/app';
import {getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut} from 'firebase/auth';
import {arrayUnion, Bytes, collection, doc, getDoc, getDocs, getFirestore, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch} from 'firebase/firestore';

// Konfigurace webové aplikace není tajná. Data chrání pravidla ve firebase/firestore.rules.
const app = initializeApp({
  apiKey: 'AIzaSyDAQL6zVZK4ytq5-vGW7L7AxmGk1QCkaIs',
  authDomain: 'geoboss-ab95c.firebaseapp.com',
  projectId: 'geoboss-ab95c',
  storageBucket: 'geoboss-ab95c.firebasestorage.app',
  messagingSenderId: '634121737148',
  appId: '1:634121737148:web:9b1f25c93912006e0c51b9'
});
const auth = getAuth(app);
auth.languageCode = 'cs';
const db = getFirestore(app);
const noteRef = id => doc(db, 'poznamky', id);
const photoRef = (id, photo) => doc(db, 'poznamky', id, 'fotky', photo);
let account = null;

// Zmenší fotku na delší stranu 1600 px a pod 700 kB, aby se vešla do jednoho záznamu databáze (limit 1 MB).
const limit = 700000;
const shrink = async file => {
  if (file.type === 'application/pdf') {
    if (file.size > 900000) throw Object.assign(Error('pdf'), {code: 'geoboss/pdf'});
    return file;
  }
  const image = await createImageBitmap(file, {imageOrientation: 'from-image'});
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
    if (blob && blob.size <= limit) { image.close(); return blob; }
  }
  image.close();
  throw Object.assign(Error('photo'), {code: 'geoboss/photo'});
};

const signature = () => ({autor: auth.currentUser.uid, autorJmeno: account.name, upraveno: serverTimestamp()});
const fromSnapshot = data => ({
  project: data.project, number: data.number, note: data.note || '', center: [data.lat, data.lon],
  attachments: data.fotky || [], author: data.autorJmeno || '', owner: data.zalozil,
  updatedAt: data.upraveno?.toMillis?.() ?? Date.now()
});
const base = (id, record) => ({
  project: record.project, parcela: id, number: String(record.number),
  lat: record.center[0], lon: record.center[1], ...signature()
});

window.geoBossCloud = {
  // Zavolá se po přihlášení (s údaji účtu), po odhlášení s null.
  onAccount(callback) {
    return onAuthStateChanged(auth, async user => {
      account = null;
      if (!user) { callback(null); return; }
      try {
        const data = (await getDoc(doc(db, 'users', user.uid))).data();
        if (auth.currentUser?.uid !== user.uid) return;
        if (!data || !['geodet', 'zakaznik'].includes(data.role)) {
          await signOut(auth);
          callback(null, 'Účet zatím nemá přidělený přístup. Ozvěte se správci GeoBossu.');
          return;
        }
        account = {uid: user.uid, email: user.email, name: data.name || user.email, role: data.role,
          projects: Array.isArray(data.projects) ? data.projects : []};
        callback(account);
      } catch {
        callback(null, 'Přístup se nepodařilo ověřit. Zkontrolujte připojení a zkuste to znovu.');
      }
    });
  },
  signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
  signOut: () => signOut(auth),
  resetPassword: email => sendPasswordResetEmail(auth, email),

  // Živě sleduje poznámky. Geodet všechny, zákazník jen ze svých zakázek.
  watchNotes(onChange, onError) {
    const notes = collection(db, 'poznamky');
    const sources = account.role === 'geodet' ? [notes]
      : account.projects.map(project => query(notes, where('project', '==', project)));
    const parts = sources.map(() => new Map());
    const stops = sources.map((source, index) => onSnapshot(source, snapshot => {
      parts[index] = new Map(snapshot.docs.map(item => [item.id, fromSnapshot(item.data())]));
      onChange(Object.fromEntries(parts.flatMap(part => [...part])));
    }, onError));
    return () => stops.forEach(stop => stop());
  },
  async saveNote(id, record, isNew) {
    await setDoc(noteRef(id), {...base(id, record), note: record.note || '',
      ...(isNew ? {zalozil: auth.currentUser.uid, fotky: []} : {})}, {merge: true});
  },
  async addPhotos(id, record, files, isNew) {
    const ready = await Promise.all(files.map(async file => {
      const blob = await shrink(file);
      return {id: crypto.randomUUID(), name: (file.name || 'fotka.jpg').slice(0, 120), type: blob.type,
        bytes: Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()))};
    }));
    if (isNew) await this.saveNote(id, record, true);
    for (const photo of ready) {
      const batch = writeBatch(db);
      batch.set(photoRef(id, photo.id), {project: record.project, type: photo.type, data: photo.bytes,
        autor: auth.currentUser.uid, vlozeno: serverTimestamp()});
      batch.set(noteRef(id), {...base(id, record), ...(record.note ? {note: record.note} : {}),
        fotky: arrayUnion({id: photo.id, name: photo.name})}, {merge: true});
      await batch.commit();
    }
  },
  async readPhoto(id, photo) {
    const data = (await getDoc(photoRef(id, photo))).data();
    return data && new Blob([data.data.toUint8Array()], {type: data.type});
  },
  async removeNote(id, record) {
    const stored = await getDocs(query(collection(db, 'poznamky', id, 'fotky'), where('project', '==', record.project)));
    const batch = writeBatch(db);
    stored.docs.forEach(item => batch.delete(item.ref));
    batch.delete(noteRef(id));
    await batch.commit();
  }
};
