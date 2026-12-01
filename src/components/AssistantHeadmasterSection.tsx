// @ts-nocheck
import { MessagesSection } from "./SitePages";

/* হোম পেজে প্রধান শিক্ষক ও সহকারী প্রধান শিক্ষকের বাণী — দুটি একই ডিজাইনের কার্ডে */
interface Props {
  lang: "bn" | "en";
  settings: Record<string, string | undefined>;
  onMore?: () => void;
}

export function AssistantHeadmasterSection({ lang, settings, onMore }: Props) {
  return <MessagesSection lang={lang} settings={settings} onMore={onMore} />;
}
