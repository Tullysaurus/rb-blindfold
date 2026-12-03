import BrowserOnly from "@/components/BrowserOnly";
import PracticeView from "@/views/PracticeView";

export default function Page() {
  return (
    <BrowserOnly>
      <PracticeView />
    </BrowserOnly>
  );
}
