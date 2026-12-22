import { SmartLeadWorkspace } from "@/components/SmartLeadWorkspace";
import { getRuntimeCapabilities } from "@/lib/adapters";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialCapabilities = getRuntimeCapabilities();
  return <SmartLeadWorkspace initialCapabilities={initialCapabilities} />;
}
