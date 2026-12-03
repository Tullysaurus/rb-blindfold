import BrowserOnly from "@/components/BrowserOnly";
import MemorizeView from "@/views/MemorizeView";

export default function Page() {
  return (
    <BrowserOnly>
      <MemorizeView />
    </BrowserOnly>
  );
}
