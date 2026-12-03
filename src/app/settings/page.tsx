import BrowserOnly from "@/components/BrowserOnly";
import SettingsView from "@/views/SettingsView";

export default function Page() {
  return (
    <BrowserOnly>
      <SettingsView />
    </BrowserOnly>
  );
}
