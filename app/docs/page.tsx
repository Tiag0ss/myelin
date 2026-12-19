import ManualPageShell from '@/app/docs/_components/ManualPageShell';
import { MANUAL_START_SLUG } from '@/lib/docs/manualCatalog';

export default function DocsHomePage() {
  return <ManualPageShell slug={MANUAL_START_SLUG} />;
}
