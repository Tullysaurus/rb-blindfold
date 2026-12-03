import BrowserOnly from "@/components/BrowserOnly";
import DrillView from "@/views/DrillView";

export default function Page() {
  return (
    <BrowserOnly>
      <DrillView />
    </BrowserOnly>
  );
}
