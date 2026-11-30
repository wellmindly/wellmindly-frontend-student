import { LegalPage } from "./legal/LegalPage";
import { PRIVACY_POLICY } from "./legal/legalContent";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";

export function PrivacyPage() {
  usePageMeta(PAGE_META.privacy);
  return <LegalPage doc={PRIVACY_POLICY} />;
}
