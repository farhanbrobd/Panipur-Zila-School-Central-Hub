import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { centralDb } from "./rbac";

/* নোটিশের পিডিএফ ফাইল সাইটের মূল কনটেন্টের ভেতরে রাখা হয় না (রাখলে প্রতিটি দর্শকের পেজ ভারী হয়ে হ্যাং করত)।
   ফাইলটি আলাদা ডকুমেন্টে (site/nf_<id>, nf_<id>_0, _1 …) থাকে এবং দর্শক "দেখুন/ডাউনলোড" চাপলে তবেই লোড হয়।
   বিদ্যমান Firestore Rules (site/{docId}) এই কাজের জন্যই যথেষ্ট — নতুন কোনো Rule লাগবে না। */
const CHUNK = 700_000; // অক্ষর (base64); প্রতিটি ডকুমেন্ট ১ MB-এর নিচে থাকে
export const MAX_PDF_BYTES = 4 * 1024 * 1024;

const headId = (id: string) => `nf_${id}`;
const partId = (id: string, i: number) => `nf_${id}_${i}`;
const cache = new Map<string, string>();

export async function uploadNoticePdf(id: string, dataUrl: string, name: string): Promise<void> {
  const parts = Math.max(1, Math.ceil(dataUrl.length / CHUNK));
  // কয়েকটি করে একসাথে লেখা হয়, যাতে বড় ফাইলও দ্রুত হয়
  const idx = Array.from({ length: parts }, (_, i) => i);
  for (let s = 0; s < idx.length; s += 4) {
    await Promise.all(
      idx.slice(s, s + 4).map((i) =>
        setDoc(doc(centralDb, "site", partId(id, i)), { d: dataUrl.slice(i * CHUNK, (i + 1) * CHUNK) })
      )
    );
  }
  // মূল ডকুমেন্ট সবার শেষে — যাতে অর্ধেক ফাইল কেউ না পায়
  await setDoc(doc(centralDb, "site", headId(id)), { parts, name, at: Date.now() });
  cache.set(id, dataUrl);
}

export async function fetchNoticePdf(id: string): Promise<string> {
  const hit = cache.get(id);
  if (hit) return hit;
  const head = await getDoc(doc(centralDb, "site", headId(id)));
  if (!head.exists()) throw new Error("ফাইলটি পাওয়া যায়নি");
  const parts = Number(head.data().parts) || 0;
  const snaps = await Promise.all(Array.from({ length: parts }, (_, i) => getDoc(doc(centralDb, "site", partId(id, i)))));
  const data = snaps.map((s) => String(s.data()?.d ?? "")).join("");
  if (!data.startsWith("data:")) throw new Error("ফাইলটি অসম্পূর্ণ");
  cache.set(id, data);
  return data;
}

/* পুরনো ফাইল মোছা (শুধু Super Admin পারে; না পারলে নীরবে বাদ — কোনো ক্ষতি নেই) */
export async function deleteNoticePdf(id: string): Promise<void> {
  try {
    const head = await getDoc(doc(centralDb, "site", headId(id)));
    const parts = head.exists() ? Number(head.data().parts) || 0 : 0;
    await Promise.all(Array.from({ length: parts }, (_, i) => deleteDoc(doc(centralDb, "site", partId(id, i)))));
    await deleteDoc(doc(centralDb, "site", headId(id)));
  } catch {
    /* ignore */
  }
  cache.delete(id);
}
