import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import { centralDb } from "./rbac";

/* শিক্ষার্থীর ব্যক্তিগত তথ্য — Firestore-এর `students` কালেকশনে (central-hub-pzs) থাকে।
   এই কালেকশন পাবলিক নয়: Rules অনুযায়ী শুধু অনুমোদিত অ্যাডমিন পড়তে/লিখতে পারে।
   ওয়েবসাইটের পাবলিক কনটেন্ট (site/content)-এ এই তথ্য কখনো যায় না। */
export interface StudentRec {
  id: string;
  name: string;
  roll: number;
  cls: string;
  section?: string;
  father?: string;
  mother?: string;
  addr?: string;
  photo?: string;
  year?: string;
  group?: string;
}

const COL = "students";

export async function fetchStudents(): Promise<StudentRec[]> {
  const snap = await getDocs(collection(centralDb, COL));
  return snap.docs
    .map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ""),
        roll: Number(x.roll) || 0,
        cls: String(x.cls || ""),
        section: String(x.section || ""),
        father: String(x.father || ""),
        mother: String(x.mother || ""),
        addr: String(x.addr || ""),
        photo: String(x.photo || ""),
        year: String(x.year || ""),
        group: String(x.group || ""),
      } as StudentRec;
    })
    .sort((a, b) => Number(a.cls) - Number(b.cls) || a.roll - b.roll);
}

function payload(s: StudentRec, keepPhoto: boolean) {
  const p: Record<string, unknown> = {
    name: s.name,
    roll: s.roll,
    cls: s.cls,
    section: s.section || "",
    father: s.father || "",
    mother: s.mother || "",
    addr: s.addr || "",
    year: s.year || "",
    group: s.group || "",
    updatedAt: serverTimestamp(),
  };
  // ফলাফল পোর্টাল থেকে ইম্পোর্টের সময় আগে দেওয়া ছবি যেন মুছে না যায়
  if (!keepPhoto || s.photo) p.photo = s.photo || "";
  return p;
}

export async function saveStudent(s: StudentRec): Promise<void> {
  await setDoc(doc(centralDb, COL, s.id), payload(s, false), { merge: true });
}

export async function saveStudentsBulk(list: StudentRec[]): Promise<void> {
  for (let i = 0; i < list.length; i += 400) {
    const b = writeBatch(centralDb);
    list.slice(i, i + 400).forEach((s) => b.set(doc(centralDb, COL, s.id), payload(s, true), { merge: true }));
    await b.commit();
  }
}

export async function removeStudent(id: string): Promise<void> {
  await deleteDoc(doc(centralDb, COL, id));
}
