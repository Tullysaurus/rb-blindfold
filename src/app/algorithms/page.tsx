import BrowserOnly from "@/components/BrowserOnly";
import AlgorithmsView from "@/views/AlgorithmsView";

export default function Page() {
  return (
    <BrowserOnly>
      <AlgorithmsView />
    </BrowserOnly>
  );
}
