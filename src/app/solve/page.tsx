import BrowserOnly from "@/components/BrowserOnly";
import SolveView from "@/views/SolveView";

export default function Page() {
  return (
    <BrowserOnly>
      <SolveView />
    </BrowserOnly>
  );
}
