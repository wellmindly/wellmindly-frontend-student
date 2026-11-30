import { LegalPage } from "./legal/LegalPage";
import { TERMS_OF_SERVICE } from "./legal/legalContent";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";

export function TermsPage() {
  usePageMeta(PAGE_META.terms);
  return <LegalPage doc={TERMS_OF_SERVICE} />;
}
