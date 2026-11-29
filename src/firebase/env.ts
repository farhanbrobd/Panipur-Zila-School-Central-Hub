/* বিল্ড-টাইমে Cloudflare/Netlify থেকে মান না এলে (বা ফাঁকা/স্পেসসহ এলে) ডিফল্ট মান ব্যবহার হবে।
   Firebase web config পাবলিক তথ্য; আসল সুরক্ষা Firestore Rules-এ। */
export const pick = (value: string | undefined, fallback: string): string =>
  (value ?? "").trim() || fallback;
